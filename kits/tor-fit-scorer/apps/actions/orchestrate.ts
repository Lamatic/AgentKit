"use server";

import { headers } from "next/headers";
import { getFlowId, getLamaticClient } from "@/lib/lamatic-client";
import { checkRateLimit } from "@/lib/rate-limit";
import { MAX_INPUT_CHARS, reportSchema, type Report, type ScoreResult } from "@/lib/schema";

const STEP_ID = "tor-fit-scorer";
/** Start of the flag the Compute Verdict node puts on a criterion the scoring model skipped. */
const NOT_SCORED_FLAG = "Not scored by the model";
const EMPTY_SCORING_ERROR = "The scoring step didn't return a result. Please try again.";

/** Best-effort client key for rate limiting (first hop of x-forwarded-for on Vercel). */
async function clientKey(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip") || "unknown";
}

/** Some Lamatic output mappings serialise objects to strings; accept both. */
function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

/**
 * True when the Score Fit step returned nothing, so the 0/100 "no-go" is not a real verdict.
 * A genuine low score has criteria the model did score. A report with no criteria at all is an
 * extraction problem with its own explanation, so it does not match either.
 */
function isScoringEmpty(report: Report): boolean {
  return (
    report.criteria.length > 0 &&
    report.criteria.every((c) => c.flags.some((flag) => flag.startsWith(NOT_SCORED_FLAG))) &&
    report.integrity.quotes_checked === 0
  );
}

/** Runs the flow once and returns its validated report and letter. */
async function runFlow(payload: { tor_text: string; profile_text: string; applicant_name: string }) {
  const response = await getLamaticClient().executeFlow(getFlowId(STEP_ID), payload);

  if (response.status !== "success" || !response.result) {
    throw new Error(response.message || "The flow did not return a result.");
  }

  const parsed = reportSchema.safeParse(parseMaybeJson(response.result.report));
  if (!parsed.success) {
    console.error("[tor-fit-scorer] Unexpected report shape:", parsed.error.flatten());
    throw new Error("The flow returned a report in an unexpected shape. Check the flow's API Response mapping.");
  }
  return { report: parsed.data, coverLetter: response.result.cover_letter };
}

export async function scoreTorFit(input: {
  torText: string;
  profileText: string;
  applicantName: string;
}): Promise<ScoreResult> {
  const torText = input.torText.trim();
  const profileText = input.profileText.trim();
  const applicantName = input.applicantName.trim();

  if (torText.length < 200) {
    return { success: false, error: "Paste the full Terms of Reference (at least a few paragraphs)." };
  }
  if (profileText.length < 200) {
    return { success: false, error: "Paste the full CV or firm profile (at least a few paragraphs)." };
  }
  if (torText.length > MAX_INPUT_CHARS || profileText.length > MAX_INPUT_CHARS) {
    return { success: false, error: `Each text must be under ${MAX_INPUT_CHARS.toLocaleString()} characters.` };
  }

  const limit = checkRateLimit(await clientKey());
  if (!limit.allowed) {
    const minutes = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
    return { success: false, error: `Too many scoring requests. Please try again in about ${minutes} minute(s).` };
  }

  try {
    const payload = { tor_text: torText, profile_text: profileText, applicant_name: applicantName };

    let result = await runFlow(payload);
    if (isScoringEmpty(result.report)) {
      // Log counts only, never the ToR or CV text.
      console.warn(
        `[tor-fit-scorer] Scoring step returned nothing (${result.report.criteria.length} criteria unscored); retrying once.`
      );
      result = await runFlow(payload);
      if (isScoringEmpty(result.report)) {
        console.error("[tor-fit-scorer] Scoring step returned nothing again after the retry; no verdict shown.");
        return { success: false, error: EMPTY_SCORING_ERROR };
      }
    }

    // The report is still useful without the letter, but the UI must say the result is partial.
    const { report, coverLetter } = result;
    const letter = typeof coverLetter === "string" ? coverLetter.trim() : "";
    return {
      success: true,
      report,
      coverLetter: letter,
      letterMissing: letter.length === 0,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[tor-fit-scorer] Flow execution failed:", message);
    if (message.includes("fetch failed")) {
      return { success: false, error: "Could not reach Lamatic. Check LAMATIC_API_URL and your connection." };
    }
    return { success: false, error: message };
  }
}

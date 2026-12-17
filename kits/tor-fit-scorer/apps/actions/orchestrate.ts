"use server";

import { headers } from "next/headers";
import { getFlowId, getLamaticClient } from "@/lib/lamatic-client";
import { checkRateLimit } from "@/lib/rate-limit";
import { MAX_INPUT_CHARS, reportSchema, type ScoreResult } from "@/lib/schema";

const STEP_ID = "tor-fit-scorer";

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
    const response = await getLamaticClient().executeFlow(getFlowId(STEP_ID), {
      tor_text: torText,
      profile_text: profileText,
      applicant_name: applicantName,
    });

    if (response.status !== "success" || !response.result) {
      throw new Error(response.message || "The flow did not return a result.");
    }

    const parsed = reportSchema.safeParse(parseMaybeJson(response.result.report));
    if (!parsed.success) {
      console.error("[tor-fit-scorer] Unexpected report shape:", parsed.error.flatten());
      throw new Error("The flow returned a report in an unexpected shape. Check the flow's API Response mapping.");
    }

    // The report is still useful without the letter, but the UI must say the result is partial.
    const coverLetter = response.result.cover_letter;
    const letter = typeof coverLetter === "string" ? coverLetter.trim() : "";
    return {
      success: true,
      report: parsed.data,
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

"use server";

import { getFlowId, getLamaticClient } from "@/lib/lamatic-client";
import { MAX_INPUT_CHARS, reportSchema, type ScoreResult } from "@/lib/schema";

const STEP_ID = "tor-fit-scorer";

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

    const coverLetter = response.result.cover_letter;
    return {
      success: true,
      report: parsed.data,
      coverLetter: typeof coverLetter === "string" ? coverLetter : "",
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

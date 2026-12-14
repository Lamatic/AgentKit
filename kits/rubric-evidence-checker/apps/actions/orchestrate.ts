"use server";

import { executeFlow, unwrap } from "@/lib/lamatic-client";
import { countWords, LIMITS, parseRubric, type Criterion } from "@/lib/rubric";
import { buildPriorities } from "@/lib/priorities";
import { checkResults, type CheckReport } from "@/lib/verify";

export type CheckInput = {
  rubric: string;
  brief: string;
  draft: string;
};

export type CheckOutcome =
  | {
      ok: true;
      criteria: Criterion[];
      report: CheckReport;
      summary: string;
      priorities: string[];
      draftWords: number;
    }
  | { ok: false; error: string };

function validateDraft(draft: string): string | null {
  if (!draft.trim()) return "Paste your draft.";
  if (draft.length > LIMITS.maxDraftChars) {
    return `Your draft is too long (over ${LIMITS.maxDraftChars.toLocaleString("en-US")} characters). Check one section at a time.`;
  }
  if (countWords(draft) < LIMITS.minDraftWords) {
    return `Your draft is very short. Paste at least ${LIMITS.minDraftWords} words so there is something to check.`;
  }
  return null;
}

export async function checkDraft(input: CheckInput): Promise<CheckOutcome> {
  const rubric = typeof input?.rubric === "string" ? input.rubric : "";
  const brief = typeof input?.brief === "string" ? input.brief.trim() : "";
  const draft = typeof input?.draft === "string" ? input.draft : "";

  // 1. validate inputs and parse the rubric (plain code, no LLM)
  const parsed = parseRubric(rubric);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const draftError = validateDraft(draft);
  if (draftError) return { ok: false, error: draftError };
  if (brief.length > LIMITS.maxBriefChars) {
    return { ok: false, error: `The assignment brief is too long (over ${LIMITS.maxBriefChars.toLocaleString("en-US")} characters).` };
  }

  const flowId = process.env.RUBRIC_CHECK_FLOW_ID;
  if (!flowId) return { ok: false, error: "RUBRIC_CHECK_FLOW_ID is not set in apps/.env.local." };

  try {
    // 2. the flow checks each criterion and quotes the evidence
    const raw = await executeFlow(flowId, {
      brief: brief || "not provided",
      criteria: JSON.stringify(parsed.criteria),
      draft,
    });

    // 3. check every quote is really in the draft, then work out coverage
    const report = checkResults(parsed.criteria, unwrap(raw.results), draft);
    const summary = unwrap<unknown>(raw.summary);
    const priorities = unwrap<unknown>(raw.top_priorities);

    return {
      ok: true,
      criteria: parsed.criteria,
      report,
      summary: typeof summary === "string" ? summary : "",
      priorities: buildPriorities(report.results, priorities),
      draftWords: countWords(draft),
    };
  } catch (err) {
    console.error("rubric-check failed:", err);
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong. Please try again." };
  }
}

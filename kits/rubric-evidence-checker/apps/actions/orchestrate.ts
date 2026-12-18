"use server";

import { executeFlow, unwrap, UserFacingError } from "@/lib/lamatic-client";
import { countWords, LIMITS, parseRubric, type Criterion } from "@/lib/rubric";
import { buildPriorities } from "@/lib/priorities";
import { checkResults, type CheckReport } from "@/lib/verify";
import { clientKey, createRateLimiter, envLimit } from "@/lib/rate-limit";
import { headers } from "next/headers";

// every check costs one LLM call on the owner's Lamatic credentials, so a public deploy
// needs a limit. Both numbers can be changed with env vars.
const rateLimit = createRateLimiter({
  perClient: envLimit(process.env.CHECKS_PER_10_MIN, 5),
  windowMs: 10 * 60 * 1000,
  globalPerDay: envLimit(process.env.CHECKS_PER_DAY, 200),
});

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
      /** shown instead of the AI's summary when the checker overruled any of its verdicts */
      summaryNote: string | null;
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

  // counted only after the inputs pass, so a typo in the form doesn't use up a check
  const h = await headers();
  const limited = rateLimit(clientKey(h.get("x-forwarded-for"), h.get("x-real-ip")));
  if (!limited.allowed) {
    const minutes = Math.ceil(limited.retryAfterSeconds / 60);
    return {
      ok: false,
      error: limited.reason === "client"
        ? `You've run a lot of checks in a short time. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`
        : "This demo has reached its limit of checks for today. Try again tomorrow, or run the kit with your own Lamatic keys.",
    };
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

    // the model wrote its summary before we checked anything. If the checker overruled any of
    // its verdicts, that summary can still say the draft is ready, so it isn't shown.
    const overruled = report.results.filter((r) => r.status !== r.modelStatus).length;
    const modelSummary = typeof summary === "string" ? summary : "";

    return {
      ok: true,
      criteria: parsed.criteria,
      report,
      summary: overruled === 0 ? modelSummary : "",
      summaryNote: overruled === 0 ? null :
        `The AI's overall summary is hidden because ${overruled === 1 ? "one of its verdicts" : `${overruled} of its verdicts`} couldn't be confirmed against your draft. Go by the marking scheme instead.`,
      priorities: buildPriorities(report.results, priorities),
      draftWords: countWords(draft),
    };
  } catch (err) {
    // only messages written for students reach the browser, the rest stays in the server log
    console.error("rubric-check failed:", err instanceof Error ? err.message.slice(0, 300) : "unknown error");
    return {
      ok: false,
      error: err instanceof UserFacingError ? err.message : "Something went wrong on our side. Please try again.",
    };
  }
}

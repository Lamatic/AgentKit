"use server";

import { BusyError, executeFlow, FLOW_ENV_KEY, missingSetting, READER_ENV_KEY, unwrap, UserFacingError } from "@/lib/lamatic-client";
import { briefWithCount, countWords, LIMITS, parseRubric, type Criterion } from "@/lib/rubric";
import { buildPriorities } from "@/lib/priorities";
import { checkResults, type CheckedResult, type CheckReport } from "@/lib/verify";
import { onOriginal, removeLine } from "@/lib/pull";
import { isOutside } from "@/lib/outside";
import { checkRows, type ReadRubric } from "@/lib/read-rubric";
import type { Range } from "@/lib/sentences";
import { SAVED_ON, savedAnswer } from "@/lib/saved-run";
import { clientKey, createRateLimiter, envLimit } from "@/lib/rate-limit";
import { headers } from "next/headers";

// every check costs one LLM call on the owner's Lamatic credentials, so a public deploy
// needs a limit. 80 a day fits inside Lamatic's free plan (100 requests a day). Both numbers can be changed with env vars.
const rateLimit = createRateLimiter({
  perClient: envLimit(process.env.CHECKS_PER_10_MIN, 5),
  windowMs: 10 * 60 * 1000,
  globalPerDay: envLimit(process.env.CHECKS_PER_DAY, 80),
});

export type CheckInput = {
  rubric: string;
  brief: string;
  draft: string;
};

export type CheckOutcome =
  | {
      ok: true;
      /** points no draft can show, like "submitted on time". They aren't checked or scored */
      outside: Criterion[];
      report: CheckReport;
      summary: string;
      /** shown instead of the AI's summary when the checker overruled any of its verdicts */
      summaryNote: string | null;
      priorities: string[];
      draftWords: number;
      /** set when this is the saved answer for the example, with the date it was saved */
      savedOn: string | null;
    }
  | Failed;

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

type Ready = { ok: true; criteria: Criterion[]; outside: Criterion[]; brief: string; draft: string };
/** `busy` means the AI was over its limit, so the page tries again by itself. */
type Failed = { ok: false; error: string; busy?: boolean };

// validate inputs and parse the rubric (plain code, no LLM)
function readInput(input: CheckInput): Ready | Failed {
  const rubric = typeof input?.rubric === "string" ? input.rubric : "";
  const brief = typeof input?.brief === "string" ? input.brief.trim() : "";
  const draft = typeof input?.draft === "string" ? input.draft : "";

  const parsed = parseRubric(rubric);
  if (!parsed.ok) return parsed;
  const draftError = validateDraft(draft);
  if (draftError) return { ok: false, error: draftError };
  if (brief.length > LIMITS.maxBriefChars) {
    return { ok: false, error: `The assignment brief is too long (over ${LIMITS.maxBriefChars.toLocaleString("en-US")} characters).` };
  }
  const outside = parsed.criteria.filter((c) => isOutside(c.criterion));
  const criteria = parsed.criteria.filter((c) => !outside.includes(c));
  if (criteria.length === 0) return { ok: false, error: "A draft can't show any of the points in this rubric, so there's nothing to check." };
  return { ok: true, criteria, outside, brief, draft };
}

type Answer = { ok: true; raw: Record<string, unknown>; savedOn: string | null };

/** One answer from the flow. If there isn't one, the built-in example falls back to its saved answer. */
async function runFlow({ criteria, brief, draft }: Ready): Promise<Answer | Failed> {
  const payload = { brief: brief || "not provided", criteria: JSON.stringify(criteria), draft };
  const live = await callFlow(FLOW_ENV_KEY, { ...payload, brief: briefWithCount(payload.brief, draft) }, "results");
  if (live.ok) return live;
  const saved = savedAnswer(payload);
  return saved ? { ok: true, raw: saved, savedOn: SAVED_ON } : live;
}

/** Calls a flow once. Every call goes through here, so every call counts against the limits. */
async function callFlow(flowKey: string, payload: Record<string, string>, listField: string): Promise<Answer | Failed> {
  // checked before the limit, so a missing setting doesn't use up anyone's checks
  const missing = missingSetting(flowKey);
  if (missing) return { ok: false, error: `${missing} is not set in apps/.env.local.` };

  const h = await headers();
  const visitor = clientKey(h.get("x-forwarded-for"), h.get("x-real-ip"));
  const limited = rateLimit(visitor);
  if (!limited.allowed) {
    const minutes = Math.ceil(limited.retryAfterSeconds / 60);
    return {
      ok: false,
      error: limited.reason === "client"
        ? `You've run a lot of checks in a short time. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`
        : "This demo has reached its limit of checks for today. Try again tomorrow, or run the kit with your own Lamatic keys.",
    };
  }

  try {
    return { ok: true, raw: await executeFlow(process.env[flowKey]!, payload, listField), savedOn: null };
  } catch (err) {
    // only messages written for students reach the browser, the rest stays in the server log
    console.error(`${flowKey} failed:`, err instanceof Error ? err.message.slice(0, 300) : "unknown error");
    const busy = err instanceof BusyError;
    if (busy) rateLimit.giveBack(visitor);
    return {
      ok: false,
      busy,
      error: err instanceof UserFacingError ? err.message : "Something went wrong on our side. Please try again.",
    };
  }
}

export async function checkDraft(input: CheckInput): Promise<CheckOutcome> {
  const ready = readInput(input);
  if (!ready.ok) return ready;
  const { criteria, draft } = ready;

  // the flow checks each criterion and quotes the evidence
  const answer = await runFlow(ready);
  if (!answer.ok) return answer;
  const { raw } = answer;

  // check every quote is really in the draft, then work out coverage
  const report = checkResults(criteria, unwrap(raw.results), draft);
  if (report.coverage.percent === null) {
    return { ok: false, error: "The AI's answer came back broken, so nothing was marked. Run the check again." };
  }
  const summary = unwrap<unknown>(raw.summary);
  const priorities = unwrap<unknown>(raw.top_priorities);

  // the model wrote its summary before we checked anything. If the checker overruled any of
  // its verdicts, that summary can still say the draft is ready, so it isn't shown.
  const overruled = report.results.filter((r) => r.status !== r.modelStatus).length;
  const modelSummary = typeof summary === "string" ? summary : "";

  return {
    ok: true,
    outside: ready.outside,
    report,
    summary: overruled === 0 ? modelSummary : "",
    summaryNote: overruled === 0 ? null :
      `The AI's overall summary is hidden because ${overruled === 1 ? "one of its verdicts" : `${overruled} of its verdicts`} couldn't be confirmed against your draft. Go by the marking scheme instead.`,
    priorities: buildPriorities(report.results, priorities),
    draftWords: countWords(draft),
    savedOn: answer.savedOn,
  };
}

export type ReadOutcome = ({ ok: true } & ReadRubric) | Failed;

/** Lets the AI read a rubric the plain reader can't. Code then checks every row against the pasted text. */
export async function readRubric(pasted: string): Promise<ReadOutcome> {
  const text = typeof pasted === "string" ? pasted.trim() : "";
  if (!text) return { ok: false, error: "Paste your rubric first." };
  if (text.length > LIMITS.maxRubricChars) {
    return { ok: false, error: `The rubric is too long (over ${LIMITS.maxRubricChars.toLocaleString("en-US")} characters).` };
  }
  const answer = await callFlow(READER_ENV_KEY, { rubric: text }, "criteria");
  if (!answer.ok) return answer;
  const read = checkRows(unwrap(answer.raw.criteria), text);
  if (read.criteria.length === 0) return { ok: false, error: "The AI found no criteria in this text either. Type them in, one on each line." };
  return { ok: true, ...read };
}

export type PullOutcome =
  | {
      ok: true;
      /** where the removed line was in the original draft */
      removed: Range[];
      /** every criterion, checked again without that line */
      after: CheckedResult[];
      savedOn: string | null;
    }
  | Failed;

/** Takes the sentence behind one quote out of the draft and runs the same check again. */
export async function pullLine(input: CheckInput & { quote: string }): Promise<PullOutcome> {
  const ready = readInput(input);
  if (!ready.ok) return ready;

  // the quote comes back from the browser, so its length can't be trusted
  const quote = typeof input.quote === "string" && input.quote.length <= LIMITS.maxQuoteChars ? input.quote : "";
  const pulled = removeLine(ready.draft, quote);
  if (!pulled) return { ok: false, error: "That line isn't in your draft any more. Check your draft again first." };
  if (countWords(pulled.draft) < LIMITS.minDraftWords) {
    return { ok: false, error: "There wouldn't be enough of your draft left to check without this line." };
  }

  // same criteria and brief as the first check, so the missing line is the only difference
  const answer = await runFlow({ ...ready, draft: pulled.draft });
  if (!answer.ok) return answer;
  const report = checkResults(ready.criteria, unwrap(answer.raw.results), pulled.draft);
  return { ok: true, removed: pulled.removed, after: onOriginal(report.results, ready.draft), savedOn: answer.savedOn };
}

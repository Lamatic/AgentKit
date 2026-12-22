/**
 * "Pull the line": take the quoted sentence out of the draft, check again, and see whether the
 * criterion still stands. A real quote only shows the line exists. This shows how much depends on it.
 */

import { sentenceRanges, type Range } from "./sentences.ts";
import { findAll, findQuote, indexDraft, type CheckedResult, type FinalStatus } from "./verify.ts";

export type Pulled = { draft: string; removed: Range[] };

/** Removes the whole sentence(s) behind a quote, everywhere they appear. Null if the quote isn't in the draft. */
export function removeLine(draft: string, quote: string): Pulled | null {
  const hits = findAll(indexDraft(draft), quote);
  if (hits.length === 0) return null;
  const removed: Range[] = [];
  for (const s of sentenceRanges(draft)) {
    if (!hits.some((h) => s.start < h.end && h.start < s.end)) continue;
    const last = removed[removed.length - 1];
    // neighbours with only spaces between them go as one piece
    if (last && !draft.slice(last.end, s.start).trim() && !draft.slice(last.end, s.start).includes("\n")) last.end = s.end;
    else removed.push({ ...s });
  }

  let out = "";
  let cursor = 0;
  for (const r of removed) {
    out += draft.slice(cursor, r.start);
    cursor = r.end;
    // the space after the sentence goes with it, but paragraph breaks stay
    while (draft[cursor] === " " || draft[cursor] === "\t") cursor++;
  }
  return { draft: out + draft.slice(cursor), removed };
}

/** The second check, with quote positions moved back onto the original draft so they can be shown there. */
export function onOriginal(results: CheckedResult[], draft: string): CheckedResult[] {
  const index = indexDraft(draft);
  return results.map((r) => ({ ...r, match: findQuote(index, r.quote) }));
}

export type PullVerdict = "rests" | "weaker" | "holds" | "unclear";

const RANK: Partial<Record<FinalStatus, number>> = { missing: 0, partial: 1, met: 2 };

export function judgePull(before: FinalStatus, after: CheckedResult | undefined): PullVerdict {
  const was = RANK[before];
  const now = after && RANK[after.status];
  if (after === undefined || was === undefined || now === undefined) return "unclear";
  if (now === 0) return "rests";
  // removing a sentence joins its neighbours, and a quote across that join was never in the real draft
  if (!after.match.found) return "unclear";
  return now < was ? "weaker" : "holds";
}

/** True when all of a criterion's evidence was inside what got removed, so the second check says something about it. */
export function wasPulled(r: CheckedResult, removed: Range[]): boolean {
  const { start, end } = r.match;
  if (r.status !== "met" && r.status !== "partial") return false;
  return start !== null && end !== null && removed.some((x) => x.start <= start && end <= x.end);
}

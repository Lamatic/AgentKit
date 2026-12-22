/**
 * "Pull the line": take the quoted sentence out of the draft, check again, and see whether the
 * criterion still stands. A real quote only shows the line exists. This shows how much depends on it.
 */

import { sentenceRanges, wholeSentences, type Range } from "./sentences.ts";
import { findQuote, type CheckedResult, type FinalStatus } from "./verify.ts";

export type Pulled = { draft: string; removed: Range[] };

/** Removes the whole sentence(s) behind a quote, everywhere they appear. Null if the quote isn't in the draft. */
export function removeLine(draft: string, quote: string): Pulled | null {
  const sentences = sentenceRanges(draft);
  const removed: Range[] = [];
  let from = 0;
  while (from < draft.length) {
    const m = findQuote(draft.slice(from), quote);
    if (m.start === null || m.end === null) break;
    const line = wholeSentences(sentences, { start: from + m.start, end: from + m.end });
    removed.push(line);
    from = line.end;
  }
  if (removed.length === 0) return null;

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
  return results.map((r) => ({ ...r, match: findQuote(draft, r.quote) }));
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

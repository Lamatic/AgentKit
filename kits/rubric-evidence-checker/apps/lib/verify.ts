/**
 * Checks the flow's output against the actual draft.
 * The LLM says whether a criterion is covered, but here we check the quote it gave is really
 * in the draft. If a "met"/"partial" quote can't be found it becomes "unverified" and gets
 * 0 credit, so a made-up quote can't push the coverage up.
 */

import type { Criterion } from "./rubric";
import { sentenceRanges, wholeSentences } from "./sentences.ts";

export type ModelStatus = "met" | "partial" | "missing";
export type FinalStatus = ModelStatus | "unverified" | "not_assessed";

export type RawResult = {
  criterion_id?: unknown;
  status?: unknown;
  evidence_quote?: unknown;
  reasoning?: unknown;
  next_step?: unknown;
};

export type QuoteMatch = {
  found: boolean;
  /** paragraph number (starting at 1) where the quote starts */
  paragraph: number | null;
  /** start/end position in the original draft, used for highlighting */
  start: number | null;
  end: number | null;
};

export type CheckedResult = {
  id: string;
  criterion: string;
  marks: number | null;
  modelStatus: ModelStatus | null;
  status: FinalStatus;
  quote: string;
  match: QuoteMatch;
  reasoning: string;
  nextStep: string;
  note: string | null;
  /** for a missing criterion: the nearest real line in the draft, so the student can disagree with the verdict */
  closest?: { quote: string; paragraph: number };
};

export type Coverage = {
  /** 0-100. weighted by marks if every criterion has marks, otherwise all count the same */
  /** null when nothing could be assessed, so there is no score to show */
  percent: number | null;
  weighted: boolean;
  counts: Record<FinalStatus, number>;
};

export type CheckReport = {
  results: CheckedResult[];
  coverage: Coverage;
  /** problems in the model output (duplicate/unknown ids), shown to the user */
  issues: string[];
  /** groups of criteria whose evidence comes from the same sentence */
  shared: SharedLine[];
};

export type SharedLine = {
  ids: string[];
  /** marks these criteria earn together, or null if any of them has no marks */
  marks: number | null;
};

export const MIN_QUOTE_WORDS = 4;

const SCORE: Record<FinalStatus, number> = {
  met: 1,
  partial: 0.5,
  missing: 0,
  unverified: 0,
  not_assessed: 0,
};

// characters that often differ between the draft and a copied quote but mean the same thing
const CHAR_EQUIVALENTS: Record<string, string> = {
  "‘": "'", "’": "'", "‚": "'", "‛": "'", "′": "'",
  "“": '"', "”": '"', "„": '"', "‟": '"', "″": '"',
  "‐": "-", "‑": "-", "‒": "-", "–": "-", "—": "-", "―": "-", "−": "-",
  "\u00a0": " ", "\u2007": " ", "\u202f": " ",
};
const ZERO_WIDTH = /[\u200b-\u200d\u2060\ufeff\u00ad]/;

/**
 * Normalises text for matching (case, spaces, quote and dash styles, and accents typed as one
 * character or two). Also keeps where each normalised character starts and ends in the original text.
 */
export function normalizeWithMap(text: string): { norm: string; map: number[]; ends: number[] } {
  let norm = "";
  const map: number[] = [];
  const ends: number[] = [];
  let lastWasSpace = true; // trims leading whitespace

  // a letter and its accents have to be normalised together, or "e" + accent never becomes "é"
  for (const { segment, index } of new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text)) {
    let plain = "";
    for (const ch of segment) if (!ZERO_WIDTH.test(ch)) plain += CHAR_EQUIVALENTS[ch] ?? ch;
    const add = (s: string) => {
      norm += s;
      // one entry per UTF-16 unit, because that's what indexOf counts in
      for (let k = 0; k < s.length; k++) {
        map.push(index);
        ends.push(index + segment.length);
      }
    };
    // "10⁵" isn't "105", so a raised digit after a number stays as it is
    const power = /[⁰¹²³⁴-⁹]/.test(plain) && /[\d⁰¹²³⁴-⁹]$/.test(norm);
    for (const ch of (power ? plain : plain.normalize("NFKC")).toLowerCase()) {
      if (!/\s/.test(ch)) add(ch);
      else if (!lastWasSpace) add(" ");
      lastWasSpace = /\s/.test(ch);
    }
  }
  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    map.pop();
    ends.pop();
  }
  return { norm, map, ends };
}

const BLANK = "\u200b"; // zero width, so the matcher skips it but every position stays the same
const blank = (s: string) => BLANK.repeat(s.length);

/**
 * Blanks out things a paste adds that aren't part of the words: **bold** and _italic_ marks, bullets,
 * and the line break in a word a PDF split ("docu-\nmented"). A split word might have had a real
 * hyphen ("well-\nknown"), so the caller can ask for either reading.
 */
function withoutPasteMarks(text: string, keepHyphen: boolean): string {
  return text
    .replace(/^[ \t]*[-*•▪◦‣·][ \t]+/gmu, blank)
    .replace(/[•▪◦‣]/g, blank)
    .replace(/\*\*|__/g, blank)
    .replace(/(?<![\p{L}\p{N}])[*_](?=\S)|(?<=\S)[*_](?![\p{L}\p{N}])/gu, blank)
    .replace(/(?<=\p{L})-[ \t]*\r?\n[ \t]*(?=\p{Ll})/gu, (m) => (keepHyphen ? "-" + blank(m.slice(1)) : blank(m)));
}

// quote marks / punctuation the model sometimes adds around a copied passage
const WRAPPERS = /^["'`\s]+|["'`\s]+$/g;
const TRAILING_PUNCT = /[.,;:!?]+$/;

function paragraphStarts(draft: string): number[] {
  const starts = [0];
  const re = /\n[ \t]*\n+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(draft)) !== null) starts.push(m.index + m[0].length);
  return starts;
}

/** The quote the way it gets matched: without the quote marks the model sometimes wraps it in. */
export function cleanQuote(quote: string): string {
  return quote.replace(WRAPPERS, "");
}

// letters, digits and combining marks (accents, and vowel signs in scripts like Devanagari),
// so a quote can't stop between a letter and the mark that belongs to it
const WORD_CHAR = /[\p{L}\p{N}\p{M}_]/u;

// the whole character just before / at a UTF-16 index, so a letter stored as two
// UTF-16 units isn't looked at half at a time
function charBefore(s: string, i: number): string | undefined {
  if (i <= 0) return undefined;
  const low = s.charCodeAt(i - 1);
  const start = low >= 0xdc00 && low <= 0xdfff && i >= 2 ? i - 2 : i - 1;
  return String.fromCodePoint(s.codePointAt(start)!);
}
function charAt(s: string, i: number): string | undefined {
  return i < s.length ? String.fromCodePoint(s.codePointAt(i)!) : undefined;
}

// A match has to start and end on whole words, so "We decided to use Go" doesn't match inside "Google".
function wholeWords(hay: string, at: number, needle: string): boolean {
  const before = charBefore(hay, at);
  const after = charAt(hay, at + needle.length);
  if (WORD_CHAR.test(charAt(needle, 0)!) && before !== undefined && WORD_CHAR.test(before)) return false;
  if (WORD_CHAR.test(charBefore(needle, needle.length)!) && after !== undefined && WORD_CHAR.test(after)) return false;
  return true;
}

/**
 * One word or number with everything that belongs to it: "can't", "non-smokers" (also split over two
 * lines), "9.6", "1,500", "3/4", "-5", "£20" and "20%". An em dash isn't part of a word.
 */
const TOKEN = (() => {
  const char = "[\\p{L}\\p{N}\\p{M}]";
  const sign = `(?:(?<!${char}|\\.)[-+±−–.<>≤≥~$€£¥₹]{1,3}(?=\\p{N}))?`;
  const joins = [
    `['’‛′＇‐‑_\\u200b-\\u200d\\u2060\\ufeff\\u00ad-]+(?=${char})`,
    "(?<=\\p{L})-[ \\t]*\\r?\\n[ \\t]*(?=\\p{L})",
    "(?<=\\p{N})[.,:/–−](?=\\p{N})",
  ].join("|");
  return new RegExp(`${sign}${char}+(?:(?:${joins})${char}+)*(?:(?<=\\p{N})[ \\t]?[%‰°])?`, "gu");
})();

/**
 * Marks every position inside a word or number. A quote can't start or end there, because cutting one
 * can flip what it says: "the team can" isn't what "the team can't" says.
 */
function insideTokens(draft: string): Uint8Array {
  const inside = new Uint8Array(draft.length + 1);
  for (const { index, 0: token } of draft.matchAll(TOKEN)) inside.fill(1, index + 1, index + token.length);
  return inside;
}

type Reading = ReturnType<typeof normalizeWithMap> & { clean: (quote: string) => string };

/** The draft prepared for searching, so 25 quotes don't mean preparing a long draft 25 times. */
export type DraftIndex = { readings: (() => Reading)[]; paragraphs: number[]; inside: Uint8Array };

export function indexDraft(draft: string): DraftIndex {
  const reading = (clean: (s: string) => string) => {
    let ready: Reading | null = null;
    return () => (ready ??= { ...normalizeWithMap(clean(draft)), clean });
  };
  return {
    paragraphs: paragraphStarts(draft),
    inside: insideTokens(draft),
    // the plain text first. The other two are the same words, read without what a paste added
    readings: [reading((s) => s), reading((s) => withoutPasteMarks(s, false)), reading((s) => withoutPasteMarks(s, true))],
  };
}

/** Every place the quote appears as whole words, in order. */
export function findAll(index: DraftIndex, quote: string): { start: number; end: number }[] {
  for (const reading of index.readings) {
    const { norm, map, ends, clean } = reading();
    const plain = normalizeWithMap(cleanQuote(clean(quote))).norm;
    for (const needle of new Set([plain, plain.replace(TRAILING_PUNCT, "")])) {
      if (!needle) continue;
      const hits = [];
      let at = norm.indexOf(needle);
      while (at !== -1) {
        // a hit that cuts a word is skipped, a later one might be whole
        const hit = { start: map[at], end: ends[at + needle.length - 1] };
        const whole = wholeWords(norm, at, needle) && !index.inside[hit.start] && !index.inside[hit.end];
        if (whole) hits.push(hit);
        at = norm.indexOf(needle, whole ? at + needle.length : at + 1);
      }
      if (hits.length > 0) return hits;
    }
  }
  return [];
}

export function findQuote(draft: string | DraftIndex, quote: string): QuoteMatch {
  const index = typeof draft === "string" ? indexDraft(draft) : draft;
  const [hit] = findAll(index, quote);
  if (!hit) return { found: false, paragraph: null, start: null, end: null };
  return { found: true, paragraph: index.paragraphs.filter((p) => p <= hit.start).length, ...hit };
}

export function toModelStatus(value: unknown): ModelStatus | null {
  if (typeof value !== "string") return null;
  // now and then the model's JSON leaks into the value ("met},{criterion_id:"), so stop at the first bracket
  const s = value.split(/[{}[\]]/)[0].trim().toLowerCase().replace(/[\s_-]+/g, " ");
  if (s === "met" || s === "fully met" || s === "meets") return "met";
  if (s === "partial" || s === "partially met" || s === "partly met") return "partial";
  if (s === "missing" || s === "not met" || s === "unmet" || s === "absent") return "missing";
  return null;
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const wordCount = (s: string) => (withoutPasteMarks(s, false).replaceAll(BLANK, "").match(/\S*[\p{L}\p{N}]\S*/gu) ?? []).length;

export function checkResults(criteria: Criterion[], raw: unknown, draft: string): CheckReport {
  const index = indexDraft(draft);
  const issues: string[] = [];
  const byId = new Map<string, RawResult>();
  const duplicated = new Set<string>();
  const known = new Set(criteria.map((c) => c.id));

  for (const item of Array.isArray(raw) ? raw : []) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const r = item as RawResult;
    const id = text(r.criterion_id).toUpperCase();
    if (!known.has(id)) {
      issues.push(`The model returned a result for an unknown criterion (${id || "no id"}); it was ignored.`);
      continue;
    }
    if (byId.has(id)) {
      // two answers for one criterion can disagree, so neither is trusted
      if (!duplicated.has(id)) issues.push(`The model returned ${id} more than once, so ${id} isn't counted.`);
      duplicated.add(id);
      continue;
    }
    byId.set(id, r);
  }

  const results: CheckedResult[] = criteria.map((c) => {
    const r = byId.get(c.id);
    const base = { id: c.id, criterion: c.criterion, marks: c.marks };
    const noMatch: QuoteMatch = { found: false, paragraph: null, start: null, end: null };

    if (duplicated.has(c.id)) {
      return {
        ...base, modelStatus: null, status: "not_assessed", quote: "", match: noMatch,
        reasoning: "", nextStep: "", note: "The model gave more than one answer for this criterion, so it isn't counted. Run the check again.",
      };
    }
    if (!r) {
      return {
        ...base, modelStatus: null, status: "not_assessed", quote: "", match: noMatch,
        reasoning: "", nextStep: "", note: "The model did not return a result for this criterion. Run the check again.",
      };
    }

    const modelStatus = toModelStatus(r.status);
    const quote = text(r.evidence_quote);
    const reasoning = text(r.reasoning);
    const nextStep = text(r.next_step);

    if (modelStatus === null) {
      return {
        ...base, modelStatus: null, status: "not_assessed", quote, match: noMatch, reasoning, nextStep,
        note: `The model gave an unrecognised status (${JSON.stringify(text(r.status) || r.status)}), so this criterion isn't counted.`,
      };
    }
    if (modelStatus === "missing") {
      const missing: CheckedResult = { ...base, modelStatus, status: "missing", quote: "", match: noMatch, reasoning, nextStep, note: null };
      // for a missing criterion the quote is only the nearest line. It earns nothing, and it's held to
      // the same test as evidence: a made-up one is dropped
      const near = findQuote(index, quote);
      if (near.found && wordCount(draft.slice(near.start!, near.end!)) >= MIN_QUOTE_WORDS) {
        missing.closest = { quote, paragraph: near.paragraph! };
      }
      return missing;
    }

    // met / partial only count if the quote is actually in the draft
    if (!quote) {
      return {
        ...base, modelStatus, status: "unverified", quote, match: noMatch, reasoning, nextStep,
        note: "Marked as covered but no quote was given as evidence, so it isn't counted.",
      };
    }
    const match = findQuote(index, quote);
    if (!match.found) {
      return {
        ...base, modelStatus, status: "unverified", quote, match, reasoning, nextStep,
        note: "The quote given as evidence isn't in your draft word for word, so this isn't counted. Check this criterion yourself.",
      };
    }
    // count the words in what actually matched in the draft, not in the model's text,
    // which can have an ellipsis or other punctuation the matcher dropped
    if (wordCount(draft.slice(match.start!, match.end!)) < MIN_QUOTE_WORDS) {
      return {
        ...base, modelStatus, status: "unverified", quote, match, reasoning, nextStep,
        note: `The evidence is too short (under ${MIN_QUOTE_WORDS} words) to show this criterion is covered, so it isn't counted.`,
      };
    }
    return { ...base, modelStatus, status: modelStatus, quote, match, reasoning, nextStep, note: null };
  });

  return { results, coverage: computeCoverage(results), issues, shared: findSharedLines(results, draft) };
}

/**
 * Finds criteria that lean on the same sentence. One sentence can fairly support two criteria,
 * so nothing is taken away here. The student just gets told, because a marker may not count it twice.
 */
export function findSharedLines(results: CheckedResult[], draft: string): SharedLine[] {
  const sentences = sentenceRanges(draft);
  const lines = results
    .filter((r) => (r.status === "met" || r.status === "partial") && r.match.start !== null && r.match.end !== null)
    .map((r) => ({ r, ...wholeSentences(sentences, { start: r.match.start!, end: r.match.end! }) }))
    .sort((a, b) => a.start - b.start);

  const groups: { end: number; members: CheckedResult[] }[] = [];
  for (const { r, start, end } of lines) {
    const last = groups[groups.length - 1];
    if (last && start < last.end) {
      last.end = Math.max(last.end, end);
      last.members.push(r);
    } else {
      groups.push({ end, members: [r] });
    }
  }
  return groups
    .filter((g) => g.members.length > 1)
    .map(({ members }) => ({
      ids: results.filter((r) => members.includes(r)).map((r) => r.id),
      marks: members.every((r) => r.marks !== null)
        ? members.reduce((sum, r) => sum + r.marks! * SCORE[r.status], 0)
        : null,
    }));
}

export function computeCoverage(results: CheckedResult[]): Coverage {
  const counts: Record<FinalStatus, number> = { met: 0, partial: 0, missing: 0, unverified: 0, not_assessed: 0 };
  for (const r of results) counts[r.status] += 1;

  const weighted = results.length > 0 && results.every((r) => r.marks !== null && r.marks > 0);
  let total = 0;
  let earned = 0;
  for (const r of results) {
    const w = weighted ? (r.marks as number) : 1;
    total += w;
    earned += w * SCORE[r.status];
  }
  // no score at all is honest when nothing was assessed. 0% would say the draft covers nothing
  const percent = counts.not_assessed < results.length ? Math.round((earned / total) * 100) : null;
  return { percent, weighted, counts };
}

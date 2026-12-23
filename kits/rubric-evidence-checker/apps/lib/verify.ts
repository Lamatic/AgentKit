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
// (a model writing JSON often turns "double" quote marks into 'single' ones)
const SAME: [RegExp, string][] = [
  [/["'`´ʼ′″«»\u2018-\u201f]/, "'"],
  [/[\u2010-\u2015−]/, "-"],
  [/ς/, "σ"],
];
const sameAs = (ch: string) => SAME.find(([style]) => style.test(ch))?.[1] ?? ch;
const ZERO_WIDTH = /[\u200b-\u200f\u202a\u202c\u2060\u2066-\u2069\ufe0f\ufeff\u00ad]/;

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
    for (const ch of segment) if (!ZERO_WIDTH.test(ch)) plain += sameAs(ch);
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
    // "- 5 degrees" at the start of a line can be a minus sign
    .replace(/^[ \t]*(?:[-–](?![ \t]*\p{N})|[*•▪●◦‣·>])[ \t]+/gmu, blank)
    .replace(/(?<!\p{N})[•▪●◦‣]|[•▪●◦‣](?!\p{N})/gu, blank)
    // "2**10" is a power and "a__b" is a name, not bold
    .replace(/(?<![\p{L}\p{N}])(?:\*\*|__)|(?:\*\*|__)(?![\p{L}\p{N}])/gu, blank)
    .replace(/(?<![\p{L}\p{N}*_])[*_`](?=\S)|(?<=\S)[*_`](?![\p{L}\p{N}*_])/gu, blank)
    .replace(/(?<=\p{L})-[ \t]*\r?\n[ \t]*(?=\p{Ll})/gu, (m) => (keepHyphen ? "-" + blank(m.slice(1)) : blank(m)))
    // "Covid-\n19" and "non-\nEuropean" always keep theirs
    .replace(/(?<=\p{L}-)[ \t]*\r?\n[ \t]*(?=[\p{N}\p{Lu}])/gu, blank)
    // spacing and marks people type in different ways: "20 %", "clear -- we", "clear — we", "clear [1], we"
    .replace(/(?<=\p{N})\s(?=%)/gu, blank)
    .replace(/ ?\[\d{1,3}(?:[,–-] ?\d{1,3})*\]/g, blank)
    .replace(/(?<=[^\s\p{N}])( ?)(--|[—–]|(?<= )-(?= ))( ?)(?=[^\s\p{N}])/gu, (_, a, dash, b) => blank(a) + "-" + blank(dash.slice(1) + b));
}

// quote marks / punctuation the model sometimes adds around a copied passage
const WRAP_START = /^(?:["'`«»\u2018-\u201f(\s…]|\.{3})+/;
const WRAP_END = /["'`«»\u2018-\u201f\s]/;
const TRAILING_PUNCT = /[.,;:!?'")]/;

/** Drops matching characters from the end. A pattern like /\s+$/ takes minutes on a long run in the middle of a text. */
function dropEnd(s: string, chars: RegExp): string {
  let end = s.length;
  while (chars.test(s.charAt(end - 1))) end--;
  return s.slice(0, end);
}

function paragraphStarts(draft: string): number[] {
  const starts = [0];
  const re = /\n[ \t]*\n+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(draft)) !== null) starts.push(m.index + m[0].length);
  return starts;
}

/** The quote the way it gets matched: without the quote marks the model sometimes wraps it in. */
export function cleanQuote(quote: string): string {
  return dropEnd(quote.replace(WRAP_START, ""), WRAP_END);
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
 * lines), "9.6", "1,500", "3/4", "-5", "£20", "20%" and "C++". An em dash isn't part of a word.
 */
const TOKEN = (() => {
  const char = "[\\p{L}\\p{N}\\p{M}]";
  const sign = `(?:(?<!${char}|\\.)[-+±−–.<>≤≥~$€£¥₹]{1,3}(?=\\p{N}))?`;
  const joins = [
    `['’‛′＇´\`ʼ‐‑_\\u200b-\\u200d\\u2060\\ufeff\\u00ad-]+(?=${char})`,
    "(?<=\\p{L})-[ \\t]*\\r?\\n[ \\t]*(?=\\p{L})",
    "(?<=\\p{N})(?:[.,:/^–−]|\\*\\*)(?=\\p{N})",
    // "1 500 people"
    "(?<=(?<!\\p{N})\\p{N}{1,3})[ \\u00a0\\u202f](?=\\p{N}{3}(?!\\p{N}))",
  ].join("|");
  return new RegExp(`${sign}${char}+(?:(?:${joins})${char}+)*(?:(?<=\\p{N})[ \\t\\u00a0\\u202f]?[%‰°€£]|(?<=\\p{L})(?:\\+\\+|#))?`, "gu");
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
export type DraftIndex = { draft: string; readings: (() => Reading)[]; paragraphs: number[]; inside: Uint8Array };

export function indexDraft(draft: string): DraftIndex {
  const reading = (clean: (s: string) => string) => {
    let ready: Reading | null = null;
    return () => (ready ??= { ...normalizeWithMap(clean(draft)), clean });
  };
  return {
    draft,
    paragraphs: paragraphStarts(draft),
    inside: insideTokens(draft),
    // the plain text first. The other two are the same words, read without what a paste added
    readings: [reading((s) => s), reading((s) => withoutPasteMarks(s, false)), reading((s) => withoutPasteMarks(s, true))],
  };
}

// "We think the team can" isn't what "We think the team can not" says
const NOT_AFTER = /^[ \t]*\r?\n?[ \t]*(?:not|never|'t|’t)(?!\p{L})/iu;
const NOT_BEFORE = /(?<!\p{L})(?:not|never|no)[ \t]*\r?\n?[ \t]*$/iu;

/** True when the word right outside the quote turns its meaning around, and the quote left it out. */
function dropsNot(draft: string, { start, end }: { start: number; end: number }): boolean {
  return NOT_AFTER.test(draft.slice(end, end + 20)) || NOT_BEFORE.test(draft.slice(Math.max(0, start - 20), start));
}

/** Every place the quote appears as whole words, in order. */
export function findAll(index: DraftIndex, quote: string): { start: number; end: number }[] {
  for (const reading of index.readings) {
    const { norm, map, ends, clean } = reading();
    const plain = normalizeWithMap(cleanQuote(clean(quote))).norm;
    for (const needle of new Set([plain, dropEnd(plain, TRAILING_PUNCT)])) {
      if (!needle) continue;
      const hits = [];
      let at = norm.indexOf(needle);
      while (at !== -1) {
        // a hit that cuts a word is skipped, a later one might be whole
        const hit = { start: map[at], end: ends[at + needle.length - 1] };
        const whole = wholeWords(norm, at, needle) && !index.inside[hit.start] && !index.inside[hit.end] && !dropsNot(index.draft, hit);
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

/**
 * The AI sometimes joins several real passages with "...". That isn't in the draft word for word, but if every
 * piece is there, in order and long enough, the evidence is real. The longest piece then stands for all of them.
 */
function longestPiece(index: DraftIndex, quote: string): string | null {
  const pieces = quote.split(/\s*(?:\[?(?:\.{3,}|…)\]?)\s*/).filter((p) => /[\p{L}\p{N}]/u.test(p));
  if (pieces.length < 2) return null;
  let from = 0;
  for (const piece of pieces) {
    const hit = findAll(index, piece).find((h) => h.start >= from);
    if (!hit || wordCount(piece) < MIN_QUOTE_WORDS) return null;
    from = hit.end;
  }
  return pieces.reduce((a, b) => (wordCount(b) > wordCount(a) ? b : a));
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

/** A title can be shorter than other evidence, if the criterion asks for one and it has a line to itself near the top. */
function isTitle(criterion: string, draft: string, start: number, end: number): boolean {
  return /\btitle\b/i.test(criterion) && start < 300 &&
    /(?:^|\n)[^\p{L}\p{N}\n]*(?:title:\s*)?$/iu.test(draft.slice(0, start)) && /^[^\p{L}\p{N}\n]*(?:\n|$)/u.test(draft.slice(end));
}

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

    if (!r || duplicated.has(c.id)) {
      return {
        ...base, modelStatus: null, status: "not_assessed", quote: "", match: noMatch, reasoning: "", nextStep: "",
        note: r
          ? "The model gave more than one answer for this criterion, so it isn't counted. Run the check again."
          : "The model did not return a result for this criterion. Run the check again.",
      };
    }

    const modelStatus = toModelStatus(r.status);
    let quote = text(r.evidence_quote);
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
    let match = noMatch;
    const unverified = (note: string): CheckedResult => ({ ...base, modelStatus, status: "unverified", quote, match, reasoning, nextStep, note });
    if (!quote) return unverified("Marked as covered but no quote was given as evidence, so it isn't counted.");

    match = findQuote(index, quote);
    let note: string | null = null;
    const piece = match.found ? null : longestPiece(index, quote);
    if (piece) {
      quote = piece;
      match = findQuote(index, piece);
      note = "The AI joined several passages here. All of them are in your draft, and this is the longest.";
    }
    if (!match.found) {
      return unverified("The quote given as evidence isn't in your draft word for word, so this isn't counted. Check this criterion yourself.");
    }
    // count the words in what actually matched in the draft, not in the model's text,
    // which can have an ellipsis or other punctuation the matcher dropped
    const { start, end } = match as { start: number; end: number };
    if (wordCount(draft.slice(start, end)) < MIN_QUOTE_WORDS && !isTitle(c.criterion, draft, start, end)) {
      return unverified(`The evidence is too short (under ${MIN_QUOTE_WORDS} words) to show this criterion is covered, so it isn't counted.`);
    }
    return { ...base, modelStatus, status: modelStatus, quote, match, reasoning, nextStep, note };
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

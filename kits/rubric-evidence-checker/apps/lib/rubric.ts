/**
 * Parses whatever rubric the student pastes into a list of criteria (before the LLM sees it).
 * Works with bullets, numbering and marks like "(10 marks)", "[10]", "10 pts", "20%", "- 10 points" or "| 10".
 */

export type Criterion = {
  id: string;
  criterion: string;
  marks: number | null;
};

export const LIMITS = {
  maxCriteria: 25,
  maxCriterionChars: 400,
  maxRubricChars: 10_000,
  maxBriefChars: 3_000,
  maxDraftChars: 60_000,
  minDraftWords: 30,
} as const;

// list markers at the start of a line: "-", "*", "•", "1.", "1)", "(1)", "a.", "a)", "(a)", "C1:", "C1 -".
const LIST_MARKER =
  /^(?:[-*•▪◦·]+|\(?\d{1,3}[.)]|\(\d{1,3}\)|\(?[a-zA-Z][.)]|\([a-zA-Z]\)|[Cc]\d{1,3}\s*[:.)-])\s+/;

// marks with a unit, in brackets anywhere: "(10 marks)", "[5 points]", "(20%)"
const MARKS_BRACKETED = /[([]\s*(\d{1,3}(?:\.\d+)?)\s*(?:marks?|pts?\.?|points?|%)\s*[)\]]/i;
// or at the end of the line: "10 marks", "10 pts", "20%"
const MARKS_AT_END = /(?:^|\s)(\d{1,3}(?:\.\d+)?)\s*(?:marks?|pts?|%)\.?\s*$/i;
// "points" at the end only counts after a separator ("- 10 points", "| 10 points"), because
// "Discuss at least 3 points" is part of the criterion, not its marks
const POINTS_AT_END = /(?:\s[-–—|:]|\t)\s*(\d{1,3}(?:\.\d+)?)\s*points?\.?\s*$/i;

// just a number at the end of the line: "[10]", "(10)", "- 10", "| 10"
const MARKS_TRAILING_NUMBER = /(?:[([]\s*(\d{1,3}(?:\.\d+)?)\s*[)\]]|(?:\s[-–—|:]|\t)\s*(\d{1,3}(?:\.\d+)?))\s*$/;

const TRAILING_SEPARATORS = /[\s\-–—|:,;]+$/;

// a title or table header on its own line: "Rubric", "Marking criteria", "Criterion | Marks"
const TITLE =
  /^(?:(?:(?:assessment|marking|grading|assignment)\s+)?(?:rubric|criteria|criterion|scheme)|marks?|points?|weight(?:ing|age)?|max(?:imum)?(?:\s+marks?)?|[\s|:])+$/i;
// "Total", "Total (30 marks)", "Total marks: 30", "Total | 30". It adds up the others, it isn't one
const TOTAL = /^(?:grand\s+|overall\s+)?total(?:\s+(?:marks?|points?|score))?[\s:=|(\[–—-]*\d*(?:\.\d+)?\s*(?:\/\s*\d+)?\s*(?:marks?|pts?\.?|points?|%)?[\s)\]]*$/i;

function isHeading(line: string): boolean {
  if (line.length > 40) return false;
  // "Rubric:", "Section A:"
  return (line.endsWith(":") && !/\d/.test(line)) || TITLE.test(line) || TOTAL.test(line);
}

function extractMarks(line: string): { text: string; marks: number | null } {
  const withUnit = line.match(MARKS_BRACKETED) ?? line.match(MARKS_AT_END) ?? line.match(POINTS_AT_END);
  if (withUnit && withUnit.index !== undefined) {
    const text = (line.slice(0, withUnit.index) + " " + line.slice(withUnit.index + withUnit[0].length))
      .replace(/\s+/g, " ")
      .replace(TRAILING_SEPARATORS, "")
      .trim();
    return { text, marks: Number(withUnit[1]) };
  }
  const trailing = line.match(MARKS_TRAILING_NUMBER);
  if (trailing && trailing.index !== undefined) {
    const text = line.slice(0, trailing.index).replace(TRAILING_SEPARATORS, "").trim();
    // only count it as marks if there's still a criterion left after removing it
    if (text.length >= 3) return { text, marks: Number(trailing[1] ?? trailing[2]) };
  }
  return { text: line.replace(TRAILING_SEPARATORS, "").trim(), marks: null };
}

export type ParseResult = { ok: true; criteria: Criterion[] } | { ok: false; error: string };

export function parseRubric(raw: string): ParseResult {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { ok: false, error: "Paste at least one rubric criterion." };
  }
  if (raw.length > LIMITS.maxRubricChars) {
    return { ok: false, error: `The rubric is too long (over ${LIMITS.maxRubricChars.toLocaleString("en-US")} characters).` };
  }

  const criteria: Criterion[] = [];
  const seen = new Map<string, number | null>();

  for (const rawLine of raw.split(/\r?\n/)) {
    // the outer pipes of a pasted table row, and the "|---|---|" under its header
    let line = rawLine.trim().replace(/^\|\s*|\s*\|$/g, "");
    if (!line || /^[\s|:-]+$/.test(line)) continue;
    line = line.replace(LIST_MARKER, "").trim();
    if (isHeading(line)) continue;
    const { text, marks } = extractMarks(line);
    if (text.length < 3) continue;

    const key = text.toLowerCase();
    const cleanMarks = marks !== null && marks > 0 ? marks : null;
    if (seen.has(key)) {
      // an exact repeat is just a copy-paste slip, but different marks would change the total
      if (seen.get(key) === cleanMarks) continue;
      return {
        ok: false,
        error: `"${text}" is in the rubric twice with different marks. Remove one so the total is right.`,
      };
    }
    seen.set(key, cleanMarks);

    if (text.length > LIMITS.maxCriterionChars) {
      return {
        ok: false,
        error: `One criterion is longer than ${LIMITS.maxCriterionChars} characters. Put each criterion on its own line.`,
      };
    }
    criteria.push({ id: `C${criteria.length + 1}`, criterion: text, marks: cleanMarks });
    if (criteria.length > LIMITS.maxCriteria) {
      return { ok: false, error: `Found more than ${LIMITS.maxCriteria} criteria. Keep one criterion per line and remove descriptor text.` };
    }
  }

  if (criteria.length === 0) {
    return { ok: false, error: "No criteria found. Put each rubric criterion on its own line." };
  }
  return { ok: true, criteria };
}

export function countWords(text: string): number {
  const words = text.trim().match(/\S+/g);
  return words ? words.length : 0;
}

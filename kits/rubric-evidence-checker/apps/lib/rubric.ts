/**
 * Parses whatever rubric the student pastes into a list of criteria (before the LLM sees it).
 * Works with bullets, numbering and marks like "(10 marks)", "[10]", "10 pts", "20%", "/10", "Method: 10" or
 * "out of 10", and with tables pasted from Word, Canvas or a web page (one row per criterion).
 * It can't read every layout, so the form shows what it understood before anything is sent.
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
  maxQuoteChars: 5_000,
  minDraftWords: 30,
} as const;

// list markers at the start of a line: "-", "*", "•", "1.", "1)", "(1)", "a.", "a)", "(a)", "C1:", "C1 -".
const LIST_MARKER =
  /^(?:([-–*•▪●◦·]+)|\(?\d{1,3}[.)]|\(\d{1,3}\)|\(?[a-zA-Z][.)]|\([a-zA-Z]\)|[Cc]\d{1,3}\s*[:.)-])\s+/;

const NUMBER = String.raw`(\d{1,3}(?:[.,]\d{1,2})?)(?![\d.,]*\d)`;
const UNIT = "(?:(?:marks?|pts?|points?|puntos?|pontos?|punkte?)(?: possible)?|%)";
// the lower end of "5-10 marks". The higher one is what the criterion is worth
const FROM = String.raw`(?:\d{1,3}\s*[-–]\s*)?`;

// marks with a unit, in brackets anywhere: "(10 marks)", "[5 points]", "(20%)", "(max 10 marks)", "(25% of grade)"
const MARKS_BRACKETED = new RegExp(
  String.raw`[([](?:[^()[\]]{0,40}[,;])?\s*(?:(?:up to|max\.?|maximum|worth)\s+)?${FROM}${NUMBER}\s*${UNIT}\.?(?:\s+(?:of|each|total|max)\b[^)\]]{0,30})?\s*[)\]]`, "i");
// "Method (5): says how it was done"
const MARKS_BEFORE_COLON = new RegExp(String.raw`^([^()]{3,80})\(${NUMBER}\)\s*:\s+(?=\S)`);
// "/10" or "out of 10" at the end, with or without brackets. "3 out of 4" is a count, not marks
const MARKS_OUT_OF = new RegExp(String.raw`(?:^|[\s:([])(?:\/\s*|(?<!\d\s{0,3})out of\s+)${NUMBER}\s*${UNIT}?\s*[)\]]?\s*$`, "i");
// or at the end of the line: "10 marks", "10 pts", "20%", "up to 6 marks"
const MARKS_AT_END = new RegExp(String.raw`(?:^|[\s:])(?:up to\s+)?${FROM}${NUMBER}\s*(?:marks?|pts?|puntos?|pontos?|punkte?|%)\.?\s*$`, "i");
// "points" at the end only counts after a separator ("- 10 points", "| 10 points"), because
// "Discuss at least 3 points" is part of the criterion, not its marks
const POINTS_AT_END = new RegExp(String.raw`(?:\s[-–—|:]|[:\t])\s*${NUMBER}\s*points?\.?\s*$`, "i");
// or when most lines end that way ("Method 20 points"), which can't be a coincidence
const POINTS_LOOSE = new RegExp(String.raw`(?:^|\s)${NUMBER}\s*points?\.?\s*$`, "i");

// just a number at the end of the line: "[10]", "(10)", "- 10", "| 10", "Method: 10"
const MARKS_TRAILING_NUMBER = new RegExp(String.raw`(?:[([]\s*${NUMBER}\s*[)\]]|(?:\s[-–—|]|(?<=[\p{L})\s]):|\t)\s*(?:up to\s+)?${NUMBER})\s*$`, "iu");

// "fell by 20%", "at least 3 points", "within 10%": the number belongs to the sentence
const PART_OF_SENTENCE = /\b(?:by|to|of|than|at|about|around|over|under|nearly|almost|only|within|from|least|most|minus|plus|or)\s*$/i;

// "Minimum sources: 3" asks for something, it isn't worth 3 marks
const ASKS_FOR_A_NUMBER = /\b(?:min(?:imum)?|max(?:imum)?|number of|word count)\b[^:]*:?\s*$/i;

// a whole line or table cell that is only marks: "25 pts", "/10", "(10 marks)", "Weight 15%". A bare number only counts in a table
const ONLY_MARKS = new RegExp(String.raw`^(?:weight(?:ing)?[\s:]+)?[([]?\s*(?:up to\s+)?(?:(?:\/|out of)\s*${NUMBER}\s*${UNIT}?|${NUMBER}\s*${UNIT})\.?\s*[)\]]?$`, "i");
const ONLY_NUMBER = new RegExp(String.raw`^(?:up to\s+)?${NUMBER}$`, "i");

const TRAILING_SEPARATORS = /[\s\-–—|:,;.]+$/;

// a title or table header on its own line: "Rubric", "Marking criteria", "Criterion | Marks"
const TITLE =
  /^(?:(?:(?:assessment|marking|grading|assignment)\s+)?(?:rubric|criteria|criterion|scheme)|category|component|ratings?|comments?|marks?|pts|points?|weight(?:ing|age)?|max(?:imum)?(?:\s+marks?)?|[\s|:])+$/i;
const ENDS_LIKE_A_TITLE = /\b(?:rubric|(?:marking|mark|grading) (?:scheme|criteria|grid))\s*:?$/i;
// "Total", "Total (30 marks)", "Total Points: 100 out of 100". It adds up the others, it isn't one
const TOTAL_START = /^(?:(?:grand|overall)\s+|sub-?)?(?:total|overall)\b/i;
const TOTAL_WORDS = new Set("marks mark points point pts score out of possible available weight weighting grade de sur puntos pontos punkte".split(" "));
// "90-100% Distinction" is a grade band, not a criterion
const GRADE_BAND = new RegExp(String.raw`^\d{1,3}(?:\.\d+)?\s*[-–]\s*\d{1,3}(?:\.\d+)?\s*${UNIT}(?!\p{L})`, "iu");
const ROW_NUMBER = /^\d{1,2}[a-z]?[.)]?$/i;
const LEVEL_POINTS = new RegExp(String.raw`^[([]?${FROM}(\d{1,3}(?:\.\d+)?)\s*${UNIT}(?!\p{L})`, "iu");
const TOP_LEVEL = /\b(?:excellent|exemplary|outstanding|distinction|advanced|exceeds|mastery|full marks)\b/i;

function isTotal(line: string): boolean {
  if (line.length > 60 || !TOTAL_START.test(line)) return false;
  const rest = line.replace(TOTAL_START, "").toLowerCase().match(/\p{L}+/gu) ?? [];
  // "Total" on its own is a total, "Overall" on its own might be a real criterion
  return rest.every((w) => TOTAL_WORDS.has(w)) && (/total/i.test(line) || /\d/.test(line));
}

function isHeading(line: string): boolean {
  if (isTotal(line)) return true;
  if (line.length > 40) return false;
  // "Rubric:", "Section A:"
  return (line.endsWith(":") && !/\d/.test(line)) || TITLE.test(line);
}

const toNumber = (...found: (string | undefined)[]) => Number(found.find((f) => f !== undefined)!.replace(",", "."));
const tidy = (text: string) => text.replace(/\s+/g, " ").replace(TRAILING_SEPARATORS, "").trim();

function extractMarks(line: string, pointsAreMarks: boolean): { text: string; marks: number | null } {
  const bracketed = line.match(MARKS_BRACKETED);
  if (bracketed) {
    const at = bracketed.index!;
    return { text: tidy(`${line.slice(0, at)} ${line.slice(at + bracketed[0].length)}`), marks: toNumber(bracketed[1]) };
  }
  const labelled = line.match(MARKS_BEFORE_COLON);
  if (labelled) return { text: tidy(`${labelled[1].trim()}: ${line.slice(labelled[0].length)}`), marks: toNumber(labelled[2]) };
  for (const pattern of [MARKS_OUT_OF, MARKS_AT_END, POINTS_AT_END, ...(pointsAreMarks ? [POINTS_LOOSE] : []), MARKS_TRAILING_NUMBER]) {
    const m = line.match(pattern);
    if (!m) continue;
    const before = line.slice(0, m.index);
    const text = tidy(before);
    if (pattern === MARKS_TRAILING_NUMBER && ASKS_FOR_A_NUMBER.test(before)) continue;
    // only count it as marks if there's still a criterion left after removing it
    if (text.length >= 3 && !PART_OF_SENTENCE.test(before)) return { text, marks: toNumber(...m.slice(1)) };
  }
  return { text: tidy(line), marks: null };
}

type Header = { best: number | null; marks: number | null };

/** The top row of a table: which column describes the best work, and what it's worth if it says so. */
function readHeader(cells: string[]): Header {
  let best: number | null = null;
  let marks: number | null = null;
  let highest = 0;
  cells.forEach((cell, i) => {
    const numbers = i > 0 ? (cell.match(/\d{1,3}(?:\.\d+)?/g) ?? []).map(Number) : [];
    const top = numbers.length > 0 ? Math.max(...numbers) : 0;
    if (top > highest) [highest, best] = [top, i];
    // "90-100%" names a level, it isn't what each row is worth
    if (top > (marks ?? 0) && !cell.includes("%")) marks = top;
  });
  if (best === null) {
    const named = cells.findIndex((cell, i) => i > 0 && TOP_LEVEL.test(cell));
    best = named > 0 ? named : null;
  }
  return { best, marks };
}

function readRow(cells: string[], header: Header | null, pointsAreMarks: boolean): { text: string; marks: number | null } {
  const name = extractMarks(cells[0], pointsAreMarks);
  const last = cells.findLast((c) => c !== "") ?? "";
  const withUnit = cells.slice(1).flatMap((c) => [c.match(ONLY_MARKS)].filter((m) => m !== null));
  const worth = withUnit.length === 1 ? withUnit[0] : last === cells[0] ? null : (last.match(ONLY_MARKS) ?? last.match(ONLY_NUMBER));
  // "5 pts: clear", "3 pts: unclear": each level has its own points, and the top one is what the row is worth
  const levels = cells.slice(1).flatMap((c) => c.match(LEVEL_POINTS)?.[1] ?? []).map(Number);
  const marks = name.marks ?? (levels.length > 1 ? Math.max(...levels) : worth ? toNumber(...worth.slice(1)) : (header?.marks ?? null));
  // the best level says what full marks look like, which the AI needs more than the name alone
  const best = header?.best ? (cells[header.best] ?? "").replace(GRADE_BAND, "").replace(/^[\s:]+/, "") : "";
  return { text: best && !ONLY_NUMBER.test(best) ? tidy(`${name.text}: ${best}`) : name.text, marks };
}

const clip = (text: string) =>
  text.length <= LIMITS.maxCriterionChars ? text : text.slice(0, LIMITS.maxCriterionChars - 1).replace(/\s+\S*$/, "") + "…";

/** `look` is how the line is set out (bullet, number, indent, column of its marks), so a heading can be told from its parts */
type Item = { text: string; marks: number | null; bullet: boolean; look: string };

function readItems(raw: string): Item[] {
  const lines = raw
    .split(/\r?\n/)
    // the outer pipes of a pasted table row, and the "|---|---|" under its header
    .map((l) => l.trimEnd().replace(/^\s*\|\s*|\s*\|$/g, ""))
    .filter((l) => l.trim() && !/^[\s|:-]+$/.test(l));
  const ends = lines.filter((l) => POINTS_LOOSE.test(l) && !PART_OF_SENTENCE.test(l.replace(POINTS_LOOSE, ""))).length;
  const pointsAreMarks = ends >= 2 && ends >= lines.length / 2;

  // a table can number its rows in a column of their own
  const split = (l: string) => l.split(/\t|\|/).map((c) => c.trim());
  const numbered = lines.map(split).filter((c) => c.length >= 3 && ROW_NUMBER.test(c[0])).length >= 2;

  const items: Item[] = [];
  let header: Header | null = null;
  let lastLineWasItem = false;
  lines.forEach((fullLine, i) => {
    const cells = split(fullLine);
    if (numbered && cells.length >= 3 && (ROW_NUMBER.test(cells[0]) || items.length === 0)) cells.shift();
    const rawLine = cells.length > 1 ? cells.join("\t") : fullLine;
    const line = rawLine.trim().replace(LIST_MARKER, "").trim();
    const marker = rawLine.trim().match(LIST_MARKER);
    const bullet = !!marker?.[1];
    const kind = bullet ? "bullet" : marker ? marker[0].replace(/\d+/, "1").replace(/[a-z]/, "a").replace(/[A-Z]/, "A") : "plain";
    const indent = rawLine.match(/^ */)![0].length;
    const wasItem = lastLineWasItem;
    lastLineWasItem = false;

    const only = line.match(ONLY_MARKS);
    if (only) {
      // Canvas puts the marks on the line under the criterion
      if (wasItem && items[items.length - 1].marks === null) items[items.length - 1].marks = toNumber(...only.slice(1));
      return;
    }
    if (cells.length >= 3 || (header && cells.length === 2)) {
      if (cells[0] === "" || TITLE.test(cells[0])) {
        if (items.length === 0) header = readHeader(cells);
        return;
      }
      cells[0] = cells[0].replace(LIST_MARKER, "").trim();
      if (!isTotal(cells[0])) items.push({ ...readRow(cells, header, pointsAreMarks), bullet: false, look: header ? "row" : `row ${cells.findLastIndex((c) => c !== "")}` });
      return;
    }
    if (isHeading(line) || GRADE_BAND.test(line)) return;
    if (i === 0 && lines.length > 1 && line.length <= 60 && ENDS_LIKE_A_TITLE.test(line)) return;
    items.push({ ...extractMarks(line, pointsAreMarks), bullet, look: /\btotal\s*[)\]]/i.test(line) ? "total" : `${kind} ${indent}` });
    lastLineWasItem = true;
  });
  return items;
}

/**
 * "Report (10)" with "a) Method (4)" and "b) Results (6)" under it: the first line only adds up the others,
 * so counting it too would count those marks twice. The sum alone can be chance (20, 10, 10), so the parts
 * also have to look different from the heading: bulleted, numbered, indented or in another column.
 */
function dropSubtotals(items: Item[]): Item[] {
  const out: Item[] = [];
  for (let i = 0; i < items.length; i++) {
    const { text, marks, look } = items[i];
    const inner = items[i + 1]?.look;
    let sum = 0;
    let end = i + 1;
    while (marks !== null && inner !== look && sum < marks && items[end]?.marks && items[end].look === inner) sum += items[end++].marks!;
    if (marks === null || sum !== marks || end - i < 3) {
      out.push(items[i]);
      continue;
    }
    out.push(...items.slice(i + 1, end).map((part) => ({ ...part, text: `${text}: ${part.text}` })));
    i = end - 1;
  }
  return out;
}

/** "Code quality (20 points)" with plain bullets under it: the bullets explain that criterion, they aren't new ones. */
function foldDetails(items: Item[]): Item[] {
  const isParent = (i: Item) => !i.bullet && i.marks !== null;
  if (items.filter(isParent).length < 2) return items;
  const out: Item[] = [];
  let parent: Item | null = null;
  for (const item of items) {
    if (parent && item.bullet && item.marks === null) {
      parent.text += `${parent.text.includes(": ") ? ";" : ":"} ${item.text}`;
      continue;
    }
    parent = isParent(item) ? { ...item } : null;
    out.push(parent ?? item);
  }
  return out.map((i) => (i.text.length > LIMITS.maxCriterionChars && isParent(i) ? { ...i, text: clip(i.text) } : i));
}

export type ParseResult = { ok: true; criteria: Criterion[] } | { ok: false; error: string; /** set when there are too many, so the extra rows can be removed */ criteria?: Criterion[] };

export function parseRubric(raw: string): ParseResult {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { ok: false, error: "Paste at least one rubric criterion." };
  }
  if (raw.length > LIMITS.maxRubricChars) {
    return { ok: false, error: `The rubric is too long (over ${LIMITS.maxRubricChars.toLocaleString("en-US")} characters).` };
  }

  const criteria: Criterion[] = [];
  const seen = new Map<string, number | null>();

  for (const { text, marks } of dropSubtotals(foldDetails(readItems(raw)))) {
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
  }
  if (criteria.length > LIMITS.maxCriteria) {
    return {
      ok: false,
      error: `Found ${criteria.length} criteria, and the limit is ${LIMITS.maxCriteria}. Remove the rows that aren't criteria.`,
      criteria: criteria.slice(0, 100),
    };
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

/** The AI can't count words, so the app does it and sends the number along with the brief. */
export function briefWithCount(brief: string, draft: string): string {
  return `${brief}\n\nLength of the draft, counted by the app: ${countWords(draft)} words.`;
}

/** The list as plain text, one criterion per line. The form uses it when someone corrects what was read. */
export function rubricText(criteria: Pick<Criterion, "criterion" | "marks">[]): string {
  return criteria.map((c) => `- ${c.criterion}${c.marks === null ? "" : ` (${c.marks} marks)`}`).join("\n");
}

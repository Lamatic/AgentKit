/**
 * Checks the rows the AI read from a pasted rubric. The same rule as for a draft: what isn't in the text doesn't
 * count. A row whose name isn't there is dropped, and so are a description or marks that aren't.
 */

import { parseRubric, rubricText, type Criterion } from "./rubric.ts";

export type ReadRubric = {
  criteria: Criterion[];
  /** names the AI gave that aren't in the pasted text */
  dropped: string[];
  /** headings whose parts don't add up to what the rubric says, for the student to look at */
  notes: string[];
};

const plain = (s: string) => s.normalize("NFKC").toLowerCase().replace(/(?<=\p{L})-[ \t]*\r?\n[ \t]*(?=\p{Ll})/gu, "");
const wordsOf = (s: string) => plain(s).match(/\p{N}+(?:[.,]\p{N}+)*|[\p{L}\p{M}]+/gu) ?? [];

const toNumber = (s: string) => (/^\d{1,3}(?:[.,]\d{1,2})?$/.test(s) ? Number(s.replace(",", ".")) : NaN);

const NEGATION = /^(?:not?|never|cannot|without|t)$/; // "t" is what's left of "doesn't"

/**
 * True when the words are in the text, in the same order and close together. They don't have to touch, because a
 * table copied from a PDF mixes the words of neighbouring cells. Leaving out a "not" changes the meaning, so that
 * doesn't count.
 */
function inOrder(text: string[], words: string[], between: number): boolean {
  if (words.length === 0) return false;
  for (let from = text.indexOf(words[0]); from !== -1; from = text.indexOf(words[0], from + 1)) {
    const end = Math.min(text.length, from + words.length + between);
    let next = 0;
    let last = from;
    let turned = false;
    for (let i = from; i < end && next < words.length; i++) {
      if (text[i] !== words[next]) continue;
      if (i > last + 1 && NEGATION.test(text[last + 1])) turned = true;
      last = i;
      next++;
    }
    if (next === words.length && !turned) return true;
  }
  return false;
}

// the AI sometimes leaves the marks in the name: "Message (2 points)"
const MARKS_IN_NAME = /\s*[([]\s*(?:up to |max\.? )?\d{1,3}(?:[.,]\d+)?\s*(?:marks?|points?|pts?\.?|%)\s*[)\]]\s*$/i;

const oneLine = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/(?:\\[nrt]|[\s|])+/g, " ").trim() : "");
const label = (v: unknown) => oneLine(v).replace(/^\(?\d{1,2}[.)]\s+/, "").replace(MARKS_IN_NAME, "").replace(/[\s:;,–—-]+$/, "");

function readMarks(value: unknown, text: string[]): number | null {
  const marks = toNumber(oneLine(value).replace(/\s*(?:marks?|points?|pts?\.?|%)$/i, ""));
  return marks && text.some((w) => toNumber(w) === marks) ? marks : null;
}

type Row = { name: string; about: string; marks: number | null; section: string; sectionMarks: number | null };

/**
 * A heading with marks of its own counts once. If the rows under it add up to those marks they are the criteria.
 * Teachers make mistakes too, so a sum that's a little off only gets a note. If the rows are worth much less, or
 * have no marks, they only explain the heading, so the heading is the criterion.
 */
function settleSections(rows: Row[], notes: string[]): Row[] {
  const out: Row[] = [];
  for (let i = 0; i < rows.length; ) {
    // the heading can come back as a row of its own above its parts
    const first = rows[i];
    const listed = !first.section && rows[i + 1]?.section === first.name;
    const section = listed ? first.name : first.section;
    const marks = listed ? (first.marks ?? rows[i + 1].sectionMarks) : first.sectionMarks;
    const start = listed ? i + 1 : i;
    let end = start + 1;
    while (section && rows[end]?.section === section) end++;
    const group = rows.slice(start, end);
    i = end;
    if (!section || marks === null) {
      out.push(...group);
      continue;
    }
    const sum = group.reduce((total, r) => total + (r.marks ?? NaN), 0);
    if (Math.abs(sum - marks) <= marks / 5) {
      if (Math.abs(sum - marks) > 0.01) notes.push(`"${section}" is worth ${marks} in your rubric, but its rows add up to ${Math.round(sum * 100) / 100}.`);
      out.push(...group.map((r) => (r.name === section ? r : { ...r, name: `${section}: ${r.name}` })));
      continue;
    }
    // the last part of a section sometimes comes back without its heading
    while (rows[i] && !rows[i].section && rows[i].marks === null && rows[i + 1]?.section !== rows[i].name) group.push(rows[i++]);
    if (group.some((r) => r.marks !== null)) notes.push(`The rows under "${section}" don't add up to its ${marks} marks, so it was kept as one row.`);
    out.push({ name: section, about: group.map((r) => r.name).join("; "), marks, section: "", sectionMarks: null });
  }
  return out;
}

/** The list is kept as text in the rubric box, so a row has to read back the same way. The description goes if it's in the way. */
function toCriterion({ name, about, marks }: Row): Pick<Criterion, "criterion" | "marks"> | null {
  for (const criterion of about ? [`${name}: ${about}`, name] : [name]) {
    const back = parseRubric(rubricText([{ criterion, marks }])).criteria;
    if (back?.length === 1 && back[0].marks === marks) return back[0];
  }
  return null;
}

export function checkRows(raw: unknown, pasted: string): ReadRubric {
  const text = wordsOf(pasted);
  const isThere = (s: string, spread: number) => {
    const words = wordsOf(s);
    return inOrder(text, words, 12 + spread * words.length);
  };
  const dropped: string[] = [];
  const rows: Row[] = [];
  for (const row of Array.isArray(raw) ? raw : []) {
    if (!row || typeof row !== "object") continue;
    const name = label(row.name);
    if (name.length < 3) continue;
    if (!isThere(name, 1)) {
      dropped.push(name);
      continue;
    }
    // "0. Not handed in" is the worst level, and nobody should be told to aim for it
    const about = oneLine(row.description).replace(/^(?:\(0\)|0(?:\.0)?\s*[.:)–-])\s.*$/, "");
    const section = label(row.section);
    const known = section.length >= 3 && isThere(section, 1);
    rows.push({
      name,
      about: isThere(about, 4) ? about : "",
      marks: readMarks(row.marks, text),
      section: known ? section : "",
      sectionMarks: known ? readMarks(row.section_marks, text) : null,
    });
  }

  const criteria: Criterion[] = [];
  const notes: string[] = [];
  const settled = settleSections(rows, notes);
  for (const row of settled) {
    // "Content" under two headings is two criteria, so the heading goes in front to tell them apart
    const repeated = settled.filter((r) => r.name === row.name).length > 1;
    const name = repeated && row.section && row.section !== row.name ? `${row.section}: ${row.name}` : row.name;
    const c = toCriterion({ ...row, name });
    if (!c) dropped.push(name);
    else if (criteria.some((old) => old.criterion === c.criterion)) notes.push(`"${name}" was in the list twice, so it's kept once.`);
    else criteria.push({ ...c, id: `C${criteria.length + 1}` });
  }
  return { criteria, dropped, notes };
}

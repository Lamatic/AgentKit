/** Signs that the plain reader got a pasted rubric wrong, so the page can say so instead of leaving it to be noticed. */

import type { Criterion } from "./rubric.ts";

// how well something was done, not what gets marked
const LEVEL = /^(?:[A-F][+-]?|excellent|exemplary|outstanding|distinction|very good|good|adequate|satisfactory|sufficient|fair|average|basic|marginal|limited|poor|weak|needs? (?:work|improvement)|unsatisfactory|insufficient|inadequate|fail(?:ing)?|pass|proficient|advanced|developing|beginning|beginner|competent|mastery|superior|(?:exceeds|meets|below|approaching)\b.*)[\s:.]*$/i;
// "Rubric for History Essays", in the languages people have pasted
const TITLE = /\b(?:rubric|criteria|grading|marking|evaluation form|r[úu]brica|criterios|bewertung\p{L}*|grille|crit[èe]res)(?!\p{L})/iu;
const RANGE = /^\d{1,3}(?:\.\d+)?\s*[-–]\s*\d/;
const STATED_TOTAL = /^\s*(?:grand |overall )?total\b[^\n\d]{0,30}(\d{1,3}(?:[.,]\d+)?)\s*(?:marks?|points?|pts?|%)?\s*$/im;

/** Why the list may be wrong, in words for the student. Null if nothing stands out. */
export function findDoubt(pasted: string, criteria: Criterion[]): string | null {
  const marked = criteria.filter((c) => c.marks !== null);
  const total = pasted.match(STATED_TOTAL)?.[1];
  const sum = marked.reduce((all, c) => all + c.marks!, 0);
  if (total && marked.length > 0 && Math.abs(sum - Number(total.replace(",", "."))) > 0.01) {
    return `Your rubric says ${total} in total, but these rows add up to ${Math.round(sum * 100) / 100}.`;
  }
  if (marked.length > 0 && marked.length < criteria.length) return "Some rows have marks and some don't.";
  const [first] = criteria;
  if (first && first.marks === null && !first.criterion.includes(":") && TITLE.test(first.criterion)) return "The first row looks like a title, not a point.";
  if (marked.length > 2 && marked.some((c) => Math.abs(c.marks! * 2 - sum) < 0.01)) return "One row has as many marks as all the others together, so it may be a heading.";
  if (criteria.some((c) => LEVEL.test(c.criterion) || RANGE.test(c.criterion))) return "Some rows look like levels, not points.";
  if (criteria.some((c) => /^\p{Ll}/u.test(c.criterion))) return "Some rows look like pieces of a longer line.";
  if (criteria.length === 1 || criteria.length > 15) return `Your rubric was read as ${criteria.length === 1 ? "one row" : `${criteria.length} rows`}, which is unusual.`;
  return null;
}

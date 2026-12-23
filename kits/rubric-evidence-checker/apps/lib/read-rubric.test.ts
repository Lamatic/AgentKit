import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRows } from "./read-rubric.ts";
import { parseRubric, rubricText } from "./rubric.ts";

const row = (name: string, marks = "", description = "", section = "", section_marks = "") => ({ name, marks, description, section, section_marks });
const read = (rows: unknown, pasted: string) => checkRows(rows, pasted).criteria.map((c) => [c.criterion, c.marks]);

test("a row, a description or marks that aren't in the pasted text are dropped", () => {
  const pasted = "Thesis (10 marks): clear and arguable\nEvidence (20 marks): three sources";
  const { criteria, dropped } = checkRows(
    [row("Thesis", "10", "clear and arguable"), row("Originality", "20"), row("Evidence", "25", "five sources")], pasted);
  assert.deepEqual(criteria, [
    { id: "C1", criterion: "Thesis: clear and arguable", marks: 10 },
    { id: "C2", criterion: "Evidence", marks: null },
  ]);
  assert.deepEqual(dropped, ["Originality"]);
});

test("a name counts when a PDF mixed a neighbouring cell into it, but not when its words are far apart", () => {
  const pasted = "Focus &\nOff topic\nSequencing (15\npoints)\n\nLogical with\nclear transitions";
  assert.deepEqual(read([row("Focus & Sequencing", "15", "Logical with clear transitions")], pasted), [["Focus & Sequencing: Logical with clear transitions", 15]]);
  assert.deepEqual(read([row("Focus &\\nSequencing (15 points)", "15")], pasted), [["Focus & Sequencing", 15]], "leftover line breaks and marks are cleaned off");
  assert.deepEqual(read([row("Focus Sequencing")], `Focus ${"word ".repeat(40)} Sequencing`), []);
  assert.deepEqual(read([row("Sequencing Focus")], pasted), [], "the order has to be the same");
  assert.deepEqual(read([row("Research methods")], "Research meth-\nods 10"), [["Research methods", null]]);
});

test("marks can be a weight, a percentage or a decimal", () => {
  const pasted = "Content\nWeight 20.00%\nStyle 0.55\nGrammar 7,5";
  assert.deepEqual(read([row("Content", "20.00"), row("Style", "0.55"), row("Grammar", "7,5 points")], pasted), [["Content", 20], ["Style", 0.55], ["Grammar", 7.5]]);
  assert.deepEqual(read([row("Content", "2"), row("Style", "all")], pasted), [["Content", null], ["Style", null]], "20 isn't 2");
});

test("a section counts once: by its parts if they add up to its marks, by its heading if they don't", () => {
  const pasted = "1. Content (30%)\nSummary (20%)\nBackground (10%)\n2. Basics (6 pts)\n- Length (1)\n- Pictures (1)\n3. Methods (11 pts)";
  const rows = [
    row("Summary", "20", "", "1. Content", "30%"), row("Background", "10", "", "1. Content", "30%"),
    row("Length", "1", "", "Basics", "6"), row("Pictures", "1", "", "Basics", "6"), row("3. Methods", "11"),
  ];
  const expected = [["Content: Summary", 20], ["Content: Background", 10], ["Basics: Length; Pictures", 6], ["Methods", 11]];
  assert.deepEqual(read(rows, pasted), expected);
  assert.deepEqual(read([row("Content", "30"), ...rows], pasted), expected, "the heading as a row of its own changes nothing");
});

test("a heading without marks keeps its parts", () => {
  const pasted = "Content\nSummary\nBackground\nForm\nGrammar";
  const rows = [row("Summary", "", "", "Content"), row("Background", "", "", "Content"), row("Grammar", "", "", "Form")];
  assert.deepEqual(read(rows, pasted), [["Summary", null], ["Background", null], ["Grammar", null]]);
});

test("the list reads back the same from the rubric box", () => {
  const pasted = "Pages (5): at least 10 pages (worth 3 points)\nLayout | 4";
  const { criteria } = checkRows([row("Pages", "5", "at least 10 pages (worth 3 points)"), row("Layout", "4")], pasted);
  assert.deepEqual(criteria.map((c) => c.marks), [5, 4]);
  assert.deepEqual(parseRubric(rubricText(criteria)).criteria, criteria);
});

test("nonsense from the AI gives no rows", () => {
  for (const raw of [null, "", "text", {}, [null, 3, "x", {}, { name: 5 }, { name: "ab" }, { name: ["Thesis"] }]]) assert.deepEqual(checkRows(raw, "Thesis 5 ab").criteria, []);
});

test("a heading whose rows are a little off keeps its rows, with a note", () => {
  const pasted = "Design (48 points)\nGoal 6\nPlan 12\nData 9\nResult 9\nTheory 9";
  const parts = [["Goal", "6"], ["Plan", "12"], ["Data", "9"], ["Result", "9"], ["Theory", "9"]].map(([n, m]) => row(n, m, "", "Design", "48"));
  const { criteria, notes } = checkRows(parts, pasted);
  assert.deepEqual(criteria.map((c) => c.marks), [6, 12, 9, 9, 9]);
  assert.deepEqual(notes, ['"Design" is worth 48 in your rubric, but its rows add up to 45.']);
});

test("the level worth nothing is never used as the description", () => {
  const pasted = "Notebook (5 points)\n0. Notebook has not been kept.\n5. Notebook is complete.";
  assert.deepEqual(read([row("Notebook", "5", "0. Notebook has not been kept.")], pasted), [["Notebook", 5]]);
  for (const best of ["0-2 errors", "0 errors"]) assert.deepEqual(read([row("Notebook", "5", best)], `${pasted} ${best}`), [[`Notebook: ${best}`, 5]]);
});

test("the same name under two headings stays two rows", () => {
  const pasted = "Report\nContent 10\nStyle 5\nTalk\nContent 20\nStyle 5";
  const rows = [row("Content", "10", "", "Report"), row("Style", "5", "", "Report"), row("Content", "20", "", "Talk"), row("Style", "5", "", "Talk")];
  assert.deepEqual(read(rows, pasted), [["Report: Content", 10], ["Report: Style", 5], ["Talk: Content", 20], ["Talk: Style", 5]]);
});

test("a row that comes twice, and rows that don't fit their heading, get a note", () => {
  const twice = checkRows([row("Thesis", "10"), row("Thesis", "10")], "Thesis 10");
  assert.equal(twice.criteria.length, 1);
  assert.match(twice.notes.join(), /"Thesis" was in the list twice/);
  const rows = ["Content", "Style", "Sources"].map((name) => row(name, "20", "", "Report", "40"));
  const merged = checkRows(rows, "Report 40\nContent 20\nStyle 20\nSources 20");
  assert.deepEqual(merged.criteria.map((c) => c.marks), [40]);
  assert.match(merged.notes.join(), /"Report" don't add up to its 40 marks/);
});

test("a \"not\" can't be left out", () => {
  assert.deepEqual(read([row("Does use Wikipedia")], "Does not use Wikipedia"), []);
  assert.deepEqual(read([row("Does not use Wikipedia")], "Does not use Wikipedia"), [["Does not use Wikipedia", null]]);
});

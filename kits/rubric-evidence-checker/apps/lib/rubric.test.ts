import { test } from "node:test";
import assert from "node:assert/strict";
import { briefWithCount, parseRubric, rubricText, countWords, LIMITS } from "./rubric.ts";

function ok(raw: string) {
  const r = parseRubric(raw);
  assert.equal(r.ok, true, r.ok ? "" : r.error);
  return (r as Extract<typeof r, { ok: true }>).criteria;
}

test("parses bullets, numbering and marks in different styles", () => {
  const c = ok(`Rubric:
- Clear introduction that states the question (10 marks)
2. Uses at least three academic sources [15]
3) Critical analysis of both sides - 25 pts
• Conclusion links back to the question 20%
(e) Harvard referencing | 10`);
  assert.deepEqual(
    c.map((x) => [x.id, x.criterion, x.marks]),
    [
      ["C1", "Clear introduction that states the question", 10],
      ["C2", "Uses at least three academic sources", 15],
      ["C3", "Critical analysis of both sides", 25],
      ["C4", "Conclusion links back to the question", 20],
      ["C5", "Harvard referencing", 10],
    ],
  );
});

test("a number with a unit inside the sentence is part of the criterion, not its marks", () => {
  const c = ok("Discusses 2 points of view before concluding");
  assert.equal(c[0].criterion, "Discusses 2 points of view before concluding");
  assert.equal(c[0].marks, null);
});

test("keeps criteria without marks and skips headings, blanks and duplicates", () => {
  const c = ok(`Criteria:

Explains the method
explains the method
Reports the results with a table`);
  assert.equal(c.length, 2);
  assert.deepEqual(c.map((x) => x.marks), [null, null]);
});

test("criterion ids are sequential after skipped lines", () => {
  const c = ok("Section A:\n- First thing to do\n\n- Second thing to do");
  assert.deepEqual(c.map((x) => x.id), ["C1", "C2"]);
});

test("rejects empty input, too many criteria and over-long lines", () => {
  assert.equal(parseRubric("   ").ok, false);
  assert.equal(parseRubric("Heading only:").ok, false);
  const many = Array.from({ length: LIMITS.maxCriteria + 1 }, (_, i) => `Criterion number ${i + 1}`).join("\n");
  assert.equal(parseRubric(many).ok, false);
  assert.equal(parseRubric("x".repeat(LIMITS.maxCriterionChars + 1)).ok, false);
  assert.equal(parseRubric("a\n".repeat(LIMITS.maxRubricChars)).ok, false);
});

test("exactly the maximum number of criteria is allowed", () => {
  const max = Array.from({ length: LIMITS.maxCriteria }, (_, i) => `Criterion number ${i + 1}`).join("\n");
  assert.equal(ok(max).length, LIMITS.maxCriteria);
});

test("zero marks are treated as no marks", () => {
  assert.equal(ok("Optional reflection (0 marks)")[0].marks, null);
});

test("countWords", () => {
  assert.equal(countWords("  one two\nthree  "), 3);
  assert.equal(countWords(""), 0);
});

test("a count of points at the end of a criterion stays in the criterion", () => {
  const c = ok(`Discuss at least 3 points
Gives examples - 10 points
Covers both sides (5 points)
Clear structure 10 marks`);
  assert.deepEqual(
    c.map((x) => [x.criterion, x.marks]),
    [
      ["Discuss at least 3 points", null],
      ["Gives examples", 10],
      ["Covers both sides", 5],
      ["Clear structure", 10],
    ],
  );
});

test("the same criterion with different marks is an error, an exact repeat isn't", () => {
  const conflict = parseRubric(`Explains the method (10 marks)
Evaluates the evidence (20 marks)
Explains the method (30 marks)`);
  assert.equal(conflict.ok, false);
  if (!conflict.ok) assert.match(conflict.error, /twice with different marks/);
  const repeat = ok(`Explains the method (10 marks)
Explains the method (10 marks)`);
  assert.equal(repeat.length, 1);
});

test("titles, totals and table borders aren't criteria", () => {
  const plain = ok(`Rubric
Clear introduction (10 marks)
Uses three sources (20 marks)
Total (30 marks)`);
  assert.deepEqual(plain.map((x) => [x.criterion, x.marks]), [["Clear introduction", 10], ["Uses three sources", 20]]);

  const table = ok(`| Criterion | Marks |
|---|---:|
| Clear introduction | 10 |
| Uses three sources | 20 |
| Total | 30 |`);
  assert.deepEqual(table.map((x) => [x.criterion, x.marks]), [["Clear introduction", 10], ["Uses three sources", 20]]);

  for (const total of ["Total: 30", "Total marks: 30", "TOTAL 30 marks", "Total /30", "Grand total [30]", "Total"]) {
    assert.equal(ok(`Clear introduction (10 marks)\n${total}`).length, 1, total);
  }
  for (const real of ["Total cost is worked out correctly", "Total energy calculation (10 marks)", "Marking criteria are explained", "Criteria for success are listed (5 marks)"]) {
    assert.equal(ok(real).length, 1, real);
  }
});

const read = (raw: string) => ok(raw).map((x) => [x.criterion, x.marks]);

test("reads marks the way real rubrics write them", () => {
  const styles: [string, string, number][] = [
    ["Introduction /10", "Introduction", 10],
    ["Introduction: 10", "Introduction", 10],
    ["Introduction (out of 10)", "Introduction", 10],
    ["Introduction (max 10 marks)", "Introduction", 10],
    ["Introduction (25% of grade)", "Introduction", 25],
    ["Introduction 5-10 marks", "Introduction", 10],
    ["Conclusión (2 puntos)", "Conclusión", 2],
    ["Introduction (200 words, 10 marks)", "Introduction", 10],
    ["Method (5): says how it was done", "Method: says how it was done", 5],
    ["Analysis: 7,5 puntos", "Analysis", 7.5],
    ["Responded to feedback\tup to 6", "Responded to feedback", 6],
  ];
  for (const [line, text, marks] of styles) assert.deepEqual(read(line), [[text, marks]], line);
  assert.deepEqual(read("Method 20 points\nResults 30 points"), [["Method", 20], ["Results", 30]]);
});

test("a number that belongs to the sentence stays in it", () => {
  for (const line of [
    "Explains why sales fell by 20%",
    "Stays within the word limit, plus or minus 10%",
    "Compare 3 out of 4",
    "Minimum sources: 3",
    "Explains the ratio 2:1",
    "Covers the years 1990-2000",
  ]) assert.deepEqual(read(line), [[line, null]]);
  assert.deepEqual(read("Word count within 10% (5 marks)"), [["Word count within 10%", 5]]);
});

test("marks on the line under a criterion belong to it", () => {
  assert.deepEqual(read("Writing Exercise Rubric\nArgument\n25 pts\nEvidence\n35 pts\nTotal Points: 60 out of 60"), [["Argument", 25], ["Evidence", 35]]);
  assert.deepEqual(read("Argument\nWeight 15.00%\nEvidence\nWeight 5.00%"), [["Argument", 15], ["Evidence", 5]]);
});

test("a table gives one criterion per row, with what the best level looks like", () => {
  const points = "Category\tExcellent\tPoor\tPoints\nFeatures\tDefines three levels\tUnclear\t5\nTimeline\tHas dates\tNo dates\t3\nTotal\t\t\t8";
  assert.deepEqual(read(points), [["Features: Defines three levels", 5], ["Timeline: Has dates", 3]]);
  const levels = "Features\t5 pts: Clear\t3 pts: Unclear\nTimeline\t4 pts: Has dates\t0 pts: None";
  assert.deepEqual(read(levels), [["Features", 5], ["Timeline", 4]]);
  const header = "\t0 to 16 points\t17 to 25 points\nContent\tMany problems\tNo problems";
  assert.deepEqual(read(header), [["Content: No problems", 25]]);
});

test("a table can have a column of row numbers, or a column of marks with a unit", () => {
  assert.deepEqual(read("Section\t\tMax mark\n1\tAnalysis\t9\n2\tStyle\t5"), [["Analysis", 9], ["Style", 5]]);
  const own = "Criteria\tMarks\tHigh 90-100%\tLow 0-50%\nAnalysis\t(3 points)\tDeep\tThin\nStyle\t(2 points)\tClear\tMuddled";
  assert.deepEqual(read(own), [["Analysis: Deep", 3], ["Style: Clear", 2]]);
});

test("the corrected list reads back exactly as it was shown", () => {
  for (const raw of [
    "Code (40 points)\n- Complete\n- Readable\nReport (20 points)\n- Clear",
    "Category\tExcellent\tPoor\tPoints\nFeatures\tDefines 3 levels.\tUnclear\t5\nTimeline\tHas dates\tNo dates\t3",
    "Explains why sales fell by 20%\nMinimum sources: 3\nMethod: 10\nResults /7.5",
  ]) assert.deepEqual(ok(rubricText(ok(raw))), ok(raw));
});

test("bullets under a criterion with marks explain it, and subtotals aren't counted twice", () => {
  assert.deepEqual(read("Code (40 points)\n- Complete\n- Readable\nReport (20 points)\n- Clear"), [["Code: Complete; Readable", 40], ["Report: Clear", 20]]);
  // one marked title over a plain list isn't enough to fold the list away
  assert.equal(ok("Essay (100 marks)\n- Clear introduction\n- Three sources").length, 3);
  const parts = [["Progress: Changes", 2], ["Progress: Results", 3], ["Final: Report", 5], ["Final: Code", 5]];
  assert.deepEqual(read("1. Progress (5 pts)\na) Changes (2 pts)\nb) Results (3 pts)\n2. Final (10 pts)\na) Report (5 pts)\nb) Code (5 pts)"), parts);
  assert.deepEqual(read("Progress (5 pts)\n  Changes (2 pts)\n  Results (3 pts)\nFinal (10 pts)\n  Report (5 pts)\n  Code (5 pts)"), parts);
  // the same sums in a flat list are chance
  assert.equal(ok("Analysis: 20 points\nMethod: 10 points\nStyle: 10 points\nSources: 20 points\nSpelling: 10 points\nLayout: 10 points").length, 6);
});

test("grade bands aren't criteria", () => {
  assert.equal(parseRubric("90 - 100% Distinction\n80 - 89% Merit").ok, false);
});

test("odd input doesn't slow the parser down", () => {
  const start = performance.now();
  for (const s of [" ".repeat(9000) + "x", "a\t".repeat(4900), "(1 ".repeat(3300), "5 - ".repeat(2400), ": ".repeat(4900) + "z", "1".repeat(9999)]) parseRubric(s);
  assert.ok(performance.now() - start < 1000);
});

test("the AI gets the real word count", () => {
  assert.equal(briefWithCount("Write an essay.", "one two three"), "Write an essay.\n\nLength of the draft, counted by the app: 3 words.");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRubric, countWords, LIMITS } from "./rubric.ts";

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

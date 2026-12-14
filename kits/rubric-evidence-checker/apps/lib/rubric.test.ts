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

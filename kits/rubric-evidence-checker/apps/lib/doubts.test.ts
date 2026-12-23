import assert from "node:assert/strict";
import { test } from "node:test";

import { findDoubt } from "./doubts.ts";
import { parseRubric } from "./rubric.ts";
import { SAMPLE_RUBRIC } from "./sample.ts";

function doubt(rubric: string) {
  const parsed = parseRubric(rubric);
  assert.ok(parsed.ok, "the rubric should be readable");
  return findDoubt(rubric, parsed.criteria);
}

const row = (criterion: string, marks: number | null = null) => ({ id: "C1", criterion, marks });

test("a clean list gets no warning", () => {
  assert.equal(doubt(SAMPLE_RUBRIC), null);
  assert.equal(findDoubt("Thesis (10)\nEvidence (20)\nTotal 30", [row("Thesis", 10), row("Evidence", 20)]), null);
});

test("marks that don't match the stated total get a warning with both numbers", () => {
  assert.match(findDoubt("Thesis (10)\nTotal: 30 marks", [row("Thesis", 10), row("Evidence", 5)]) ?? "", /30 in total.*add up to 15/);
});

test("rows that aren't points get a warning", () => {
  assert.match(findDoubt("", [row("Rubric for History Essays"), row("Thesis")]) ?? "", /title/);
  assert.match(findDoubt("", [row("Thesis"), row("Needs improvement"), row("Evidence")]) ?? "", /levels/);
  assert.match(findDoubt("", [row("Thesis"), row("and supported by sources")]) ?? "", /pieces/);
  assert.match(findDoubt("", [row("Content", 20), row("Thesis", 8), row("Evidence", 12)]) ?? "", /heading/);
  assert.match(findDoubt("", [row("Thesis", 10), row("Evidence")]) ?? "", /some don't/);
});

test("a list with one row or very many gets a warning", () => {
  assert.match(findDoubt("", [row("Thesis")]) ?? "", /one row/);
  assert.match(findDoubt("", Array.from({ length: 16 }, (_, i) => row(`Point ${i}`))) ?? "", /16 rows/);
});

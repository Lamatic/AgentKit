// Runtime check: wrong answers and "variable name instead of value" output fail; right answers pass.
// Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { check } from "./harness.mjs";

const WORD_COUNT = [
  { path: "word_count", match: "numeric", value: 11 },
  { path: "char_count", match: "numeric", value: 50 },
];

test("broken word-count output: FAIL with literal-path evidence", () => {
  const r = check({ actual: { word_count: "workflow.codeNode_1.output.word_count", char_count: 50 }, expect: WORD_COUNT });
  assert.equal(r.status, "fail");
  assert.equal(r.verdicts[0].rule, "FD-RUN-1");
  assert.equal(r.verdicts[0].reason, "Returned workflow.codeNode_1.output.word_count instead of its value.");
  assert.equal(r.verdicts[1].pass, true);
  assert.deepEqual(r.leaks.map((l) => l.path), ["word_count"]);
});

test("fixed word-count output: PASS (11 words, 50 chars)", () => {
  const r = check({ actual: { word_count: 11, char_count: 50 }, expect: WORD_COUNT });
  assert.equal(r.status, "pass");
  assert.deepEqual(r.summary, { checks: 2, passed: 2, leaks: 0 });
});

test("leaks are found even with no expectations, inside JSON strings, in brace form", () => {
  const r = check({ actual: { result: JSON.stringify({ summary: "{{LLMNode_1.output.generatedResponse}}" }) }, expect: [] });
  assert.equal(r.status, "fail");
  assert.deepEqual(r.leaks.map((l) => l.path), ["result.summary"]);
});

test("match types", () => {
  const actual = { n: "10.4", s: "The export is slow", list: [{ id: 7 }] };
  const v = check({
    actual,
    expect: [
      { path: "n", match: "numeric", value: 10, tolerance: 0.5 },
      { path: "s", match: "contains", value: "EXPORT" },
      { path: "s", match: "regex", value: "slow$" },
      { path: "list[0].id", match: "exact", value: 7 },
      { path: "s", match: "exists" },
      { path: "missing", match: "exists" },
      { path: "s", match: "numeric", value: 3 },
    ],
  }).verdicts.map((x) => x.pass);
  assert.deepEqual(v, [true, true, true, true, true, false, false]);
});

test("accepts a JSON string and rejects garbage", () => {
  assert.equal(check(JSON.stringify({ actual: { a: 1 }, expect: [{ path: "a", value: 1 }] })).status, "pass");
  assert.equal(check("not json").status, "unreadable");
});

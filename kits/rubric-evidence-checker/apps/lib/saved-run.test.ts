import test from "node:test";
import assert from "node:assert/strict";
import { judgePull, onOriginal, removeLine } from "./pull.ts";
import { parseRubric } from "./rubric.ts";
import { SAMPLE_BRIEF, SAMPLE_DRAFT, SAMPLE_RUBRIC } from "./sample.ts";
import { savedAnswer } from "./saved-run.ts";
import { checkResults } from "./verify.ts";

const parsed = parseRubric(SAMPLE_RUBRIC);
if (!parsed.ok) throw new Error(parsed.error);
const { criteria } = parsed;
const payload = { criteria: JSON.stringify(criteria), brief: SAMPLE_BRIEF, draft: SAMPLE_DRAFT };

test("the saved example answer passes the same quote check as a live one", () => {
  const report = checkResults(criteria, savedAnswer(payload)!.results, SAMPLE_DRAFT);
  assert.deepEqual(report.results.map((r) => r.status), ["met", "met", "met", "missing", "partial", "met"]);
  assert.equal(report.coverage.percent, 70);
});

test("every line the example lets you pull has a saved answer", () => {
  const before = checkResults(criteria, savedAnswer(payload)!.results, SAMPLE_DRAFT).results;
  const verdicts = before.filter((r) => r.match.found).map((r) => {
    const pulled = removeLine(SAMPLE_DRAFT, r.quote)!;
    const raw = savedAnswer({ ...payload, draft: pulled.draft });
    assert.ok(raw, `no saved answer for pulling ${r.id}`);
    const report = checkResults(criteria, raw.results, pulled.draft);
    // a typo in a saved quote would show up here
    assert.equal(report.coverage.counts.unverified + report.coverage.counts.not_assessed, 0);
    return `${r.id} ${judgePull(r.status, onOriginal(report.results, SAMPLE_DRAFT).find((a) => a.id === r.id))}`;
  });
  assert.deepEqual(verdicts, ["C1 weaker", "C2 rests", "C3 weaker", "C5 rests", "C6 holds"]);
});

test("a saved answer is never used for anyone's own text", () => {
  assert.equal(savedAnswer({ ...payload, draft: `${SAMPLE_DRAFT} ` }), null);
  assert.equal(savedAnswer({ ...payload, draft: "My own draft." }), null);
  assert.equal(savedAnswer({ ...payload, brief: "Another brief" }), null);
  assert.equal(savedAnswer({ ...payload, criteria: JSON.stringify(criteria.slice(1)) }), null);
});

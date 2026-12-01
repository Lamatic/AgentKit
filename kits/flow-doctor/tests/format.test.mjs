// The app's report wording (apps/lib/format.ts): plurals, the counts line and the download name.
// Run: node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { plural, countsLine, reportFileName } from "../apps/lib/format.ts";

const audit = (status, errors = 0, warnings = 0, rulesRun = 9) => ({
  status,
  flow: null,
  summary: { errors, warnings, rulesRun, rulesSkipped: [] },
  findings: [],
  problems: [],
});

test("counts use the singular for one", () => {
  assert.equal(plural(1, "error"), "1 error");
  assert.equal(plural(0, "error"), "0 errors");
  assert.equal(plural(2, "file"), "2 files");
  assert.equal(countsLine(audit("fail", 1, 1, 1)), "1 error · 1 warning · 1 rule run");
  assert.equal(countsLine(audit("fail", 2, 0, 9)), "2 errors · 0 warnings · 9 rules run");
});

test("an unreadable flow reports no rule counts", () => {
  assert.equal(countsLine(audit("unreadable")), null);
});

test("the download name has no stray hyphens", () => {
  assert.equal(reportFileName("Word Count (broken)"), "flow-doctor-word-count-broken.md");
  assert.equal(reportFileName("(Draft) Summariser!"), "flow-doctor-draft-summariser.md");
  assert.equal(reportFileName(""), "flow-doctor-report.md");
  assert.equal(reportFileName("!!!"), "flow-doctor-report.md");
});

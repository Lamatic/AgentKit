// The app's report wording (apps/lib/format.ts): plurals, counts, the download name and test lines.
// Run: node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { plural, countsLine, reportFileName, testLines, lineParts, flowRunError, summaryLine, shortId, TESTS_SKIPPED, runBlocker, WIRING_NOT_CHECKED, countLabel } from "../apps/lib/format.ts";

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

const LIT = "workflow.codeNode_1.output.word_count";
const run1 = { path: "word_count", match: "numeric", expected: 2, actual: LIT, pass: false, rule: "FD-RUN-1", reason: "Returned the variable name instead of its value." };
const leak = (p, v) => ({ rule: "FD-RUN-1", path: p, value: v, fix: "" });
const text = (l) => { const x = lineParts(l); return x.text + (x.code ?? "") + (x.after ?? ""); };

test("a test lists each path once: a verdict wins over a leak on the same path", () => {
  const t = { verdicts: [run1], leaks: [leak("word_count", LIT), leak("char_count", "workflow.codeNode_1.output.char_count")] };
  const lines = testLines(t);
  assert.deepEqual(lines.map((l) => l.path), ["word_count", "char_count"]);
});

test("FD-RUN-1 reads the same for a verdict and a leak, and names what came back", () => {
  const [v, l] = testLines({ verdicts: [run1], leaks: [leak("char_count", "workflow.x")] });
  assert.equal(text(v), `FD-RUN-1: returned ${LIT} instead of its value`);
  assert.equal(text(l), "FD-RUN-1: returned workflow.x instead of its value");
  assert.equal(lineParts(v).code, LIT);
  assert.equal(v.expected, "2");
  assert.equal(l.expected, undefined);
});

test("a passing check shows the value it matched; other failures keep their reason", () => {
  const pass = { path: "result.status", match: "exact", expected: "pass", actual: "pass", pass: true, reason: "" };
  const obj = { ...pass, path: "result", actual: { a: 1 } };
  const run2 = { path: "n", match: "numeric", expected: 2, actual: 5, pass: false, rule: "FD-RUN-2", reason: "Expected 2, got 5." };
  const [p, o, f] = testLines({ verdicts: [pass, obj, run2], leaks: [] });
  assert.equal(p.pass, true);
  assert.equal(text(p), "pass");
  assert.equal(text(o), '{"a":1}');
  assert.equal(text(f), "FD-RUN-2: Expected 2, got 5.");
  assert.equal(f.expected, "2");
  assert.equal(p.expected, "pass");
});

test("a missing deployed flow says which ID to check; other errors pass through", () => {
  const id = "180e22fa-a150-4572-8c93-768376475d19";
  assert.equal(flowRunError("Your flow returned no result: Workflow not found", id), `No deployed flow with ID ${id} — check the Flow ID.`);
  assert.equal(flowRunError("Your flow timed out after 60s", id), "Your flow timed out after 60s");
});

test("an audit PASS with failing tests says the audit passed (the Tests line gives the count)", () => {
  const passAudit = audit("pass", 0, 0, 9);
  const t = (status) => ({ status });
  assert.equal(summaryLine({ audit: passAudit, tests: [t("pass"), t("fail")] }), "Audit: PASS");
  assert.equal(summaryLine({ audit: passAudit, tests: [t("pass")] }), "No problems found · 9 rules run");
  assert.equal(summaryLine({ audit: audit("fail", 2, 1, 9), tests: [t("fail")] }), "2 errors · 1 warning · 9 rules run");
  assert.equal(summaryLine({ audit: audit("pass", 0, 1, 9), tests: [] }), "0 errors · 1 warning · 9 rules run");
  assert.equal(summaryLine({ audit: audit("unreadable"), tests: [] }), null);
});

test("flow IDs are shortened for the header", () => {
  assert.equal(shortId("180e22fa-a150-4572-8c93-768376475d18"), "180e22fa…");
  assert.equal(shortId("abc"), "abc");
});

test("skipped tests are explained the same way on the card and in the report", () => {
  assert.equal(TESTS_SKIPPED, "Tests not run: add the deployed flow ID to run them.");
});

test("Run is never disabled without saying why", () => {
  const id = "180e22fa-a150-4572-8c93-768376475d18";
  assert.equal(runBlocker({ hasFlow: false, flowId: "", testsText: "" }), "Upload a flow, or add a flow ID and test cases.");
  assert.equal(runBlocker({ hasFlow: false, flowId: "  ", testsText: "[{}]" }), "Add the deployed flow ID to run the tests.");
  assert.equal(runBlocker({ hasFlow: false, flowId: id, testsText: "  " }), "Add test cases to run against this flow.");
  assert.equal(runBlocker({ hasFlow: false, flowId: id, testsText: "[{}]" }), null);
  assert.equal(runBlocker({ hasFlow: true, flowId: "", testsText: "" }), null);
});

test("a tests-only run makes no claim about the wiring", () => {
  assert.equal(WIRING_NOT_CHECKED, "Wiring not checked — upload the flow to check it.");
  const t = (status) => ({ status });
  assert.equal(summaryLine({ audit: null, tests: [t("pass"), t("fail")] }), WIRING_NOT_CHECKED);
  assert.equal(summaryLine({ audit: null, tests: [t("pass")] }), WIRING_NOT_CHECKED);
});

test("stat labels use the singular for one", () => {
  assert.equal(countLabel(1, "Error", "Errors"), "Error");
  assert.equal(countLabel(0, "Error", "Errors"), "Errors");
  assert.equal(countLabel(2, "Warning", "Warnings"), "Warnings");
  assert.equal(countLabel(1, "Rule run", "Rules run"), "Rule run");
  assert.equal(countLabel(9, "Rule run", "Rules run"), "Rules run");
});

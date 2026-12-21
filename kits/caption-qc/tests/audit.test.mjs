import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import flow from "../flows/caption-qc.ts";

const root = new URL("../", import.meta.url);
const source = readFileSync(new URL("scripts/audit.ts", root), "utf8");
const audit = new Function("input", "let output;\n" + source.replace("{{triggerNode_1.output.srt}}", "input") + "\nreturn output;");
const cue = (id, start, end, text) => [id, start + " --> " + end, text].join("\n");
const first = cue(1, "00:00:00,000", "00:00:02,000", "Open the menu.");
const line = "Choose the blue folder from the list.";

test("demo reports measured problems and clears after retiming", () => {
  const second = cue(2, "00:00:01,750", "00:00:02,750", line);
  const report = audit([first, second].join("\n\n").replaceAll("\n", "\r\n"));
  assert.equal(report.findings.length, 2);
  assert.equal(report.findings[0].characters, 37);
  assert.equal(report.findings[0].budget, 20);
  assert.equal(report.findings[1].overlapMs, 250);
  assert.equal(audit(first + "\n\n" + cue(2, "00:00:02,000", "00:00:04,000", line)).status, "clear");
});

test("malformed blocks remain visible alongside valid cues", () => {
  const report = audit(first + "\n\n2\n00:00:09,000 --> 00:00:08,000\noops\n\n3\n00:00:03,000 --> 00:00:04,000");
  assert.deepEqual(report.findings.map(f => f.issue), ["invalid_cue", "empty_text"]);
  for (const value of [null, " ", "x".repeat(40001)]) assert.equal(audit(value).status, "invalid_input");
});

test("reading threshold counts visible Unicode code points", () => {
  const result = audit(cue(1, "00:00:00,000", "00:00:01,000", "<i>" + "😀".repeat(20) + "</i>"));
  assert.equal(result.status, "clear");
});

test("unsorted, nested intervals cite their original blocks", () => {
  const inner = cue(1, "00:00:01,000", "00:00:01,500", "A");
  const report = audit([inner, first].join("\n\n"));
  assert.deepEqual(report.findings, [{ block: 1, cue: "1", issue: "overlap", withBlock: 2, overlapMs: 500 }]);
});

test("flow resources and edge endpoints resolve", () => {
  for (const group of Object.values(flow.references)) {
    for (const path of Object.values(group)) assert.ok(existsSync(new URL(path.slice(1), root)), path);
  }
  const ids = new Set(flow.nodes.map(node => node.id));
  for (const edge of flow.edges) assert.ok(ids.has(edge.source) && ids.has(edge.target));
});

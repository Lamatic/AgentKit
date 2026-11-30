// Static audit: every seeded defect is caught, the fixed twin is clean, and input forms all work.
// Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { runScript, kitEnvelope, kitFlows, SCRIPTS, KIT_DIR } from "./harness.mjs";

const FIX = path.join(KIT_DIR, "tests", "fixtures");
const audit = (flow) => runScript(SCRIPTS.audit, { flow });
const rules = (r) => r.findings.map((f) => f.rule).sort();

test("broken fixture: all 8 seeded defects reported, nothing else", () => {
  const r = audit(kitEnvelope(path.join(FIX, "word-count-broken"), "word-count.ts"));
  assert.equal(r.status, "fail");
  assert.deepEqual(rules(r), [
    "FD-BR-1", "FD-CRED-1", "FD-EDGE-2", "FD-FILE-1", "FD-MODEL-1", "FD-REF-1", "FD-REF-1", "FD-REF-2",
  ]);
});

test("broken fixture: findings carry evidence and the fix", () => {
  const r = audit(kitEnvelope(path.join(FIX, "word-count-broken"), "word-count.ts"));
  const ref = r.findings.find((f) => f.rule === "FD-REF-1" && f.where.includes("outputMapping"));
  assert.match(ref.found, /workflow\.codeNode_1\.output\.word_count/);
  assert.match(ref.fix, /\{\{codeNode_1\.output\.word_count\}\}/);
  assert.match(r.findings.find((f) => f.rule === "FD-REF-2").found, /codeNode_9/);
  assert.equal(r.findings.find((f) => f.rule === "FD-FILE-1").found, "@prompts/word-count_summary_system.md");
  assert.match(r.findings.find((f) => f.rule === "FD-EDGE-2").where, /codeNode_7/);
});

test("fixed fixture: zero findings (code syntax inside scripts is legal)", () => {
  const r = audit(kitEnvelope(path.join(FIX, "word-count-fixed"), "word-count.ts"));
  assert.deepEqual(r.findings, []);
  assert.equal(r.status, "pass");
  assert.deepEqual(r.summary.rulesSkipped, []);
});

test("accepts raw flow text, base64, and a JSON envelope string", () => {
  const env = kitEnvelope(path.join(FIX, "word-count-broken"), "word-count.ts");
  const raw = audit(env.flow);
  assert.ok(raw.findings.some((f) => f.rule === "FD-REF-1"));
  assert.ok(raw.summary.rulesSkipped.some((s) => s.startsWith("FD-FILE-1")), "file check is skipped without a file list");
  assert.deepEqual(audit(Buffer.from(env.flow, "utf8").toString("base64")).findings, raw.findings);
  assert.deepEqual(rules(audit(JSON.stringify(env))), rules(audit(env)));
});

test("unreadable input says so instead of passing", () => {
  assert.equal(audit("").status, "unreadable");
  assert.equal(audit("hello world").status, "unreadable");
  assert.equal(audit("export const nodes = [ { broken ").status, "unreadable");
});

test("self-check: Flow Doctor's own flows lint clean", () => {
  const flows = kitFlows(KIT_DIR);
  for (const f of flows) {
    const r = audit(kitEnvelope(KIT_DIR, f));
    assert.deepEqual(r.findings, [], `${f} has findings`);
  }
});

test("scripts contain no template references except their one input", () => {
  for (const file of Object.values(SCRIPTS)) {
    const refs = fs.readFileSync(file, "utf8").match(/\{\{[^]*?\}\}/g) || [];
    assert.equal(refs.length, 1, `${path.basename(file)}: ${refs.join(" | ")}`);
  }
});

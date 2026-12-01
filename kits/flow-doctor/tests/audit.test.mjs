// Static audit: every seeded defect is caught, the fixed twin is clean, and input forms all work.
// Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { audit, kitEnvelope, kitFlows, SCRIPT_FILES, KIT_DIR } from "./harness.mjs";

const FIX = path.join(KIT_DIR, "tests", "fixtures");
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
  const dangling = r.findings.find((f) => f.rule === "FD-REF-2");
  assert.match(dangling.found, /codeNode_9/);
  assert.match(dangling.fix, /Pick the step/, "two codeNodes exist, so no single suggestion");
  assert.match(dangling.fix, /empty string at run time/, "says what actually happens (verified in Studio)");
  assert.equal(r.findings.find((f) => f.rule === "FD-FILE-1").found, "@prompts/word-count_summary_system.md");
  assert.match(r.findings.find((f) => f.rule === "FD-EDGE-2").where, /codeNode_7/);
});

test("fixed fixture: zero findings (code syntax inside scripts is legal)", () => {
  const r = audit(kitEnvelope(path.join(FIX, "word-count-fixed"), "word-count.ts"));
  assert.deepEqual(r.findings, []);
  assert.equal(r.status, "pass");
  assert.deepEqual(r.summary.rulesSkipped, []);
});

test("dangling reference names the only step of the same type", () => {
  const env = kitEnvelope(path.join(FIX, "word-count-fixed"), "word-count.ts");
  env.resources["@prompts/word-count_summary_user.md"] = "Summary so far: {{LLMNode_99.output.generatedResponse}}";
  const f = audit(env).findings.find((x) => x.rule === "FD-REF-2");
  assert.match(f.fix, /Did you mean "LLMNode_1"\?/);
});

test("display-name reference is an error naming the id; a real id that looks like a word is fine", () => {
  const env = kitEnvelope(path.join(FIX, "word-count-fixed"), "word-count.ts");
  env.resources["@prompts/word-count_summary_user.md"] = "Words: {{Count.output.word_count}}";
  const f = audit(env).findings.find((x) => x.rule === "FD-REF-2");
  assert.equal(f.severity, "error");
  assert.match(f.fix, /display name, not its id.*Use "codeNode_1"/);
  env.flow = env.flow.replaceAll("codeNode_1", "Count");
  env.resources["@prompts/word-count_summary_user.md"] = "Words: {{Count.output.word_count}}";
  env.resources["@scripts/word-count_code.ts"] = "output = 1;";
  assert.deepEqual(audit(env).findings, [], "a node whose id is literally the name resolves");
});

test("in code, references inside comments are ignored; in strings they are still checked", () => {
  const env = kitEnvelope(path.join(FIX, "word-count-fixed"), "word-count.ts");
  env.resources["@scripts/word-count_code.ts"] =
    "// never leave {{ node.output }} in comments\n/* {{ old_9.output }} */\nconst u = \"https://x.io\"; // {{ gone_1.output }}\noutput = 1;";
  assert.deepEqual(audit(env).findings, []);
  env.resources["@scripts/word-count_code.ts"] = "const s = \"// {{ codeNode_9.output.x }}\";\noutput = s;";
  assert.equal(audit(env).findings.filter((f) => f.rule === "FD-REF-2").length, 1);
});

test("a $workflow. reference is reported once, as suspicious syntax", () => {
  const env = kitEnvelope(path.join(FIX, "word-count-fixed"), "word-count.ts");
  env.resources["@prompts/word-count_summary_user.md"] = "Quote: $workflow.QuoteSend.output.generatedResponse";
  assert.deepEqual(audit(env).findings.map((f) => f.rule), ["FD-REF-3"]);
});

test("code syntax repeated in one field is one finding with a count", () => {
  const env = kitEnvelope(path.join(FIX, "word-count-fixed"), "word-count.ts");
  env.resources["@prompts/word-count_summary_user.md"] = "A: workflow.codeNode_1.output.x B: workflow.codeNode_1.output.x";
  const refs = audit(env).findings.filter((x) => x.rule === "FD-REF-1");
  assert.equal(refs.length, 1);
  assert.match(refs[0].found, /\(2 times\)/);
});

test("@paths inside comments are not treated as file references", () => {
  const env = kitEnvelope(path.join(FIX, "word-count-fixed"), "word-count.ts");
  env.flow = "/* prompts live in @prompts/... and @memory/... */\n" + env.flow;
  assert.deepEqual(audit(env).findings, []);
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
  assert.equal(audit("hello world").summary.rulesRun, 0, "no rules ran on an unreadable flow");
});

test("self-check: Flow Doctor's own flows lint clean", () => {
  const flows = kitFlows(KIT_DIR);
  for (const f of flows) {
    const r = audit(kitEnvelope(KIT_DIR, f));
    assert.deepEqual(r.findings, [], `${f} has findings`);
  }
});

test("code-step scripts fit Lamatic's code-size cap and mention only small fields", () => {
  // Lamatic rejects a code step over ~10 KB of code ("Code payload too large"; measured 2026-11-30:
  // 10,000 chars ran, 12,500 did not). Deployed steps only see steps mentioned in {{ }}, so later steps
  // mention a small field of each earlier step; a whole-output mention would paste the full report in.
  for (const file of SCRIPT_FILES) {
    const src = fs.readFileSync(file, "utf8");
    assert.ok(src.length <= 9500, `${path.basename(file)} is ${src.length} chars (cap 9,500)`);
    for (const m of src.match(/\{\{[^}]*\}\}/g) || []) {
      assert.match(m, /^\{\{\s*\w+\.output\.(problems|count)\s*\}\}$/, `${path.basename(file)}: ${m}`);
    }
  }
});

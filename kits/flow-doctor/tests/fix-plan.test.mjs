// Display helpers for the failure cards: plain where, what to type, and the cause of a failed answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { wherePlain, whereText, typeThis, toBraces, lineFix, RUN1_FIX, whatLabel } from "../apps/lib/fix-plan.ts";

const ref1 = { rule: "FD-REF-1", title: "", severity: "error", where: "API Response (responseNode_triggerNode_1) → outputMapping",
  found: '{ "word_count": "workflow.codeNode_1.output.word_count", "char_count": "{{codeNode…', fix: "Use {{codeNode_1.output.word_count}} — outside code nodes this text is passed through literally." };

test("where reads as step then field, in Studio terms", () => {
  assert.equal(whereText(wherePlain(ref1)), "API Response step → Output mapping");
  assert.equal(wherePlain(ref1).id, "responseNode_triggerNode_1");
  assert.equal(whereText(wherePlain({ ...ref1, rule: "FD-CRED-1", where: "Summarize (LLMNode_1).credentials" })), "Summarize step → Credentials");
  assert.equal(whereText(wherePlain({ ...ref1, rule: "FD-BR-1", where: "Route (branchNode_1)" })), "Route step → Branches");
  assert.equal(whereText(wherePlain({ ...ref1, where: "@model-configs/word-count_summary.ts.generativeModelName[0].model_name" })), "Model config word-count_summary.ts → Model");
  assert.equal(whereText(wherePlain({ ...ref1, where: "@prompts/word-count_summary_user.md" })), "Prompt file word-count_summary_user.md");
});

test("a replacement fix gives the exact text to type and the text it replaces", () => {
  assert.deepEqual(typeThis(ref1), { to: "{{codeNode_1.output.word_count}}", from: "workflow.codeNode_1.output.word_count" });
  const ref2 = { ...ref1, rule: "FD-REF-2", found: "Markdown: {{scraperNode_3.output.markdown}}", fix: 'No step with id "scraperNode_3" in this flow … Did you mean "scraperNode_7"?' };
  assert.deepEqual(typeThis(ref2), { to: "{{scraperNode_7.output.markdown}}", from: "{{scraperNode_3.output.markdown}}" });
  assert.equal(typeThis({ ...ref1, fix: "Select a real credential in Studio before deploying." }), null);
  assert.equal(toBraces("workflow.codeNode_1.output.char_count"), "{{codeNode_1.output.char_count}}");
});

test("a failed answer points at the wiring problem that causes it, or at the response mapping", () => {
  const wc = { pass: false, path: "word_count", returned: "workflow.codeNode_1.output.word_count", rule: "FD-RUN-1" };
  const linked = lineFix(wc, [ref1]);
  assert.equal(linked.cause, ref1);
  assert.equal(linked.fix, ref1.fix);
  assert.equal(whereText(linked.where), "API Response step → Output mapping → word_count");
  const cc = lineFix({ ...wc, path: "char_count", returned: "workflow.codeNode_1.output.char_count" }, [ref1]);
  assert.equal(cc.cause, undefined);
  assert.equal(cc.fix, RUN1_FIX);
  assert.equal(cc.type.to, "{{codeNode_1.output.char_count}}");
  assert.equal(lineFix({ pass: true, path: "x" }, [ref1]), null);
});

test("a warning card asks to check; errors and failed answers say what failed", () => {
  const answer = { test: "t", line: { pass: false, path: "word_count" } };
  assert.equal(whatLabel({ warn: false, answers: [] }), "What failed");
  assert.equal(whatLabel({ warn: true, answers: [] }), "What to check");
  assert.equal(whatLabel({ warn: true, answers: [answer] }), "What failed");
  assert.equal(whatLabel({ warn: false, answers: [answer] }), "What failed");
});

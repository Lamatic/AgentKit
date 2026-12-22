import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { buildCodeNode, TARGET } from "../scripts/build-code-node.mjs";
import { checkResults } from "./verify.ts";
import { parseRubric } from "./rubric.ts";
import { SAMPLE_DRAFT, SAMPLE_RUBRIC } from "./sample.ts";

const saved = readFileSync(TARGET, "utf8");

/** Runs the saved script the way Studio does: variables filled in as JSON, result left in `output`. */
function runInFlow(trigger: unknown, model: unknown, globals: object = { Intl }) {
  const code = saved
    .replace("{{triggerNode_1.output}}", () => JSON.stringify(trigger))
    .replace("{{InstructorLLMNode_178.output}}", () => JSON.stringify(model));
  const context = vm.createContext({ output: undefined, ...globals });
  vm.runInContext(code, context);
  return JSON.parse(JSON.stringify(context.output));
}

test("the flow's Code step is up to date with lib/verify.ts", async () => {
  assert.equal(saved, await buildCodeNode(), "Run `npm run build:code-node` and paste the new script into Studio.");
});

test("the flow's Code step gives the same report as the app", () => {
  const parsed = parseRubric(SAMPLE_RUBRIC);
  assert.ok(parsed.ok);
  const real = "the schema work went well because we agreed on the tables";
  const answers: unknown[] = [
    [{ criterion_id: "C3", status: "met", evidence_quote: real }],
    [{ criterion_id: "C4", status: "met", evidence_quote: "As Tuckman's model suggests, we stormed" }],
    [{ criterion_id: "C4", status: "missing", evidence_quote: "", closest_quote: real }],
    [{ criterion_id: "C1", status: "met", evidence_quote: real }, { criterion_id: "C1", status: "missing" }],
    [{ criterion_id: "C1", status: "met", evidence_quote: real }, { criterion_id: "C3", status: "partial", evidence_quote: real }],
    [null, "junk", { criterion_id: "C99" }],
    null,
  ];
  for (const results of answers) {
    const app = JSON.parse(JSON.stringify(checkResults(parsed.criteria, results, SAMPLE_DRAFT)));
    const trigger: Record<string, string> = { criteria: JSON.stringify(parsed.criteria), draft: SAMPLE_DRAFT };
    assert.deepEqual(runInFlow(trigger, { results }), app);
    assert.deepEqual(runInFlow(trigger, { results: JSON.stringify(results) }), app);
  }
});

test("the flow's Code step survives missing inputs", () => {
  assert.deepEqual(runInFlow({}, {}).results, []);
  assert.deepEqual(runInFlow({ criteria: "not json", draft: null }, null).results, []);
  // if the check itself breaks, it says so instead of failing the whole flow
  const broken = runInFlow({ criteria: '[{"id":"C1","criterion":"c","marks":1}]', draft: "one two three four five" },
    { results: [{ criterion_id: "C1", status: "met", evidence_quote: "one two three four" }] }, { Intl: undefined });
  assert.match(broken.issues[0], /quote check failed/);
});

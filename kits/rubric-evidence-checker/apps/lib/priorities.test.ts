import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPriorities } from "./priorities.ts";
import type { CheckedResult, FinalStatus } from "./verify.ts";

const noMatch = { found: false, paragraph: null, start: -1, end: -1 } as unknown as CheckedResult["match"];

function r(id: string, criterion: string, status: FinalStatus, marks: number | null, nextStep = ""): CheckedResult {
  return { id, criterion, marks, modelStatus: null, status, quote: "", match: noMatch, reasoning: "", nextStep, note: null };
}

const results = [
  r("C1", "Describes the situation", "met", 10, "None needed"),
  r("C4", "Links to the course reading", "missing", 20, "Name one idea from the reading and apply it."),
  r("C5", "Specific action plan", "partial", 20, "List two concrete steps."),
  r("C6", "Clear structure", "unverified", 10, "Add a short conclusion."),
  r("C7", "Uses sources", "not_assessed", 30),
];

const UNVERIFIED = "Clear structure: check this one yourself. The AI's evidence for it didn't hold up.";

test("bare IDs become the criterion and its next step, in the model's order", () => {
  assert.deepEqual(buildPriorities(results, ["C5", "C4"]), [
    "Specific action plan: List two concrete steps.",
    "Links to the course reading: Name one idea from the reading and apply it.",
    UNVERIFIED,
  ]);
});

test("free text and covered criteria never make the list", () => {
  // "Add a reference" can't be tied to a criterion, and C1 is already met
  const out = buildPriorities(results, ["C1", "Add a reference to Gibbs' cycle.", "C5: be specific"]);
  assert.deepEqual(out, ["Specific action plan: be specific", "Links to the course reading: Name one idea from the reading and apply it.", UNVERIFIED]);
  assert.ok(!out.some((o) => o.includes("Gibbs") || o.startsWith("Describes")));
});

test("advice from a rejected verdict is never reused", () => {
  // the model's wording next to an unverified criterion was written for a "met" we rejected
  assert.deepEqual(buildPriorities(results, ["C6: Add a short conclusion."])[0], UNVERIFIED);
  assert.deepEqual(buildPriorities([results[3]], undefined), [UNVERIFIED]);
});

test("criteria that weren't assessed aren't turned into tasks", () => {
  assert.ok(!buildPriorities(results, ["C7"]).some((o) => o.startsWith("Uses sources")));
  assert.deepEqual(buildPriorities([results[4]], undefined), []);
});

test("with nothing usable from the model, the biggest gaps come first", () => {
  assert.deepEqual(buildPriorities(results, ["C1", 42, "ok"]), [
    "Links to the course reading: Name one idea from the reading and apply it.",
    "Specific action plan: List two concrete steps.",
    UNVERIFIED,
  ]);
  assert.equal(buildPriorities(results, undefined).length, 3);
});

test("nothing to fix gives an empty list, and never more than three items", () => {
  assert.deepEqual(buildPriorities([results[0]], ["C1"]), []);
  const out = buildPriorities(results, ["C4", "C4", "C5", "C6", "C4"]);
  assert.equal(out.length, 3);
  assert.equal(new Set(out).size, 3);
});

test("a priority that only repeats the criterion gets the next step instead", () => {
  assert.deepEqual(buildPriorities([results[1]], ["C4: Links to the course reading."]), [
    "Links to the course reading: Name one idea from the reading and apply it.",
  ]);
});

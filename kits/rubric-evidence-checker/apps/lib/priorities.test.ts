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
  r("C6", "Clear structure", "unverified", 10, "None needed"),
];

test("maps bare criterion IDs to the criterion and its next step", () => {
  assert.deepEqual(buildPriorities(results, ["C4", "C5"]), [
    "Links to the course reading: Name one idea from the reading and apply it.",
    "Specific action plan: List two concrete steps.",
  ]);
});

test("keeps sentence priorities and drops IDs of covered criteria", () => {
  assert.deepEqual(buildPriorities(results, ["C1", "Add a reference to Gibbs' cycle.", "C5: be specific"]), [
    "Add a reference to Gibbs' cycle.",
    "Specific action plan: be specific",
  ]);
});

test("falls back to the biggest gaps when the model gives nothing usable", () => {
  assert.deepEqual(buildPriorities(results, ["C1", 42, "ok"]), [
    "Links to the course reading: Name one idea from the reading and apply it.",
    "Specific action plan: List two concrete steps.",
    "Clear structure: not covered yet.",
  ]);
  assert.deepEqual(buildPriorities(results, undefined).length, 3);
});

test("returns nothing when every criterion is covered", () => {
  assert.deepEqual(buildPriorities([results[0]], ["C1"]), []);
});

test("never returns more than three items or duplicates", () => {
  const out = buildPriorities(results, ["C4", "C4", "Do A now please", "Do B now please", "Do C now please"]);
  assert.equal(out.length, 3);
  assert.equal(new Set(out).size, 3);
});

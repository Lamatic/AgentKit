// What the "Verify Quotes" Code step runs inside the Lamatic flow. build-code-node.mjs bundles this
// with lib/verify.ts, so the flow and the app use the same check.
import { checkResults } from "../lib/verify.ts";

// swapped for {{triggerNode_1.output}}, {{InstructorLLMNode_178.output}} and `output` after bundling
declare const TRIGGER: Record<string, unknown> | undefined;
declare const MODEL: Record<string, unknown> | undefined;
declare let OUTPUT: unknown;

const parsed = (v: unknown) => {
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

try {
  const criteria = parsed(TRIGGER?.criteria);
  OUTPUT = checkResults(Array.isArray(criteria) ? criteria : [], parsed(MODEL?.results), String(TRIGGER?.draft ?? ""));
} catch (err) {
  // a crash here would lose the whole answer, and the app can still check the raw results itself
  OUTPUT = { results: [], coverage: null, issues: [`The quote check failed: ${String(err)}`], shared: [] };
}

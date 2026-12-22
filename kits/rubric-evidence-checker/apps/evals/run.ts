/** Runs the cases through the real deployed flow: `npm run eval`. Ten calls on your Lamatic credentials. */

import { executeFlow, unwrap } from "../lib/lamatic-client.ts";
import { judgePull, onOriginal, removeLine } from "../lib/pull.ts";
import { parseRubric, type Criterion } from "../lib/rubric.ts";
import { checkResults, type CheckReport } from "../lib/verify.ts";
import { CASES } from "./cases.ts";

const flowId = process.env.RUBRIC_CHECK_FLOW_ID;
if (!flowId) throw new Error("RUBRIC_CHECK_FLOW_ID is not set in apps/.env.local.");

async function check(criteria: Criterion[], brief: string, draft: string): Promise<CheckReport> {
  const raw = await executeFlow(flowId!, { brief, criteria: JSON.stringify(criteria), draft });
  return checkResults(criteria, unwrap(raw.results), draft);
}

let total = 0;
let right = 0;
let falseCredit = 0;
let pullsRight = 0;

for (const c of CASES) {
  console.log(`\n${c.name}`);
  const parsed = parseRubric(c.rubric);
  if (!parsed.ok) throw new Error(parsed.error);

  const { results } = await check(parsed.criteria, c.brief, c.draft);
  for (const r of results) {
    const want = c.expected[r.id];
    total++;
    if (r.status === want) right++;
    // the mistake that hurts a student most: credit for something that isn't there
    if (want === "missing" && (r.status === "met" || r.status === "partial")) falseCredit++;
    console.log(`  ${r.status === want ? "ok   " : "WRONG"} ${r.id} expected ${want}, got ${r.status}`);
  }

  const before = results.find((r) => r.id === c.pull.id)!;
  const pulled = before.match.found ? removeLine(c.draft, before.quote) : null;
  let verdict = "nothing to pull";
  if (pulled) {
    const second = onOriginal((await check(parsed.criteria, c.brief, pulled.draft)).results, c.draft);
    verdict = judgePull(before.status, second.find((r) => r.id === c.pull.id));
  }
  if (verdict === c.pull.expected) pullsRight++;
  console.log(`  ${verdict === c.pull.expected ? "ok   " : "WRONG"} pull ${c.pull.id} expected ${c.pull.expected}, got ${verdict}`);
}

console.log(`\nVerdicts: ${right} of ${total} right. Credit for something missing: ${falseCredit}. Pulls: ${pullsRight} of ${CASES.length} right.`);

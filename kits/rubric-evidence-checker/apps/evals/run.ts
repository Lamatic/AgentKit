/** Runs the cases through the real deployed flow: `npm run eval`. Forty-four calls on your Lamatic credentials. */

import { executeFlow, FLOW_ENV_KEY, unwrap } from "../lib/lamatic-client.ts";
import { judgePull, onOriginal, removeLine } from "../lib/pull.ts";
import { briefWithCount, parseRubric, type Criterion } from "../lib/rubric.ts";
import { checkResults, type CheckReport } from "../lib/verify.ts";
import { CASES, PULL_CASES } from "./cases.ts";

const flowId = process.env[FLOW_ENV_KEY];
if (!flowId) throw new Error(`${FLOW_ENV_KEY} is not set in apps/.env.local.`);

const wait = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));

// free model tiers allow a few calls a minute, so go slowly and try again if one is refused
async function callFlow(payload: Record<string, string>): Promise<Record<string, unknown>> {
  for (let attempt = 1; ; attempt++) {
    await wait(4);
    try {
      return await executeFlow(flowId!, payload, "results");
    } catch (err) {
      if (attempt === 3) throw err;
      console.log(`  call failed, trying again in ${attempt * 30} seconds`);
      await wait(attempt * 30);
    }
  }
}

async function check(criteria: Criterion[], brief: string, draft: string): Promise<CheckReport> {
  const raw = await callFlow({ brief: briefWithCount(brief, draft), criteria: JSON.stringify(criteria), draft });
  return checkResults(criteria, unwrap(raw.results), draft);
}

let total = 0;
let right = 0;
let falseCredit = 0;
let pulls = 0;
let pullsRight = 0;

for (const c of [...CASES, ...PULL_CASES]) {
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

  for (const pull of c.pulls) {
    const before = results.find((r) => r.id === pull.id)!;
    const pulled = before.match.found ? removeLine(c.draft, before.quote) : null;
    let verdict = "nothing to pull";
    if (pulled) {
      const second = onOriginal((await check(parsed.criteria, c.brief, pulled.draft)).results, c.draft);
      verdict = judgePull(before.status, second.find((r) => r.id === pull.id));
    }
    pulls++;
    if (verdict === pull.expected) pullsRight++;
    console.log(`  ${verdict === pull.expected ? "ok   " : "WRONG"} pull ${pull.id} expected ${pull.expected}, got ${verdict}`);
  }
}

console.log(`\nVerdicts: ${right} of ${total} right. Credit for something missing: ${falseCredit}. Pulls: ${pullsRight} of ${pulls} right.`);

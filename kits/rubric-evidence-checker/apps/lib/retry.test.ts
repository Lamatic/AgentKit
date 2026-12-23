import { test } from "node:test";
import assert from "node:assert/strict";
import { withRetry } from "./retry.ts";

const busy = { ok: false, busy: true };

async function run(answers: { ok: boolean; busy?: boolean }[]) {
  const waits: number[] = [];
  const shown: (number | null)[] = [];
  let calls = 0;
  const answer = await withRetry(async () => answers[calls++], (s) => shown.push(s), async (s) => void waits.push(s));
  return { answer, calls, waits, shown };
}

test("a busy AI is asked again, with a longer second wait", async () => {
  const { answer, calls, waits, shown } = await run([busy, busy, { ok: true }]);
  assert.deepEqual([answer, calls], [{ ok: true }, 3]);
  assert.ok(waits[0] >= 8 && waits[0] <= 12 && waits[1] >= 25 && waits[1] <= 38, String(waits));
  assert.deepEqual(shown, [waits[0], null, waits[1], null]);
});

test("it gives up after two more tries", async () => {
  const { answer, calls } = await run([busy, busy, busy, { ok: true }]);
  assert.deepEqual([answer, calls], [busy, 3]);
});

test("an answer or any other error isn't tried again", async () => {
  for (const first of [{ ok: true }, { ok: false }]) assert.equal((await run([first, { ok: true }])).calls, 1);
});

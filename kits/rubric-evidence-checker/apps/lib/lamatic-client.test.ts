import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { executeFlow, UserFacingError } from "./lamatic-client.ts";

/** Calls the flow against a local stand-in for Lamatic that answers with this result. */
async function answerWith(result: unknown) {
  const server = http.createServer((_, res) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ data: { executeWorkflow: { status: "success", result } } }));
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  process.env.LAMATIC_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.LAMATIC_PROJECT_ID = "test";
  process.env.LAMATIC_API_KEY = "test";
  try {
    return await executeFlow("flow", { draft: "text" });
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test("an answer with results comes through, also when they're sent as a JSON string", async () => {
  const results = [{ criterion_id: "C1", status: "met" }];
  assert.deepEqual((await answerWith({ results })).results, results);
  assert.equal((await answerWith({ results: JSON.stringify(results) })).results, JSON.stringify(results));
});

test("a busy AI is reported as busy, not as a broken answer", async () => {
  // what the flow really sent when the model was over its limit
  for (const results of ["", [], undefined]) {
    await assert.rejects(answerWith({ summary: "", results, top_priorities: "", coverage: { percent: null } }), (err) => {
      assert.ok(err instanceof UserFacingError);
      assert.match(err.message, /didn't answer.*busy.*Nothing was marked/);
      return true;
    });
  }
});

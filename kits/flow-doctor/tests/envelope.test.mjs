// The app's upload handling (apps/lib/envelope.ts) and its bundled examples.
// Run: node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalizePaths, listFlows, buildEnvelope } from "../apps/lib/envelope.ts";
import { renderExamples } from "../bench/sync-examples.mjs";
import { KIT_DIR } from "./harness.mjs";

const upload = [
  { path: "my-kit\\flows\\b.ts", content: "export const nodes = []; // @prompts/b_user.md" },
  { path: "my-kit/flows/a.ts", content: 'export const nodes = []; const p = "@prompts/a_user.md";' },
  { path: "my-kit/prompts/a_user.md", content: "A" },
  { path: "my-kit/prompts/b_user.md", content: "B" },
  { path: "my-kit/apps/package.json", content: "{}" },
];

test("strips the folder name the browser prepends and finds the flows", () => {
  const files = normalizePaths(upload);
  assert.deepEqual(listFlows(files), ["flows/a.ts", "flows/b.ts"]);
});

test("envelope holds only the chosen flow's resources and skips apps/", () => {
  const env = buildEnvelope(normalizePaths(upload), "flows/a.ts");
  assert.deepEqual(Object.keys(env.resources), ["@prompts/a_user.md"]);
  assert.ok(!env.files.some((f) => f.startsWith("apps/")));
  assert.ok(env.files.includes("prompts/b_user.md"));
});

test("an upload of the kit root itself is left as is", () => {
  const files = normalizePaths([{ path: "flows/a.ts", content: "" }, { path: "prompts/x.md", content: "" }]);
  assert.deepEqual(files.map((f) => f.path), ["flows/a.ts", "prompts/x.md"]);
});

test("apps/lib/examples.ts is in sync with the test fixtures (run bench/sync-examples.mjs)", () => {
  const onDisk = fs.readFileSync(path.join(KIT_DIR, "apps", "lib", "examples.ts"), "utf8").replace(/\r\n/g, "\n");
  assert.equal(onDisk, renderExamples());
});

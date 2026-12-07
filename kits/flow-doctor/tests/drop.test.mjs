// Drag and drop (apps/lib/drop.ts): walking a dropped folder the way the folder picker reads it.
// Run: node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { readDrop, keepFile } from "../apps/lib/drop.ts";
import { normalizePaths, listFlows } from "../apps/lib/envelope.ts";

// Fake File System Entry API: a directory's reader hands out its children `batch` at a time,
// then an empty batch, the way Chrome's readEntries does.
const file = (name, content = "x", size = content.length) => ({
  isFile: true, isDirectory: false, name,
  file: (ok) => ok({ name, size, text: async () => content }),
});
let reads = 0;
const dir = (name, children, batch = 100) => ({
  isFile: false, isDirectory: true, name,
  createReader: () => {
    let i = 0;
    return { readEntries: (ok) => { reads++; const out = children.slice(i, i + batch); i += out.length; setTimeout(() => ok(out), 0); } };
  },
});

const kit = (batch) => dir("my-kit", [
  dir("flows", [file("a.ts", "export const nodes = []"), file("b.ts", "export const nodes = []")], batch),
  dir("prompts", [dir("deep", [file("p.md", "hi")], batch)], batch),
  dir("apps", [dir("node_modules", [file("huge.js")]), file("package.json", "{}")], batch),
  file("README.md", "# kit"),
  file("logo.png", "png"),
], batch);

test("a dropped folder reads like the folder picker: paths under the folder name, label = folder", async () => {
  const got = await readDrop([kit()]);
  assert.equal(got.kind, "folder");
  assert.equal(got.label, "my-kit");
  assert.deepEqual(got.files.map((f) => f.path).sort(), [
    "my-kit/README.md", "my-kit/apps/package.json", "my-kit/flows/a.ts", "my-kit/flows/b.ts", "my-kit/prompts/deep/p.md",
  ]);
  const normalized = normalizePaths(got.files);
  assert.deepEqual(listFlows(normalized), ["flows/a.ts", "flows/b.ts"]);
  assert.equal(normalized.find((f) => f.path === "prompts/deep/p.md").content, "hi");
});

test("readEntries is called until it returns an empty batch", async () => {
  reads = 0;
  const got = await readDrop([kit(1)]);
  assert.equal(got.files.length, 5);
  assert.ok(reads > 6, `expected many batched reads, got ${reads}`);
});

test("the picker's filters apply: text types only, size cap, no node_modules", () => {
  assert.equal(keepFile("kit/flows/a.ts", 10), true);
  assert.equal(keepFile("kit/logo.png", 10), false);
  assert.equal(keepFile("kit/apps/node_modules/x.js", 10), false);
  assert.equal(keepFile("kit/big.json", 2_000_001), false);
  assert.equal(keepFile("kit/apps/.next/server/app/page.js", 10), false);
  assert.equal(keepFile("kit/.git/config.json", 10), false);
  assert.equal(keepFile("kit/.github/notes.md", 10), true);
  assert.equal(keepFile("kit/agit/notes.md", 10), true);
  assert.equal(keepFile("kit/xnext/notes.md", 10), true);
  assert.equal(keepFile("kit/old.git/notes.md", 10), true);
});

test("a single loose flow file is offered for the paste box", async () => {
  const got = await readDrop([file("word-count.ts", "export const nodes = []")]);
  assert.equal(got.kind, "flow-file");
  assert.equal(got.files[0].content, "export const nodes = []");
});

test("anything else says what to drop", async () => {
  for (const entries of [[], [file("notes.txt")], [file("a.ts"), file("b.ts")], [file("logo.png")]]) {
    const got = await readDrop(entries);
    assert.equal(got.kind, "nothing");
    assert.equal(got.message, "Drop the folder Studio exported, or a single flow .ts file.");
  }
});

test("node_modules is never opened (a real kit's apps/node_modules holds thousands of entries)", async () => {
  const trap = { isFile: false, isDirectory: true, name: "node_modules", createReader: () => { throw new Error("opened node_modules"); } };
  const got = await readDrop([dir("kit", [dir("flows", [file("a.ts")]), dir("apps", [trap])])]);
  assert.deepEqual(got.files.map((f) => f.path), ["kit/flows/a.ts"]);
});

test(".next and .git are never opened either (a built app's .next is mostly JS under 2 MB)", async () => {
  const trap = (name) => ({ isFile: false, isDirectory: true, name, createReader: () => { throw new Error("opened " + name); } });
  const got = await readDrop([dir("kit", [dir("flows", [file("a.ts")]), trap(".git"), dir("apps", [trap(".next"), file("package.json", "{}")])])]);
  assert.deepEqual(got.files.map((f) => f.path).sort(), ["kit/apps/package.json", "kit/flows/a.ts"]);
});

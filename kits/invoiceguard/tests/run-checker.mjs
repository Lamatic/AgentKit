// Runs the Lamatic code-node script locally by filling in the {{...}} placeholders,
// the same way Lamatic does at runtime. Usage: node tests/run-checker.mjs [scenario]
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const kit = path.join(here, "..");
export function runChecker(extracted, request) {
  const src = fs.readFileSync(path.join(kit, "scripts/invoice-audit_code-node-648_code.ts"), "utf8")
    // One pass over the original source, so text inside the inserted values is never re-scanned.
    .replace(/\{\{(LLMNode_946|triggerNode_1)\.output\}\}/g, (_, node) =>
      node === "LLMNode_946" ? JSON.stringify({ generatedResponse: JSON.stringify(extracted) }) : JSON.stringify(request));
  const ctx = { output: undefined };
  vm.runInNewContext(src, ctx);
  return ctx.output;
}
export function load(name) {
  const fx = JSON.parse(fs.readFileSync(path.join(here, "fixtures.json"), "utf8"))[name];
  const s = (f) => fs.readFileSync(path.join(kit, "assets/samples", `${f}_${name}.txt`), "utf8");
  return { fx, req: { po_text: s("po"), invoice_text: s("invoice"), grn_text: s("grn") } };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { fx, req } = load(process.argv[2] || "mismatch");
  console.log(JSON.stringify(runChecker(fx, req), null, 1));
}

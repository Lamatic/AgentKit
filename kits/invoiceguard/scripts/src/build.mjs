// Builds the minified code-node script from the readable source.
// Lamatic rejects large code-node payloads, so the flow runs the minified file.
// Usage: node scripts/src/build.mjs   (needs: npm i -g terser, or npx will fetch it)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const dir = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(dir, "checker.source.js"), "utf8")
  .replace("{{LLMNode_946.output}}", "__EXTRACTED__")
  .replace("{{triggerNode_1.output}}", "__REQUEST__");
const tmp = path.join(dir, ".tmp.js");
fs.writeFileSync(tmp, src);
const min = execFileSync("npx", ["--yes", "terser", tmp, "-c", "-m", "reserved=[output,__EXTRACTED__,__REQUEST__]", "--comments", "false"], { encoding: "utf8" });
fs.unlinkSync(tmp);
const header = "/* InvoiceGuard checker (minified). Readable source: scripts/src/checker.source.js. Rebuild: node scripts/src/build.mjs */\n";
fs.writeFileSync(path.join(dir, "..", "invoice-audit_code-node-648_code.ts"),
  header + min.trim().replace("__EXTRACTED__", "{{LLMNode_946.output}}").replace("__REQUEST__", "{{triggerNode_1.output}}") + "\n");
console.log("built", min.length, "bytes");

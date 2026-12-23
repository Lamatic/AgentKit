// Writes ../scripts/rubric-check_code-node-230_code.ts from lib/verify.ts: `npm run build:code-node`.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

export const TARGET = fileURLToPath(new URL("../../scripts/rubric-check_code-node-230_code.ts", import.meta.url));
// Studio refuses a Code step much over 10,000 characters
const LIMIT = 9_900;

const NAMES = { TRIGGER: "{{triggerNode_1.output}}", MODEL: "{{InstructorLLMNode_178.output}}", OUTPUT: "output" };

export async function buildCodeNode() {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("./code-node-entry.ts", import.meta.url))],
    bundle: true,
    minify: true,
    write: false,
    format: "iife",
    target: "es2020",
    legalComments: "none",
  });
  // some of the characters it looks for are invisible, and a paste into Studio could drop them
  let code = bundle.outputFiles[0].text.replace(/[^\x00-\x7f]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  // Studio reads {{ }} as a variable, so the bundle can't have any of its own
  if (code.includes("{{")) throw new Error("The bundle contains {{, which Studio would try to fill in.");
  // each variable is read into a constant first, so Studio only fills it in once
  code = `const TRIGGER=${NAMES.TRIGGER},MODEL=${NAMES.MODEL};` + code.replace(/\bOUTPUT\b/g, NAMES.OUTPUT);
  if (code.length > LIMIT) throw new Error(`${code.length} characters is too long for a Studio Code step (limit ${LIMIT}).`);
  return code;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const code = await buildCodeNode();
  writeFileSync(TARGET, code);
  console.log(`Wrote ${TARGET} (${code.length} characters)`);
}

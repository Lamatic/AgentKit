// Runs Flow Doctor's code-node scripts offline, the way a Lamatic code node does:
// substitute the trigger's input as a JSON literal, run the file, read `output`.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const KIT_DIR = path.resolve(here, "..");
export const SCRIPTS = {
  audit: path.join(KIT_DIR, "scripts", "flow-doctor-audit_lint.ts"),
  check: path.join(KIT_DIR, "scripts", "flow-doctor-check_match.ts"),
};

export function runScript(scriptPath, inputs) {
  const src = fs.readFileSync(scriptPath, "utf8").replace(
    /\{\{triggerNode_1\.output\.(\w+)\}\}/g,
    (_, name) => JSON.stringify(inputs[name] ?? null),
  );
  const context = vm.createContext({ output: undefined, console });
  vm.runInContext(src, context, { filename: path.basename(scriptPath), timeout: 10000 });
  return JSON.parse(JSON.stringify(context.output));
}

const RESOURCE_DIRS = ["prompts", "scripts", "model-configs", "constitutions", "triggers", "memory", "tools"];

function listFiles(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" || e.name === "apps" ? [] : listFiles(p, base);
    return [path.relative(base, p).split(path.sep).join("/")];
  });
}

// Builds the audit envelope for one flow of a kit folder: the flow text, the externalized
// resources it can read, and the kit's file list for the missing-file check.
export function kitEnvelope(kitDir, flowFile) {
  const files = listFiles(kitDir);
  const flow = fs.readFileSync(path.join(kitDir, "flows", flowFile), "utf8");
  // Only the resources this flow references: in multi-flow kits, other flows' prompts point at
  // other flows' steps.
  const referenced = new Set(
    (flow.match(/@(prompts|scripts|model-configs|triggers|memory|tools)\/[^\s"'`),\]]+/g) || []).map((r) => r.slice(1)),
  );
  const resources = {};
  for (const rel of files) {
    if (!RESOURCE_DIRS.includes(rel.split("/")[0]) || !referenced.has(rel)) continue;
    resources["@" + rel] = fs.readFileSync(path.join(kitDir, rel), "utf8");
  }
  return { flow, resources, files };
}

export function kitFlows(kitDir) {
  const dir = path.join(kitDir, "flows");
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".ts")) : [];
}

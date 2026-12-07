// Runs Flow Doctor's flows offline the way Lamatic does: start at the trigger, follow the flow's
// connections, run each code step's script with a `workflow` object holding the earlier steps'
// outputs, then apply the API Response mapping. The flow files are the single source of wiring.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { buildEnvelope } from "../apps/lib/envelope.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
export const KIT_DIR = path.resolve(here, "..");
export const FLOWS = {
  audit: path.join(KIT_DIR, "flows", "flow-doctor-audit.ts"),
  check: path.join(KIT_DIR, "flows", "flow-doctor-check.ts"),
};
export const SCRIPT_FILES = fs.readdirSync(path.join(KIT_DIR, "scripts")).map((f) => path.join(KIT_DIR, "scripts", f));

function readFlow(file) {
  const src = fs.readFileSync(file, "utf8");
  // Anchored to line starts: the audit flow's test input itself contains "export const nodes".
  const grab = (name) => JSON.parse(src.match(new RegExp("^export const " + name + " = (\\[[\\s\\S]*?\\n\\]);", "m"))[1]);
  return { nodes: grab("nodes"), edges: grab("edges") };
}

// Imitates a deployed Lamatic code step (verified 2026-12-01): `workflow` holds the trigger plus only
// the steps the code mentions in {{ }}, and each mention is filled in with its value as JSON.
function runCode(file, workflow, triggerId) {
  const resolve = (id, rest) => rest.split(".").filter(Boolean).reduce((v, k) => (v == null ? v : v[k]), workflow[id] && workflow[id].output);
  const visible = { [triggerId]: workflow[triggerId] };
  const src = fs.readFileSync(file, "utf8").replace(/\{\{\s*([A-Za-z_]\w*)\.output((?:\.[A-Za-z_]\w*)*)\s*\}\}/g, (_, id, rest) => {
    if (workflow[id]) visible[id] = workflow[id];
    return JSON.stringify(resolve(id, rest) ?? null);
  });
  const context = vm.createContext({ output: undefined, console, workflow: JSON.parse(JSON.stringify(visible)) });
  vm.runInContext(src, context, { filename: path.basename(file), timeout: 10000 });
  return JSON.parse(JSON.stringify(context.output ?? null));
}

function applyMapping(mapping, workflow) {
  const resolve = (ref) => ref.split(".").reduce((v, k) => (v == null ? v : v[k]), workflow);
  const out = {};
  for (const [key, value] of Object.entries(JSON.parse(mapping))) {
    const whole = /^\{\{\s*([\w.]+)\s*\}\}$/.exec(value);
    out[key] = whole ? resolve(whole[1]) : String(value).replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, ref) => String(resolve(ref) ?? ""));
  }
  return out;
}

/** Runs one of the kit's flows on trigger inputs and returns its API response body. */
export function runFlow(flowFile, inputs) {
  const { nodes, edges } = readFlow(flowFile);
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const trigger = nodes.find((n) => n.data && n.data.trigger);
  const workflow = { [trigger.id]: { output: inputs } };
  const next = (from) => edges.find((e) => e.source === from && e.type === "defaultEdge");
  for (let edge = next(trigger.id); edge; edge = next(edge.target)) {
    const node = byId[edge.target];
    if (node.data.nodeId === "codeNode") {
      workflow[node.id] = { output: runCode(path.join(KIT_DIR, node.data.values.code.replace(/^@/, "")), workflow, trigger.id) };
    } else if (node.data.nodeId === "graphqlResponseNode") {
      return applyMapping(node.data.values.outputMapping, workflow);
    }
  }
  throw new Error(`${path.basename(flowFile)} never reaches an API Response step`);
}

export const audit = (flow) => runFlow(FLOWS.audit, { flow }).report;
export const check = (request) => runFlow(FLOWS.check, { request }).result;

const RESOURCE_DIRS = ["prompts", "scripts", "model-configs", "triggers", "memory", "tools"];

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
// Same envelope the app builds from an uploaded folder (apps/lib/envelope.ts), so the scan and the
// app agree. Only text files under flows/ and resource folders are read.
export function kitEnvelope(kitDir, flowFile) {
  const files = listFiles(kitDir).map((rel) => ({
    path: rel,
    content: rel.startsWith("flows/") || RESOURCE_DIRS.includes(rel.split("/")[0]) ? fs.readFileSync(path.join(kitDir, rel), "utf8") : "",
  }));
  return buildEnvelope(files, "flows/" + flowFile);
}

export function kitFlows(kitDir) {
  const dir = path.join(kitDir, "flows");
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".ts")) : [];
}

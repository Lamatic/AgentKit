// Flow Doctor — audit step 3 of 3: structure checks (FD-FILE, FD-BR, FD-EDGE, FD-CRED, FD-MODEL)
// and the final report. Reads step 1 (codeNode_620) and step 2 (codeNode_874). Plain JavaScript; the
// offline tests run this file.

const RULES = {
  "FD-REF-1": "Reference written in code syntax outside a code node",
  "FD-REF-2": "Reference to a step that does not exist (silently empty)",
  "FD-REF-3": "Suspicious reference syntax",
  "FD-FILE-1": "Referenced file is missing",
  "FD-BR-1": "Branch step has no branches configured",
  "FD-EDGE-1": "Connection points at a step that does not exist",
  "FD-EDGE-2": "Step can never run (not connected to the trigger)",
  "FD-CRED-1": "Placeholder credential",
  "FD-MODEL-1": "Retired model"
};

// Models providers have shut down. Matched against the name after any "provider/" prefix.
// Conservative on purpose: only retirements announced on the providers' deprecation pages.
const RETIRED_MODELS = [
  { re: /^claude-3-5-sonnet/, retired: "2025-10-22" },
  { re: /^claude-3-sonnet-20240229/, retired: "2025-07-21" },
  { re: /^claude-3-opus/, retired: "2026-01-05" },
  { re: /^claude-(2|instant)/, retired: "2025-07-21" },
  { re: /^(text-davinci-00[1-3]|code-davinci)/, retired: "2024-01-04" },
  { re: /^gpt-4\.5-preview/, retired: "2025-07-14" },
  { re: /^gemini-1\.0-pro|^gemini-1\.5-(pro|flash)/, retired: "2025-09-24" }
];

const PLACEHOLDER_RE = /placeholder|your[_ -]?(api[_ -]?)?(key|token|credential)|changeme|^x{3,}$|^<[^>]+>$|^todo$/i;
const RESOURCE_RE = /@(prompts|scripts|model-configs|constitutions|triggers|memory|tools)\/[^\s"'`),\]]+/g;

function walkStrings(value, path, visit) {
  if (typeof value === "string") { visit(value, path); return; }
  if (Array.isArray(value)) { value.forEach((v, idx) => walkStrings(v, path + "[" + idx + "]", visit)); return; }
  if (value && typeof value === "object") {
    for (const k of Object.keys(value)) walkStrings(value[k], path ? path + "." + k : k, visit);
  }
}

function nodeLabel(node) {
  const v = (node.data && node.data.values) || {};
  return (v.nodeName ? v.nodeName + " (" + node.id + ")" : node.id);
}

function structureAudit(flow, referenceFindings) {
  const findings = referenceFindings.slice();
  const add = (rule, severity, where, found, fix) => findings.push({ rule, title: RULES[rule], severity, where, found, fix });
  if (!flow || flow.problems.length) return report(null, [], flow ? flow.problems : ["The parse step returned nothing."], []);
  const { nodes, edges, files } = flow;
  const skipped = [];
  const nodeIds = new Set(nodes.map((n) => n && n.id).filter(Boolean));
  const kindOf = (n) => (n.data && n.data.nodeId) || n.type || "";

  // FD-FILE-1: every @reference resolves to a file.
  if (files) {
    const have = new Set(files.map((f) => f.replace(/\\/g, "/").replace(/^\.?\//, "")));
    const seen = new Set();
    const refs = [];
    const refsExport = flow.references || {};
    for (const part of [nodes, refsExport]) {
      walkStrings(part, "", (text) => { RESOURCE_RE.lastIndex = 0; let r; while ((r = RESOURCE_RE.exec(text))) refs.push(r[0]); });
    }
    for (const ref of refs) {
      const rel = ref.slice(1);
      if (seen.has(rel)) continue;
      seen.add(rel);
      if (!have.has(rel)) add("FD-FILE-1", "error", "flow file", ref, "Add " + rel + " to the kit, or fix the path.");
    }
  } else skipped.push("FD-FILE-1 (no file list provided)");

  // FD-BR-1: branch/condition step with nothing configured but connections drawn.
  const outgoing = {};
  for (const e of edges) if (e && e.source) (outgoing[e.source] = outgoing[e.source] || []).push(e);
  for (const node of nodes) {
    const kind = kindOf(node);
    const field = kind === "branchNode" ? "branches" : kind === "conditionNode" ? "conditions" : null;
    if (!field) continue;
    let list = node.data && node.data.values && node.data.values[field];
    if (typeof list === "string") { try { list = JSON.parse(list); } catch (e) { list = null; } }
    const count = Array.isArray(list) ? list.length : 0;
    const out = (outgoing[node.id] || []).length;
    if (count === 0 && out > 0) {
      add("FD-BR-1", "error", nodeLabel(node), field + ": 0 configured, " + out + " connection(s) drawn",
        "Re-create the " + field + " in Studio so each drawn path has a rule.");
    }
  }

  // FD-EDGE-1 / FD-EDGE-2: dangling connections and steps that can never run.
  for (const e of edges) {
    if (!e) continue;
    for (const end of ["source", "target"]) {
      if (e[end] && !nodeIds.has(e[end])) {
        add("FD-EDGE-1", "error", "connection " + (e.id || e.source + "→" + e.target), end + " = " + e[end], "Delete the connection or restore the step.");
      }
    }
  }
  const triggers = nodes.filter((n) => (n.data && n.data.trigger) || /trigger/i.test(kindOf(n)) || kindOf(n) === "graphqlNode");
  if (triggers.length) {
    const reached = new Set(triggers.map((n) => n.id));
    const queue = triggers.map((n) => n.id);
    while (queue.length) {
      const id = queue.shift();
      for (const e of outgoing[id] || []) if (!reached.has(e.target)) { reached.add(e.target); queue.push(e.target); }
    }
    for (const node of nodes) {
      if (kindOf(node) === "stickyNoteNode" || reached.has(node.id)) continue;
      add("FD-EDGE-2", "warning", nodeLabel(node), "no path from the trigger", "Connect it, or delete it if unused.");
    }
  } else skipped.push("FD-EDGE-2 (no trigger step found)");

  // FD-CRED-1: placeholder credentials. Empty is normal: exports blank credentials on purpose.
  const credSources = nodes.map((n) => ({ label: nodeLabel(n), value: (n.data && n.data.values) || {} }));
  if (flow.inputs) credSources.push({ label: "inputs", value: flow.inputs });
  for (const src of credSources) {
    walkStrings(src.value, src.label, (text, path) => {
      if (/credential/i.test(path.split(".").pop()) && text && PLACEHOLDER_RE.test(text.trim())) {
        add("FD-CRED-1", "warning", path, text, "Select a real credential in Studio before deploying.");
      }
    });
  }

  // FD-MODEL-1: retired models in node values, inputs and model-config resources.
  const modelSources = nodes.map((n) => ({ label: nodeLabel(n), value: (n.data && n.data.values) || {} }));
  if (flow.inputs) modelSources.push({ label: "inputs", value: flow.inputs });
  for (const key of Object.keys(flow.modelConfigs || {})) modelSources.push({ label: key, value: flow.modelConfigs[key] });
  const seenModels = new Set();
  for (const src of modelSources) {
    walkStrings(src.value, src.label, (text, path) => {
      if (!/model/i.test(path.split(".").pop()) || text.startsWith("@")) return;
      const name = text.trim().split("/").pop().toLowerCase();
      const hit = RETIRED_MODELS.find((r) => r.re.test(name));
      if (hit && !seenModels.has(path + name)) {
        seenModels.add(path + name);
        add("FD-MODEL-1", "warning", path, text, "Retired " + hit.retired + ". Pick a current model in Studio.");
      }
    });
  }

  return report({ name: (flow.meta && flow.meta.name) || "", nodes: nodes.length, edges: edges.length }, findings, [], skipped);
}

function report(flow, findings, errors, skipped) {
  const errorsCount = findings.filter((f) => f.severity === "error").length;
  const warnings = findings.filter((f) => f.severity === "warning").length;
  return {
    status: errors.length ? "unreadable" : errorsCount ? "fail" : "pass",
    flow,
    summary: { errors: errorsCount, warnings, rulesRun: errors.length ? 0 : Object.keys(RULES).length - skipped.length, rulesSkipped: skipped },
    findings,
    problems: errors
  };
}

// A deployed Lamatic code step only receives the outputs of steps its code mentions in double
// braces. These mentions name small fields on purpose, so the filled-in code stays small; the
// full outputs are then read through `workflow`.
const parseProblems = {{codeNode_620.output.problems}};
const referenceCount = {{codeNode_874.output.count}};

output = structureAudit(workflow.codeNode_620.output, ((workflow.codeNode_874 && workflow.codeNode_874.output) || {}).findings || []);

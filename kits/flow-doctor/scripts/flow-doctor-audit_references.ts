// Flow Doctor — audit step 2 of 3: references (FD-REF-1/2/3).
// Reads the parsed flow from step 1 (codeNode_620). Plain JavaScript; the offline tests run this file.

// Built from single characters so Lamatic's template substitution never touches them.
const OPEN = "{" + "{";
const CLOSE = "}" + "}";

const TITLES = {
  "FD-REF-1": "Reference written in code syntax outside a code node",
  "FD-REF-2": "Reference to a step that does not exist (silently empty)",
  "FD-REF-3": "Suspicious reference syntax"
};

function walkStrings(value, path, visit) {
  if (typeof value === "string") { visit(value, path); return; }
  if (Array.isArray(value)) { value.forEach((v, idx) => walkStrings(v, path + "[" + idx + "]", visit)); return; }
  if (value && typeof value === "object") {
    for (const k of Object.keys(value)) walkStrings(value[k], path ? path + "." + k : k, visit);
  }
}

function excerpt(text, index, length) {
  const from = Math.max(0, index - 30);
  const to = Math.min(text.length, index + length + 30);
  return (from > 0 ? "…" : "") + text.slice(from, to).replace(/\s+/g, " ") + (to < text.length ? "…" : "");
}

function stripBraceRefs(text) {
  return text.replace(/\{\{[^{}]*\}\}/g, (m) => " ".repeat(m.length));
}

function skipString(src, i) {
  const q = src[i];
  for (i++; i < src.length; i++) {
    if (src[i] === "\\") { i++; continue; }
    if (src[i] === q) return i;
  }
  return i;
}

// Blanks // and /* */ comments in code, leaving strings (and URLs inside them) intact.
function stripCodeComments(code) {
  let out = "";
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === '"' || c === "'" || c === "`") {
      const end = skipString(code, i);
      out += code.slice(i, end + 1);
      i = end;
    } else if (c === "/" && code[i + 1] === "/") {
      while (i < code.length && code[i] !== "\n") { out += " "; i++; }
      out += code[i] || "";
    } else if (c === "/" && code[i + 1] === "*") {
      const end = code.indexOf("*/", i + 2);
      const stop = end < 0 ? code.length : end + 2;
      out += code.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop - 1;
    } else out += c;
  }
  return out;
}

function nodeLabel(node) {
  const v = (node.data && node.data.values) || {};
  return (v.nodeName ? v.nodeName + " (" + node.id + ")" : node.id);
}

function checkReferences(text, where, isCode, nodeIds, nodeNames, add) {
  if (!text || (text.indexOf("workflow") < 0 && text.indexOf(OPEN) < 0)) return;
  let m;

  // FD-REF-1: code syntax outside code.
  if (!isCode) {
    const plain = stripBraceRefs(text);
    const re = /(^|[^\w.$<])workflow\.([A-Za-z_]\w*)\.output((?:\.[A-Za-z_]\w*|\[\d+\])*)/g;
    const hits = {};
    while ((m = re.exec(plain))) {
      const ref = "workflow." + m[2] + ".output" + m[3];
      if (!hits[ref]) hits[ref] = { at: m.index + m[1].length, count: 0, id: m[2], rest: m[3] };
      hits[ref].count++;
    }
    for (const ref of Object.keys(hits)) {
      const h = hits[ref];
      add("FD-REF-1", "error", where, excerpt(text, h.at, ref.length) + (h.count > 1 ? " (" + h.count + " times)" : ""),
        "Use " + OPEN + h.id + ".output" + h.rest + CLOSE + " — outside code nodes this text is passed through literally.");
    }
  }

  // FD-REF-2: references to steps that are not in the flow. In code, comments are skipped: a
  // missing step there only blanks the comment. `$workflow.` / `<workflow.` are left to FD-REF-3.
  const scan = isCode ? stripCodeComments(text) : text;
  const refRes = [/\{\{\s*([A-Za-z_]\w*)\.output\b/g, /(?:^|[^\w.$<])workflow\.([A-Za-z_]\w*)\.output\b/g];
  const reported = new Set();
  for (const re of refRes) {
    while ((m = re.exec(scan))) {
      const id = m[1];
      if (nodeIds.has(id) || reported.has(id)) continue;
      reported.add(id);
      const byName = nodeNames[id];
      if (byName) {
        add("FD-REF-2", "error", where, excerpt(text, m.index, m[0].length),
          "\"" + id + "\" is a step's display name, not its id, so this becomes an empty string at run time while the run still reports success. Use \"" + byName + "\".");
      } else {
        // Copied prompts often keep an old id; if exactly one step of the same type exists, name it.
        const type = id.replace(/_[A-Za-z0-9]+$/, "");
        const sameType = Array.from(nodeIds).filter((n) => n !== id && n.replace(/_[A-Za-z0-9]+$/, "") === type && n.indexOf("-") < 0);
        add("FD-REF-2", "error", where, excerpt(text, m.index, m[0].length),
          "No step with id \"" + id + "\" in this flow, so this becomes an empty string at run time while the run still reports success." +
          (sameType.length === 1 ? " Did you mean \"" + sameType[0] + "\"?" : " Pick the step from the variable picker."));
      }
    }
  }

  // FD-REF-3: suspicious forms.
  const odd = /[$<]workflow\.[A-Za-z_]\w*\.output/g;
  while ((m = odd.exec(text))) {
    add("FD-REF-3", "warning", where, excerpt(text, m.index, m[0].length), "Check this reference: outside code, wrap step.output.field in double braces; inside code, prefix it with the workflow object.");
  }
}

function findReferenceProblems(flow) {
  const findings = [];
  const add = (rule, severity, where, found, fix) => findings.push({ rule, title: TITLES[rule], severity, where, found, fix });
  if (!flow || flow.problems.length) return { findings, count: 0 };
  const nodes = flow.nodes;
  const resources = flow.resources;
  const nodeIds = new Set(nodes.map((n) => n && n.id).filter(Boolean));
  const nodeNames = {};
  for (const n of nodes) {
    const name = n && n.data && n.data.values && n.data.values.nodeName;
    if (name && n.id && !nodeIds.has(name)) nodeNames[name] = n.id;
  }
  const kindOf = (n) => (n.data && n.data.nodeId) || n.type || "";

  // References inside the flow's own node configuration.
  for (const node of nodes) {
    const kind = kindOf(node);
    if (kind === "stickyNoteNode") continue;
    const values = (node.data && node.data.values) || {};
    walkStrings(values, "", (text, path) => {
      const isCode = kind === "codeNode" && path.split(".")[0] === "code";
      checkReferences(text, nodeLabel(node) + (path ? " → " + path : ""), isCode, nodeIds, nodeNames, add);
    });
  }

  // References inside externalized resources (prompts, scripts, configs).
  for (const key of Object.keys(resources || {})) {
    const text = String(resources[key] || "");
    const isCode = /^@?scripts\//.test(key);
    checkReferences(text, key.replace(/^@?/, "@"), isCode, nodeIds, nodeNames, add);
  }
  return { findings, count: findings.length };
}

// A deployed Lamatic code step only receives the outputs of steps its code mentions in double
// braces. These mentions name small fields on purpose, so the filled-in code stays small; the
// full outputs are then read through `workflow`.
const parseProblems = {{codeNode_620.output.problems}};

output = findReferenceProblems(workflow.codeNode_620.output);

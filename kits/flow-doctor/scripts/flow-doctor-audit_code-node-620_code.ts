// Flow Doctor — audit step 1 of 3: read the input and parse the exported flow.
// Lamatic caps a code node at ~10 KB, so the audit runs as three code steps:
//   parse (this) → references → structure (assembles the report).
// Plain JavaScript on purpose: Lamatic runs it as-is; the offline tests run the same file.
//
// Input (trigger field `flow`): the exported flow file text, or a JSON envelope
//   { "flow": "<exported .ts text>", "resources": { "@prompts/x.md": "<text>" }, "files": ["prompts/x.md"] }
// (either form may be base64). Read through `workflow`, not a template, so large inputs are safe.

function decodeBase64(text) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = text.replace(/[^A-Za-z0-9+/]/g, "");
  const bytes = [];
  for (let i = 0; i < clean.length; i += 4) {
    const n = (chars.indexOf(clean[i]) << 18) | (chars.indexOf(clean[i + 1]) << 12) |
      ((chars.indexOf(clean[i + 2]) & 63) << 6) | (chars.indexOf(clean[i + 3]) & 63);
    bytes.push((n >> 16) & 255);
    if (clean[i + 2] !== undefined) bytes.push((n >> 8) & 255);
    if (clean[i + 3] !== undefined) bytes.push(n & 255);
  }
  // UTF-8 decode
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b < 128) out += String.fromCharCode(b);
    else if (b < 224) out += String.fromCharCode(((b & 31) << 6) | (bytes[++i] & 63));
    else if (b < 240) out += String.fromCharCode(((b & 15) << 12) | ((bytes[++i] & 63) << 6) | (bytes[++i] & 63));
    else {
      const cp = ((b & 7) << 18) | ((bytes[++i] & 63) << 12) | ((bytes[++i] & 63) << 6) | (bytes[++i] & 63);
      out += String.fromCodePoint(cp);
    }
  }
  return out;
}

function decodeInput(value) {
  if (value && typeof value === "object") {
    return { flowText: String(value.flow || ""), resources: value.resources || {}, files: Array.isArray(value.files) ? value.files : null };
  }
  let text = String(value == null ? "" : value).trim();
  if (text.startsWith("{")) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed.flow === "string") return decodeInput(parsed);
    } catch (e) { /* not an envelope */ }
  }
  if (text.length > 64 && /^[A-Za-z0-9+/=\s]+$/.test(text)) return decodeInput(decodeBase64(text));
  return { flowText: text, resources: {}, files: null };
}

// Returns { name: sourceText } for each `export const name = {...}` / `[...]` and `export default {...}`.
function extractExports(src) {
  const out = {};
  const re = /export\s+(?:const\s+(\w+)\s*=|default)\s*/g;
  let m;
  while ((m = re.exec(src))) {
    const start = re.lastIndex;
    const end = scanBalanced(src, start);
    if (end > start) out[m[1] || "default"] = src.slice(start, end);
  }
  return out;
}

function scanBalanced(src, i) {
  if (src[i] !== "{" && src[i] !== "[") return i;
  let depth = 0;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === "`") { i = skipString(src, i); continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { i = src.indexOf("*/", i + 2); if (i < 0) return src.length; i++; continue; }
    if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") { depth--; if (depth === 0) return i + 1; }
  }
  return i;
}

function skipString(src, i) {
  const q = src[i];
  for (i++; i < src.length; i++) {
    if (src[i] === "\\") { i++; continue; }
    if (src[i] === q) return i;
  }
  return i;
}

// JSON plus what Studio/hand edits produce: unquoted keys, single quotes, backticks, comments,
// trailing commas, `as const`.
function parseLoose(text) {
  let i = 0;
  const ws = () => {
    for (;;) {
      while (i < text.length && /\s/.test(text[i])) i++;
      if (text[i] === "/" && text[i + 1] === "/") { while (i < text.length && text[i] !== "\n") i++; continue; }
      if (text[i] === "/" && text[i + 1] === "*") { const e = text.indexOf("*/", i + 2); i = e < 0 ? text.length : e + 2; continue; }
      if (text.startsWith("as const", i)) { i += 8; continue; }
      return;
    }
  };
  const fail = (msg) => { throw new Error(msg + " at position " + i); };
  const str = () => {
    const q = text[i++];
    let out = "";
    while (i < text.length && text[i] !== q) {
      if (text[i] === "\\") {
        const n = text[++i];
        const map = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", 0: "\0" };
        if (n === "u") { out += String.fromCharCode(parseInt(text.substr(i + 1, 4), 16)); i += 5; continue; }
        if (n === "\n") { i++; continue; }
        out += map[n] !== undefined ? map[n] : n;
        i++;
        continue;
      }
      out += text[i++];
    }
    if (text[i] !== q) fail("Unterminated string");
    i++;
    return out;
  };
  const value = () => {
    ws();
    const c = text[i];
    if (c === "{") {
      i++;
      const obj = {};
      for (;;) {
        ws();
        if (text[i] === "}") { i++; break; }
        let key;
        if (text[i] === '"' || text[i] === "'" || text[i] === "`") key = str();
        else {
          const km = /^[A-Za-z_$][\w$]*|^\d+/.exec(text.slice(i, i + 200));
          if (!km) fail("Expected a key");
          key = km[0];
          i += key.length;
        }
        ws();
        if (text[i] !== ":") fail("Expected ':'");
        i++;
        obj[key] = value();
        ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i] === "}") { i++; break; }
        fail("Expected ',' or '}'");
      }
      ws();
      return obj;
    }
    if (c === "[") {
      i++;
      const arr = [];
      for (;;) {
        ws();
        if (text[i] === "]") { i++; break; }
        arr.push(value());
        ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i] === "]") { i++; break; }
        fail("Expected ',' or ']'");
      }
      ws();
      return arr;
    }
    if (c === '"' || c === "'" || c === "`") { const s = str(); ws(); return s; }
    const lit = /^(true|false|null|undefined|-?\d+(\.\d+)?([eE][+-]?\d+)?)/.exec(text.slice(i, i + 40));
    if (!lit) fail("Unexpected character '" + c + "'");
    i += lit[0].length;
    ws();
    const map = { true: true, false: false, null: null, undefined: null };
    return lit[0] in map ? map[lit[0]] : Number(lit[0]);
  };
  const v = value();
  ws();
  if (text[i] === ";") i++;
  ws();
  if (i < text.length) fail("Unexpected trailing text");
  return v;
}

function parseFlow(input) {
  const { flowText, resources, files } = decodeInput(input);
  const out = { problems: [], meta: {}, nodes: [], edges: [], references: {}, inputs: null, resources: {}, modelConfigs: {}, files };
  if (!flowText) { out.problems.push("No flow provided. Paste the exported flow file."); return out; }
  const ex = extractExports(flowText);
  if (!ex.nodes) { out.problems.push("Could not find `export const nodes` — paste the full exported flow file."); return out; }
  try {
    out.nodes = parseLoose(ex.nodes);
    if (ex.edges) out.edges = parseLoose(ex.edges);
  } catch (e) {
    out.nodes = [];
    out.problems.push("Could not read the flow: " + e.message);
    return out;
  }
  if (!Array.isArray(out.nodes)) { out.nodes = []; out.problems.push("`nodes` is not a list."); return out; }
  if (!Array.isArray(out.edges)) out.edges = [];
  for (const name of ["meta", "references", "inputs"]) {
    if (ex[name]) { try { out[name] = parseLoose(ex[name]) || out[name]; } catch (e) { /* optional block */ } }
  }
  for (const key of Object.keys(resources || {})) {
    const k = key.replace(/^@?/, "@");
    const text = String(resources[key] || "");
    out.resources[k] = text;
    if (/^@model-configs\//.test(k)) {
      const d = extractExports(text).default;
      if (d) { try { out.modelConfigs[k] = parseLoose(d); } catch (e) { /* ignore */ } }
    }
  }
  return out;
}

output = parseFlow(workflow.triggerNode_1.output.flow);

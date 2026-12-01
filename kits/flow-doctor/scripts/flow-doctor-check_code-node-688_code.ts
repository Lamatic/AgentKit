// Flow Doctor — runtime check (code node of the flow-doctor-check flow).
// Given what a flow actually returned for one test case and what was expected, decides PASS/FAIL
// and catches "green but wrong" output: a response field that holds a variable path instead of data.
// Plain JavaScript on purpose: Lamatic runs this file as-is, and the offline tests run the same file.
//
// Input `request` (trigger field; JSON string or object), read through `workflow` so large outputs are safe:
//   { "name": "Test 1",
//     "actual": <the flow's response>,
//     "expect": [ { "path": "word_count", "match": "numeric", "value": 11, "tolerance": 0 } ] }
// match: exact | numeric | contains | regex | exists

// Built from single characters so Lamatic's template substitution never touches them.
const OPEN = "{" + "{";

function getPath(value, path) {
  if (!path) return value;
  const parts = String(path).replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean);
  let cur = value;
  for (const p of parts) {
    if (cur && typeof cur === "string") { try { cur = JSON.parse(cur); } catch (e) { return undefined; } }
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[p];
  }
  return cur;
}

// A value that is only a variable path means the flow never filled it in.
function literalPath(text) {
  const t = String(text).trim();
  if (/^workflow\.[A-Za-z_]\w*\.output[\w.\[\]]*$/.test(t)) return true;
  return t.startsWith(OPEN) && /^\{\{\s*[A-Za-z_]\w*\.output[^}]*\}\}$/.test(t);
}

function findLeaks(value, path, out) {
  if (typeof value === "string") {
    if (literalPath(value)) out.push({ path: path || "(response)", value });
    else if (value.trim().startsWith("{") || value.trim().startsWith("[")) {
      try { findLeaks(JSON.parse(value), path, out); } catch (e) { /* plain text */ }
    }
  } else if (Array.isArray(value)) value.forEach((v, i) => findLeaks(v, path + "[" + i + "]", out));
  else if (value && typeof value === "object") {
    for (const k of Object.keys(value)) findLeaks(value[k], path ? path + "." + k : k, out);
  }
  return out;
}

function same(a, b) {
  if (typeof a === "string" && typeof b === "string") return a.trim() === b.trim();
  return JSON.stringify(a) === JSON.stringify(b);
}

function checkOne(actual, exp) {
  const got = getPath(actual, exp.path);
  const match = exp.match || "exact";
  const base = { path: exp.path || "(response)", match, expected: exp.value, actual: got };
  if (got === undefined || got === null || got === "") {
    if (match === "exists") return Object.assign(base, { pass: false, reason: "No value at this path." });
    return Object.assign(base, { pass: false, reason: "No value at this path." });
  }
  if (typeof got === "string" && literalPath(got)) {
    return Object.assign(base, { pass: false, rule: "FD-RUN-1", reason: "Returned the variable name instead of its value." });
  }
  let pass = false;
  let reason = "";
  if (match === "exists") pass = true;
  else if (match === "numeric") {
    const n = Number(got);
    const tol = Number(exp.tolerance || 0);
    if (Number.isNaN(n)) reason = "Not a number.";
    else pass = Math.abs(n - Number(exp.value)) <= tol;
  } else if (match === "contains") {
    pass = String(typeof got === "string" ? got : JSON.stringify(got)).toLowerCase().includes(String(exp.value).toLowerCase());
  } else if (match === "regex") {
    try { pass = new RegExp(String(exp.value), "i").test(String(got)); } catch (e) { reason = "Bad pattern: " + e.message; }
  } else pass = same(got, exp.value);
  if (!pass && !reason) reason = "Expected " + JSON.stringify(exp.value) + ", got " + JSON.stringify(got) + ".";
  return Object.assign(base, { pass, rule: pass ? undefined : "FD-RUN-2", reason: pass ? "" : reason });
}

function check(input) {
  let req = input;
  if (typeof req === "string") { try { req = JSON.parse(req); } catch (e) { req = null; } }
  if (!req || typeof req !== "object") {
    return { status: "unreadable", problems: ["`request` must be JSON with `actual` and `expect`."], verdicts: [], leaks: [] };
  }
  const expect = Array.isArray(req.expect) ? req.expect : [];
  const verdicts = expect.map((e) => checkOne(req.actual, e || {}));
  const leaks = findLeaks(req.actual, "", []);
  const failed = verdicts.some((v) => !v.pass) || leaks.length > 0;
  return {
    name: req.name || "",
    status: failed ? "fail" : "pass",
    summary: { checks: verdicts.length, passed: verdicts.filter((v) => v.pass).length, leaks: leaks.length },
    verdicts,
    leaks: leaks.map((l) => ({ rule: "FD-RUN-1", path: l.path, value: l.value, fix: "Map this field with double braces around the step's output in the response step." }))
  };
}

output = check(workflow.triggerNode_1.output.request);

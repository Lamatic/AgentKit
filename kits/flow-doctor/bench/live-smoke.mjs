// Live smoke: run Flow Doctor's deployed flows through the Lamatic API and compare each result with
// the offline harness, field for field. Never prints the API key.
// Usage (from kits/flow-doctor, after deploying both flows and filling apps/.env.local):
//   node bench/live-smoke.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const kitDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appsDir = path.join(kitDir, "apps");
const env = Object.fromEntries(
  fs.readFileSync(path.join(appsDir, ".env.local"), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const { Lamatic } = createRequire(path.resolve(appsDir, "package.json"))("lamatic");
const client = new Lamatic({ endpoint: env.LAMATIC_API_URL, projectId: env.LAMATIC_PROJECT_ID, apiKey: env.LAMATIC_API_KEY });
const { audit, check, kitEnvelope } = await import(pathToFileURL(path.join(kitDir, "tests", "harness.mjs")).href);

const canon = (v) => Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
  : v && typeof v === "object" ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}"
  : JSON.stringify(v);
const sha = (v) => crypto.createHash("sha256").update(canon(v)).digest("hex").slice(0, 16);
const asObject = (v) => (typeof v === "string" ? JSON.parse(v) : v);

async function live(flowId, inputs, field) {
  const started = Date.now();
  const res = await client.executeFlow(flowId, inputs);
  if (res?.status !== "success") throw new Error(`${res?.status}: ${String(res?.message).replaceAll(env.LAMATIC_API_KEY, "<key>")}`);
  return { value: asObject(res.result[field]), ms: Date.now() - started };
}

const cases = [
  { name: "audit · broken example", flow: env.FLOW_DOCTOR_AUDIT, field: "report",
    input: () => ({ flow: JSON.stringify(kitEnvelope(path.join(kitDir, "tests/fixtures/word-count-broken"), "word-count.ts")) }),
    offline: (i) => audit(JSON.parse(i.flow)) },
  { name: "audit · fixed example", flow: env.FLOW_DOCTOR_AUDIT, field: "report",
    input: () => ({ flow: JSON.stringify(kitEnvelope(path.join(kitDir, "tests/fixtures/word-count-fixed"), "word-count.ts")) }),
    offline: (i) => audit(JSON.parse(i.flow)) },
  { name: "audit · unreadable input", flow: env.FLOW_DOCTOR_AUDIT, field: "report",
    input: () => ({ flow: "hello world" }),
    offline: (i) => audit(i.flow) },
  { name: "check · literal-path leak", flow: env.FLOW_DOCTOR_CHECK, field: "result",
    input: () => ({ request: JSON.stringify({ name: "word count", actual: { word_count: "workflow.codeNode_1.output.word_count", char_count: 50 },
      expect: [{ path: "word_count", match: "numeric", value: 11 }, { path: "char_count", match: "numeric", value: 50 }] }) }),
    offline: (i) => check(i.request) },
];

let failures = 0;
for (const c of cases) {
  const input = c.input();
  const expected = c.offline(input);
  try {
    const { value, ms } = await live(c.flow, input, c.field);
    const same = sha(value) === sha(expected);
    if (!same) failures++;
    const brief = value.summary ? JSON.stringify(value.summary) : "";
    console.log(`${same ? "MATCH " : "DIFFER"}  ${c.name.padEnd(28)} ${String(ms).padStart(5)} ms  status=${value.status}  ${brief}  live=${sha(value)} offline=${sha(expected)}`);
  } catch (e) {
    failures++;
    console.log(`ERROR   ${c.name.padEnd(28)} ${e.message.slice(0, 200)}`);
  }
}
process.exit(failures ? 1 : 0);

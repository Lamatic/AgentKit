// Runs the Flow Doctor audit over every kit in an AgentKit checkout and prints totals.
// Usage: node bench/scan-kits.mjs [kitsDir] [--csv out.csv]
//   kitsDir defaults to the folder that contains this kit. Totals only by default; --csv writes
//   one row per finding for review.
import fs from "node:fs";
import path from "node:path";
import { runScript, kitEnvelope, kitFlows, SCRIPTS, KIT_DIR } from "../tests/harness.mjs";

const args = process.argv.slice(2);
const csvAt = args.indexOf("--csv");
const csvPath = csvAt >= 0 ? args[csvAt + 1] : null;
const kitsDir = path.resolve(args.find((a, i) => !a.startsWith("--") && i !== csvAt + 1) || path.dirname(KIT_DIR));

const totals = { kits: 0, flows: 0, unreadable: 0, failing: 0, flowsWithFindings: 0, kitsWithFindings: 0 };
const byRule = {};
const rows = [];
const problems = [];

for (const kit of fs.readdirSync(kitsDir).sort()) {
  const kitDir = path.join(kitsDir, kit);
  if (!fs.statSync(kitDir).isDirectory()) continue;
  const flows = kitFlows(kitDir);
  if (!flows.length) continue;
  totals.kits++;
  let kitHas = false;
  for (const flow of flows) {
    totals.flows++;
    const r = runScript(SCRIPTS.audit, { flow: kitEnvelope(kitDir, flow) });
    if (r.status === "unreadable") { totals.unreadable++; problems.push(`${kit}/${flow}: ${r.problems.join("; ")}`); continue; }
    if (r.status === "fail") totals.failing++;
    if (r.findings.length) { totals.flowsWithFindings++; kitHas = true; }
    for (const f of r.findings) {
      byRule[f.rule] = (byRule[f.rule] || 0) + 1;
      rows.push([kit, flow, f.rule, f.severity, f.where, f.found, f.fix]);
    }
  }
  if (kitHas) totals.kitsWithFindings++;
}

console.log(`parsed ${totals.flows - totals.unreadable}/${totals.flows} flows in ${totals.kits} kits`);
console.log(`flows with an error: ${totals.failing} · flows with any finding: ${totals.flowsWithFindings} · kits with any finding: ${totals.kitsWithFindings}`);
console.log("findings by rule:", JSON.stringify(Object.fromEntries(Object.entries(byRule).sort())));
for (const p of problems) console.log("unreadable:", p);

if (csvPath) {
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [["kit", "flow", "rule", "severity", "where", "found", "fix"], ...rows].map((r) => r.map(esc).join(","));
  fs.writeFileSync(csvPath, lines.join("\n") + "\n");
  console.log(`wrote ${rows.length} rows to ${csvPath}`);
}
process.exit(totals.unreadable ? 1 : 0);

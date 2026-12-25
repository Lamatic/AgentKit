import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { allowRequest, checkInput, findDrops, fixSeparators, unverifiedNumbers } from "../lib/analysis.mjs";

test("input checks", () => {
  assert.equal(checkInput("why", "2026-03", "2026-02"), null);
  assert.ok(checkInput("why", "abc", "2026-02"));
  assert.ok(checkInput("", "2026-03", "2026-02"));
});

test("invented figures are flagged", () => {
  const evidence = [{ label: "x", before: 236987, after: 29425, change: -207562 }];
  assert.deepEqual(unverifiedNumbers("Fell from 237,000 to 29,425 in 2026.", evidence), []);
  assert.deepEqual(unverifiedNumbers("Fell from 250,000.", evidence), ["250,000"]);
});

test("drops and rate limit", () => {
  const drops = findDrops([{ month: "2026-01", revenue: 100 }, { month: "2026-02", revenue: 80 }, { month: "2026-04", revenue: 10 }]);
  assert.deepEqual(drops.map((d) => d.month), ["2026-02"]);
  assert.equal(allowRequest(0, 1), true);
  assert.equal(allowRequest(1, 1), false);
});

// Runs the flow's own ranking script with sample rows in place of the node outputs.
const dir = new URL("../../scripts/", import.meta.url);
const script = fs.readdirSync(dir).map((f) => fs.readFileSync(new URL(f, dir), "utf8")).find((s) => s.includes("percentOfDrop"));

test("ranking picks the discount, and reports no data", () => {
  assert.ok(script, "ranking script not found");
  const rank = (segments, products, regions) => {
    const values = [segments, products, regions].map((v) => JSON.stringify(v));
    let i = 0;
    const body = script.replace(/\{\{[^}]+\}\}/g, () => values[i++]);
    return new Function(`let output;\n${body}\nreturn output;`)();
  };
  const money = (current_rev, previous_rev) => ({ current_rev, previous_rev });
  const found = rank([money(80, 90)], [{ product_name: "Desk", ...money(60, 100), current_discount: "0.35", previous_discount: "0" }], [money(900, 960)]);
  assert.equal(found.findings.cause.type, "discount");
  assert.equal(rank([], [], [money(null, null)]).findings.status, "no_data");
  assert.equal(rank([money(0, 100)], [], [money(0, 100)]).findings.status, "drop");
});

test("edge cases from review", () => {
  const evidence = [{ before: 236987, after: 29425, change: -207562, percentOfDrop: 99, discountBefore: 0, discountAfter: 0.35 }];
  assert.deepEqual(unverifiedNumbers("In March 2026 it was 99% of the drop, discount 35%.", evidence), []);
  assert.deepEqual(unverifiedNumbers("Up 9,900% and 3%, fell by 2030.", evidence), ["9,900%", "3%", "2030"]);
  assert.equal(fixSeparators("2.017.000 at 35.000%"), "2,017,000 at 35.000%");
});

test("discount signs matter", () => {
  const evidence = [{ before: 100, after: 80, change: -20, discountBefore: -0.1, discountAfter: 0.35 }];
  assert.deepEqual(unverifiedNumbers("Discount went from -10% to 35%.", evidence), []);
  assert.deepEqual(unverifiedNumbers("Discount went from 10% to 35%.", evidence), ["10%"]);
});

import { hasFigures } from "../lib/analysis.mjs";
test("dates are not figures", () => {
  assert.equal(hasFigures("Revenue did not drop in March 2026."), false);
  assert.equal(hasFigures("It fell by 2,030."), true);
});

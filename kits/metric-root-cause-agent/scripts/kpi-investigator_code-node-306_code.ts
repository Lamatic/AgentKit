const segments = {{postgresNode_416.output.queryResult}};
const products = {{postgresNode_118.output.queryResult}};
const regions = {{postgresNode_974.output.queryResult}};

const n = (v) => Number(v || 0);
const row = (label, r) => ({
  label,
  before: n(r.previous_rev),
  after: n(r.current_rev),
  change: n(r.current_rev) - n(r.previous_rev),
});

const before = regions.reduce((s, r) => s + n(r.previous_rev), 0);
const after = regions.reduce((s, r) => s + n(r.current_rev), 0);
const total = after - before;

const seg = segments
  .map((r) => row(`${r.region_name}, ${r.category}, ${r.channel}`, r))
  .sort((a, b) => a.change - b.change)[0];

const disc = products
  .filter((p) => n(p.current_discount) - n(p.previous_discount) >= 0.05)
  .map((p) => ({
    ...row(`${p.product_name} (discount)`, p),
    discountBefore: n(p.previous_discount),
    discountAfter: n(p.current_discount),
    unitsBefore: n(p.previous_units),
    unitsAfter: n(p.current_units),
  }))
  .sort((a, b) => a.change - b.change)[0];

const has = (key) => regions.some((r) => r[key] != null && r[key] !== "");
let status = "drop";
if (!has("previous_rev") || !has("current_rev")) status = "no_data";
else if (total >= 0) status = "no_drop";

let cause = null;
if (status === "drop") {
  if (disc && seg && disc.change < seg.change) cause = { type: "discount", ...disc };
  else if (seg && seg.change < 0) cause = { type: "segment", ...seg };
}
if (cause) cause.percentOfDrop = Math.round((cause.change / total) * 100);

const evidence = status === "no_data" ? [] : [
  { label: "All revenue", before, after, change: total },
  ...regions.map((r) => row(`${r.region_name} region`, r)).sort((a, b) => a.change - b.change),
  ...(cause ? [cause] : []),
];

// Give the AI ready-formatted text so it only has to copy the figures.
const fmt = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const text = (o) => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [
  k,
  typeof v !== "number" ? v
    : k.startsWith("discount") ? `${Math.round(v * 100)}%`
    : k === "percentOfDrop" ? `${v}%`
    : fmt(v),
]));

output = { findings: { status, total: text({ before, after, change: total }), cause: text(cause) }, evidence };
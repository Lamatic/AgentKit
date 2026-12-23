// Code Node: Evidence Lock
//
// The model only proposes. This node decides what the shop is told:
//   - a decision counts only if it names a candidate that code retrieved for
//     that item, and its evidence quote is found word for word in that recall;
//   - "recalled" needs an exact identifier (UPC or model) found by code AND a
//     verified "same_product" decision from the model;
//   - anything the model skipped, mangled or could not support becomes
//     "check", never "clear". The node fails closed.

const found = {{codeNode_788.output}};
const judged = {{InstructorLLMNode_848.output}};

const norm = s => String(s == null ? "" : s).toLowerCase()
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
  .replace(/\s+/g, " ").trim();

const parse = v => {
  if (v == null) return null;
  if (typeof v === "string") { try { return JSON.parse(v); } catch (e) { return null; } }
  return v;
};

const f = parse(found) || {};
const j = parse(judged) || {};
const decisions = Array.isArray(j.decisions) ? j.decisions : [];
const results = Array.isArray(f.results) ? f.results : [];

// Index the model's decisions by candidate.
const byCandidate = new Map();
for (const d of decisions) {
  if (d && d.candidateId && !byCandidate.has(String(d.candidateId))) byCandidate.set(String(d.candidateId), d);
}

const VERDICTS = new Set(["same_product", "different_product", "unclear"]);
const RANK = { recalled: 3, check: 2, clear: 1 };

function lockCandidate(itemId, c) {
  const d = byCandidate.get(c.candidateId);
  const source = norm([c.title, (c.products || []).join(" "), c.description].join(" "));
  const identifier = (c.signals || []).some(s => s === "upc" || s === "model");
  const audit = [];

  let verdict = "unclear";
  let quote = "";
  let reason = "";
  if (!d) audit.push("model gave no decision");
  else if (String(d.itemId) !== String(itemId)) audit.push("decision named the wrong item");
  else if (!VERDICTS.has(d.verdict)) audit.push("unknown verdict");
  else {
    quote = String(d.evidence || "").trim();
    reason = String(d.reason || "").trim();
    if (quote.length < 8 || !source.includes(norm(quote))) audit.push("evidence quote not found in the recall");
    else verdict = d.verdict;
  }

  let status;
  if (verdict === "same_product" && identifier) status = "recalled";
  else if (verdict === "different_product" && !identifier) status = "clear";
  else status = "check";
  if (verdict === "different_product" && identifier) audit.push("model said different product, but an identifier matched");
  if (verdict === "same_product" && !identifier) audit.push("no UPC or model match; a person must confirm");

  return {
    status,
    recallNumber: c.recallNumber,
    recallDate: c.recallDate,
    title: c.title,
    url: c.url,
    hazard: c.hazard,
    remedy: c.remedy,
    signals: c.signals,
    modelVerdict: verdict,
    evidence: verdict === "unclear" ? "" : quote,
    reason,
    audit
  };
}

const items = results.map(r => {
  const locked = (r.candidates || []).map(c => lockCandidate(r.item.id, c));
  locked.sort((a, b) => RANK[b.status] - RANK[a.status]);
  const top = locked[0];
  let status = f.error ? "not_checked" : top ? top.status : "clear";
  return {
    itemId: r.item.id,
    name: r.item.name,
    brand: r.item.brand,
    model: r.item.model,
    upc: r.item.upc,
    status,
    match: top && top.status !== "clear" ? top : null,
    ruledOut: locked.filter(x => x.status === "clear").map(x => ({ recallNumber: x.recallNumber, title: x.title, reason: x.reason })),
    otherCandidates: locked.slice(1).filter(x => x.status !== "clear")
  };
});

const count = s => items.filter(i => i.status === s).length;

output = {
  summary: {
    checked: items.length,
    recalled: count("recalled"),
    check: count("check"),
    clear: count("clear"),
    notChecked: count("not_checked"),
    recallsScanned: f.recallsScanned || 0,
    recallsSince: f.since || "",
    truncated: !!f.truncated,
    error: f.error || ""
  },
  items,
  source: "U.S. Consumer Product Safety Commission Recalls API (saferproducts.gov)",
  disclaimer: "A 'clear' result means no matching recall was found in the period searched, not that a product is safe. Always confirm against the official notice."
};

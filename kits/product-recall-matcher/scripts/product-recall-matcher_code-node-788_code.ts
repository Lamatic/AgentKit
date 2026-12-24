// Code Node: Find Candidate Recalls
//
// Deterministic retrieval. Parses the stock list, downloads recent recalls
// from the U.S. CPSC Recalls API once, and scores every recall against every
// item. No model is involved here, so the candidate list is reproducible.
//
// Match signals (strongest first):
//   upc   - the item's UPC appears in the recall's UPC list (exact identifier)
//   model - the item's model/SKU appears in the recall text (exact identifier)
//   brand - the brand appears in the recall title or firm lists
//   type  - product-type words overlap with the recalled product names
// A recall becomes a candidate only with an identifier match, or with a
// brand match plus a product-type overlap. Brand or type alone is too weak.
// Lists with no brand column need two shared product words instead.

const input = {{triggerNode_1.output}};

const MAX_ITEMS = 50;
const MAX_CANDIDATES = 3;
const API = "https://www.saferproducts.gov/RestWebServices/Recall?format=json";

const STOP = new Set([
  "the", "and", "for", "with", "of", "in", "on", "to", "a", "an", "by", "set",
  "pack", "new", "kids", "kid", "baby", "inch", "in.", "pcs", "pc", "size",
  "black", "white", "blue", "red", "pink", "green", "grey", "gray", "small",
  "medium", "large", "model", "item", "product", "products", "brand", "sold"
]);

const norm = s => String(s == null ? "" : s).toLowerCase().replace(/\s+/g, " ").trim();
const digits = s => String(s == null ? "" : s).replace(/\D/g, "");
const ident = s => String(s == null ? "" : s).toUpperCase().replace(/[^A-Z0-9]/g, "");
const words = s => norm(s).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w));

// Simple singular form so "strollers" matches "stroller".
const stem = w => w.length > 4 && w.endsWith("es") && /(ch|sh|x|ss)es$/.test(w)
  ? w.slice(0, -2)
  : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;

// ---- 1. Parse the stock list -------------------------------------------------
// Accepts a CSV with a header row (name, brand, model, upc) or one item per line.
function splitCsvLine(line) {
  const out = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted;
    } else if (ch === "," && !quoted) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function parseItems(raw) {
  const text = String(raw == null ? "" : raw).replace(/\r/g, "").trim();
  if (!text) return [];
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const header = splitCsvLine(lines[0]).map(h => norm(h));
  const col = names => header.findIndex(h => names.includes(h));
  const iName = col(["name", "product", "product name", "item", "title", "description"]);
  const hasHeader = iName >= 0;
  if (!hasHeader) {
    return lines.map((l, i) => ({ id: "item-" + (i + 1), name: l, brand: "", model: "", upc: "" }));
  }
  const iBrand = col(["brand", "manufacturer", "maker", "vendor"]);
  const iModel = col(["model", "model number", "sku", "mpn", "item number", "style"]);
  const iUpc = col(["upc", "barcode", "gtin", "ean"]);
  return lines.slice(1).map((l, i) => {
    const c = splitCsvLine(l);
    return {
      id: "item-" + (i + 1),
      name: c[iName] || "",
      brand: iBrand >= 0 ? c[iBrand] || "" : "",
      model: iModel >= 0 ? c[iModel] || "" : "",
      upc: iUpc >= 0 ? c[iUpc] || "" : ""
    };
  }).filter(it => it.name || it.model || it.upc);
}

// ---- 2. Download recent recalls once ----------------------------------------
function startDate(years) {
  const y = Math.min(Math.max(parseInt(years, 10) || 3, 1), 10);
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - y);
  return d.toISOString().slice(0, 10);
}

// The API returns at most 1,000 recalls per request, so ask for one calendar
// year at a time (each year has well under 1,000) and merge the results.
// The Lamatic code runtime has no AbortSignal or setTimeout, so the node's own
// time limit is the timeout.
async function loadYear(start, end) {
  const res = await fetch(API + "&RecallDateStart=" + start + "&RecallDateEnd=" + end);
  if (!res.ok) throw new Error("CPSC API returned HTTP " + res.status);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error("CPSC API returned an unexpected payload");
  return data;
}

async function loadRecalls(since) {
  const today = new Date().toISOString().slice(0, 10);
  const ranges = [];
  for (let y = Number(since.slice(0, 4)); y <= Number(today.slice(0, 4)); y++) {
    const start = y === Number(since.slice(0, 4)) ? since : y + "-01-01";
    const end = y === Number(today.slice(0, 4)) ? today : y + "-12-31";
    ranges.push([start, end]);
  }
  const years = await Promise.all(ranges.map(([s, e]) => loadYear(s, e)));
  const seen = new Set();
  return [].concat(...years).filter(r => {
    const key = String(r.RecallNumber || r.RecallID);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const names = list => (Array.isArray(list) ? list : []).map(x => x && x.Name).filter(Boolean);

function indexRecall(r) {
  const productNames = names(r.Products);
  const firms = [].concat(names(r.Manufacturers), names(r.Importers), names(r.Distributors), names(r.Retailers));
  const models = (Array.isArray(r.Products) ? r.Products : []).map(p => p && p.Model).filter(Boolean);
  const upcs = (Array.isArray(r.ProductUPCs) ? r.ProductUPCs : [])
    .map(u => digits(u && (u.UPC || u.Upc || u.Value || u)))
    .filter(u => u.length >= 8);
  const hazards = names(r.Hazards);
  const remedies = names(r.Remedies);
  const fullText = [r.Title, productNames.join(" "), models.join(" "), r.Description, firms.join(" ")].join(" ");
  return {
    recallNumber: String(r.RecallNumber || ""),
    recallDate: String(r.RecallDate || "").slice(0, 10),
    title: String(r.Title || ""),
    url: String(r.URL || ""),
    products: productNames,
    firms,
    hazard: hazards.join(" "),
    remedy: remedies.join(" "),
    description: String(r.Description || ""),
    upcs,
    titleNorm: norm(r.Title),
    firmNorm: norm(firms.join(" | ")),
    // Product-type words come from the product names and the part of the title
    // before "Recall", so words like "risk", "injury" or "fire" never match.
    typeWords: new Set(words(String(r.Title || "").split(/\brecall/i)[0] + " " + productNames.join(" ")).map(stem)),
    identSet: identTokens(fullText)
  };
}

// ---- 3. Score each recall against each item ---------------------------------
function brandHit(brand, rec) {
  const b = norm(brand);
  if (b.length < 3) return false;
  const re = new RegExp("(^|[^a-z0-9])" + b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9]|$)");
  return re.test(rec.titleNorm) || re.test(rec.firmNorm);
}

// Sizes and quantities such as 52-Inch, 60W or 12oz look like codes but are not.
const MEASURE = /^\d+(\.\d+)?(INCH|INCHES|IN|FT|FEET|CM|MM|M|W|WATT|V|VOLT|OZ|LB|LBS|KG|G|ML|L|QT|GAL|PC|PCS|PK|PACK|CT|COUNT|GB|TB|MAH|HP|X\d+)$/;

function modelTokens(item) {
  // The model field, plus code-like tokens in the name: letters and digits mixed, 4+ chars.
  const fromName = (item.name.match(/[A-Za-z0-9][A-Za-z0-9-]*\d[A-Za-z0-9-]*/g) || [])
    .filter(t => /[A-Za-z]/.test(t));
  return [item.model].concat(fromName)
    .map(ident)
    .filter(t => t.length >= 4 && !MEASURE.test(t));
}

// Whole tokens only, so a model code never matches inside a longer word.
const identTokens = text => new Set(
  String(text || "").split(/[\s,;:()\[\]/"]+/).map(ident).filter(t => t.length >= 4)
);

function scoreItem(item, recalls) {
  const upc = digits(item.upc);
  const models = modelTokens(item);
  const typeWords = words(item.name).map(stem).filter(w => !norm(item.brand).split(" ").includes(w));
  const out = [];
  for (const rec of recalls) {
    const signals = [];
    if (upc.length >= 8 && rec.upcs.some(u => u === upc || u.endsWith(upc) || upc.endsWith(u))) signals.push("upc");
    const model = models.find(m => rec.identSet.has(m));
    if (model) signals.push("model");
    const brand = item.brand ? brandHit(item.brand, rec) : false;
    if (brand) signals.push("brand");
    const overlap = typeWords.filter(w => rec.typeWords.has(w));
    if (overlap.length) signals.push("type");
    const identifier = signals.includes("upc") || signals.includes("model");
    // Without a brand column, the brand is usually inside the name, so ask for
    // at least two shared words instead of a brand hit.
    const eligible = identifier
      || (brand && overlap.length > 0)
      || (!item.brand && overlap.length >= 2);
    if (!eligible) continue;
    const score = (signals.includes("upc") ? 100 : 0) + (model ? 60 : 0) + (brand ? 25 : 0) + overlap.length * 8;
    out.push({ rec, signals, matchedModel: model || "", overlap, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, MAX_CANDIDATES);
}

// ---- 4. Run ------------------------------------------------------------------
const allItems = parseItems(input.items);
const items = allItems.slice(0, MAX_ITEMS);
const since = startDate(input.lookbackYears);
let recalls = [];
let error = "";
try {
  recalls = (await loadRecalls(since)).map(indexRecall);
} catch (e) {
  error = String((e && e.message) || e);
}

const results = items.map(item => {
  const cands = error ? [] : scoreItem(item, recalls);
  return {
    item,
    candidates: cands.map((c, k) => ({
      candidateId: item.id + "-c" + (k + 1),
      recallNumber: c.rec.recallNumber,
      recallDate: c.rec.recallDate,
      title: c.rec.title,
      url: c.rec.url,
      products: c.rec.products,
      firms: c.rec.firms.slice(0, 6),
      hazard: c.rec.hazard,
      remedy: c.rec.remedy,
      description: c.rec.description.slice(0, 1200),
      signals: c.signals,
      matchedModel: c.matchedModel,
      matchedTypeWords: c.overlap
    }))
  };
});

const toJudge = results.filter(r => r.candidates.length > 0);

output = {
  since,
  recallsScanned: recalls.length,
  itemsReceived: allItems.length,
  itemsChecked: items.length,
  truncated: allItems.length > MAX_ITEMS,
  error,
  results,
  judgeInput: JSON.stringify(toJudge.map(r => ({
    itemId: r.item.id,
    item: r.item,
    candidates: r.candidates.map(c => ({
      candidateId: c.candidateId,
      recallNumber: c.recallNumber,
      title: c.title,
      products: c.products,
      firms: c.firms,
      description: c.description,
      signals: c.signals
    }))
  })))
};

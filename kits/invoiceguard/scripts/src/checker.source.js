/*! InvoiceGuard — deterministic checker (Lamatic code node).
 * The extractor LLM only copies values out of the three documents. This file does
 * every calculation: 3-way match (PO vs invoice vs goods receipt), line maths,
 * GST checks (GSTIN checksum, CGST+SGST vs IGST, rate x value), and totals.
 * It also refuses to use any number the extractor could not point to in the
 * original text, so a hallucinated value becomes a "could not verify" finding
 * instead of a wrong answer.
 */
"use strict";

var TOL = 1; // rupees. Rounding differences up to Re 1 are ignored.
var GST_RATES = [0, 0.1, 0.25, 1.5, 3, 5, 12, 18, 28, 40];
var STATES = {"01":"Jammu and Kashmir","02":"Himachal Pradesh","03":"Punjab","04":"Chandigarh","05":"Uttarakhand","06":"Haryana","07":"Delhi","08":"Rajasthan","09":"Uttar Pradesh","10":"Bihar","11":"Sikkim","12":"Arunachal Pradesh","13":"Nagaland","14":"Manipur","15":"Mizoram","16":"Tripura","17":"Meghalaya","18":"Assam","19":"West Bengal","20":"Jharkhand","21":"Odisha","22":"Chhattisgarh","23":"Madhya Pradesh","24":"Gujarat","26":"Dadra and Nagar Haveli and Daman and Diu","27":"Maharashtra","29":"Karnataka","30":"Goa","31":"Lakshadweep","32":"Kerala","33":"Tamil Nadu","34":"Puducherry","35":"Andaman and Nicobar Islands","36":"Telangana","37":"Andhra Pradesh","38":"Ladakh","97":"Other Territory"};
var GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
var CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Parse "1,23,456.50", "Rs. 40,000", "₹ 5000/-" into a number. null if not a number. */
function num(v) {
  if (typeof v === "number") return isFinite(v) ? v : null;
  if (v == null) return null;
  var s = String(v).replace(/(rs\.?|inr|₹|\/-)/gi, "").replace(/,/g, "").trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return parseFloat(s);
}
function r2(x) { return Math.round(x * 100) / 100; }
/** Indian-style rupee string, e.g. 1453760 -> "₹14,53,760". */
function inr(x) { var n = r2(x); var neg = n < 0; n = Math.abs(n); var p = n.toFixed(2).split("."), d = p[0];
  var last3 = d.slice(-3), rest = d.slice(0, -3); if (rest) last3 = "," + last3;
  var out = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + last3 + (p[1] !== "00" ? "." + p[1] : "");
  return (neg ? "-" : "") + "\u20b9" + out; }
function norm(s) { return String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }

/** True when the number is written somewhere in the source text (any Indian/Western comma style). */
function seenIn(text, value) {
  if (value == null) return false;
  // Pull every complete number out of the text (commas dropped, sign and decimals kept)
  // and compare values, so 12 does not match "12.5" and 123 does not match "-123".
  var tokens = String(text || "").replace(/(\d),(?=\d)/g, "$1").match(/-?\d+(?:\.\d+)?/g) || [];
  for (var i = 0; i < tokens.length; i++) {
    if (Math.abs(parseFloat(tokens[i]) - value) < 1e-9) return true;
  }
  return false;
}

/** Validate a GSTIN: format, state code and the mod-36 check character. */
function checkGstin(g) {
  var s = String(g || "").toUpperCase().replace(/\s/g, "");
  if (!s) return { ok: false, reason: "missing" };
  if (!GSTIN_RE.test(s)) return { ok: false, reason: "format", value: s };
  if (!STATES[s.slice(0, 2)]) return { ok: false, reason: "state_code", value: s };
  var sum = 0;
  for (var i = 0; i < 14; i++) {
    var p = CHARS.indexOf(s[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  var check = CHARS[(36 - (sum % 36)) % 36];
  if (check !== s[14]) return { ok: false, reason: "checksum", value: s, expected: check };
  return { ok: true, value: s, state: s.slice(0, 2), stateName: STATES[s.slice(0, 2)] };
}

/** Find the best-matching line in a list: same HSN first, else most shared words. */
function findLine(item, list, used) {
  var best = -1, bestScore = 0;
  var desc = norm(item.description);
  var words = desc.split(" ").filter(function (w) { return w.length > 0; });
  for (var i = 0; i < list.length; i++) {
    if (used[i]) continue;
    var o = list[i], score = 0;
    if (desc && norm(o.description) === desc) score += 100;
    if (item.hsn && o.hsn && String(item.hsn).trim() === String(o.hsn).trim()) score += 5;
    var ow = " " + norm(o.description) + " ";
    words.forEach(function (w) { if (ow.indexOf(" " + w + " ") !== -1) score += 1; });
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return bestScore >= 2 ? best : -1;
}

function audit(data, texts) {
  var findings = [];
  var add = function (severity, code, line, message, extra) {
    var f = { severity: severity, code: code, line: line, message: message };
    if (extra) Object.keys(extra).forEach(function (k) { f[k] = extra[k]; });
    findings.push(f);
  };
  var po = data.po || {}, inv = data.invoice || {}, grn = data.grn || {};
  var poLines = po.lines || [], invLines = inv.lines || [], grnLines = grn.lines || [];

  // --- verify every number the extractor gave us actually appears in its document
  var unverified = 0;
  function v(value, text, label) {
    var n = num(value);
    if (n == null) return null;
    if (!seenIn(text, n)) { unverified++; add("review", "UNVERIFIED_VALUE", label, "Could not find " + n + " in the original document, so it was not used."); return null; }
    return n;
  }

  // --- GST identity checks on the invoice
  var seller = checkGstin(inv.seller_gstin), buyer = checkGstin(inv.buyer_gstin || po.buyer_gstin);
  [["Seller", seller], ["Buyer", buyer]].forEach(function (p) {
    var who = p[0], r = p[1];
    if (r.ok) return;
    var msg = r.reason === "missing" ? who + " GSTIN is missing on the invoice."
      : r.reason === "checksum" ? who + " GSTIN " + r.value + " fails the checksum (last character should be " + r.expected + "). Likely a typo or a fake number."
      : r.reason === "state_code" ? who + " GSTIN " + r.value + " has an unknown state code."
      : who + " GSTIN " + r.value + " is not in the valid 15-character format.";
    add(r.reason === "missing" ? "review" : "hold", "GSTIN_" + r.reason.toUpperCase(), null, msg);
  });
  var interState = (seller.ok && buyer.ok) ? seller.state !== buyer.state : null;

  // --- invoice number / date
  if (!inv.invoice_number) add("review", "NO_INVOICE_NUMBER", null, "Invoice number not found.");
  if (po.po_number && inv.po_reference && norm(po.po_number) !== norm(inv.po_reference))
    add("hold", "PO_REFERENCE_MISMATCH", null, "Invoice quotes PO " + inv.po_reference + " but the PO uploaded is " + po.po_number + ".");

  // --- line by line 3-way match
  var usedPo = {}, usedGrn = {}, lines = [];
  var taxableSum = 0, cgstSum = 0, sgstSum = 0, igstSum = 0, overbilled = 0, atRiskTax = 0, notOnPo = 0, wrongType = [];

  if (!invLines.length) add("review", "NO_LINES", null, "No line items could be read from the invoice, so nothing was checked.");
  if (!poLines.length) add("review", "NO_PO_LINES", null, "No line items could be read from the purchase order.");
  var blank = function (x) { return x == null || String(x).trim() === ""; };

  invLines.forEach(function (il, idx) {
    var label = idx + 1;
    ["quantity", "rate", "amount"].forEach(function (f) {
      if (num(il[f]) == null) add("review", "MISSING_VALUE", label, "The invoice line has no readable " + f + ", so it could not be fully checked.");
    });
    // Tax columns may be blank (not printed), but a printed value must be a number.
    ["gst_rate", "cgst", "sgst", "igst"].forEach(function (f) {
      if (!blank(il[f]) && num(il[f]) == null) add("review", "MISSING_VALUE", label, "The invoice line's " + f + " could not be read, so GST could not be fully checked.");
    });
    var qty = v(il.quantity, texts.invoice, label), rate = v(il.rate, texts.invoice, label);
    var amount = v(il.amount, texts.invoice, label), gstRate = v(il.gst_rate, texts.invoice, label);
    // Tax columns: blank means "not printed", 0 is a real printed value.
    var cg = blank(il.cgst) ? null : v(il.cgst, texts.invoice, label);
    var sg = blank(il.sgst) ? null : v(il.sgst, texts.invoice, label);
    var ig = blank(il.igst) ? null : v(il.igst, texts.invoice, label);
    var hasSplit = cg != null || sg != null, hasIg = ig != null, charged = (cg || 0) + (sg || 0) + (ig || 0);
    var lineTaxable = amount != null ? amount : (qty != null && rate != null ? qty * rate : null);
    // Tax to hold on part of this line: share of the tax actually charged, else the printed rate.
    var taxOn = function (x) { return (hasSplit || hasIg) ? (lineTaxable > 0 ? x * charged / lineTaxable : 0) : x * (gstRate || 0) / 100; };
    var pi = findLine(il, poLines, usedPo), gi = findLine(il, grnLines, usedGrn);
    if (pi >= 0) usedPo[pi] = true;
    if (gi >= 0) usedGrn[gi] = true;
    var pl = pi >= 0 ? poLines[pi] : null, gl = gi >= 0 ? grnLines[gi] : null;
    var poQty = pl ? v(pl.quantity, texts.po, label) : null, poRate = pl ? v(pl.rate, texts.po, label) : null;
    var rcvQty = gl ? v(gl.quantity_received != null ? gl.quantity_received : gl.quantity, texts.grn, label) : null;
    var row = { line: label, description: il.description, hsn: il.hsn || null, invoice_qty: qty, po_qty: poQty, received_qty: rcvQty, invoice_rate: rate, po_rate: poRate, status: "ok" };

    if (!pl) { add("hold", "NOT_ON_PO", label, "\"" + il.description + "\" is billed but is not on the purchase order."); row.status = "not on PO";
      if (amount != null) { notOnPo += amount; atRiskTax += taxOn(amount); } }
    if (!il.hsn) add("review", "HSN_MISSING", label, "HSN/SAC code missing for \"" + il.description + "\".");

    if (qty != null && poQty != null && qty > poQty)
      add("hold", "QTY_OVER_PO", label, "Billed " + qty + " but only " + poQty + " were ordered.", { excess_qty: qty - poQty });
    if (qty != null && rcvQty != null && qty > rcvQty)
      add("hold", "QTY_OVER_RECEIVED", label, "Billed " + qty + " but only " + rcvQty + " were received.", { excess_qty: qty - rcvQty });
    if (pl && !gl) add("review", "NOT_RECEIVED", label, "No goods receipt entry found for \"" + il.description + "\".");
    if (rate != null && poRate != null && rate - poRate > 0.005)
      add("hold", "RATE_ABOVE_PO", label, "Rate is " + inr(rate) + " but the PO agreed " + inr(poRate) + ".", { diff_per_unit: r2(rate - poRate) });

    var payableQty = [qty, poQty, rcvQty].filter(function (x) { return x != null; });
    payableQty = payableQty.length ? Math.min.apply(null, payableQty) : null;
    var fairRate = (rate != null && poRate != null) ? Math.min(rate, poRate) : rate;
    if (qty != null && rate != null && amount != null && Math.abs(qty * rate - amount) > TOL)
      add("hold", "LINE_MATH", label, qty + " x " + inr(rate) + " = " + inr(qty * rate) + ", but the invoice line says " + inr(amount) + ".");
    if (pl && lineTaxable != null && payableQty != null && fairRate != null) {
      var fair = payableQty * fairRate;
      if (lineTaxable - fair > TOL) { var ob = lineTaxable - fair; overbilled += ob; atRiskTax += taxOn(ob); row.status = "overbilled"; row.overbilled_by = r2(ob); }
    }

    // GST on the line
    if (gstRate != null && GST_RATES.indexOf(gstRate) === -1) add("hold", "GST_RATE_INVALID", label, gstRate + "% is not a valid GST slab.");
    if (interState === true && hasSplit && ((cg || 0) + (sg || 0)) > 0) wrongType.push(label);
    if (interState === false && hasIg && ig > 0) wrongType.push(label);
    if (gstRate != null && lineTaxable != null && (hasSplit || hasIg)) {
      var expTax = lineTaxable * gstRate / 100;
      if (Math.abs(charged - expTax) > TOL)
        add("hold", "GST_AMOUNT", label, "GST at " + gstRate + "% on " + inr(lineTaxable) + " should be " + inr(expTax) + ", invoice charges " + inr(charged) + ".");
    }
    if ((cg || 0) + (sg || 0) > 0 && (cg == null || sg == null || Math.abs(cg - sg) > TOL))
      add("hold", "CGST_SGST_UNEQUAL", label, "CGST and SGST should both be charged, in equal halves.");
    if (lineTaxable != null) taxableSum += lineTaxable;
    cgstSum += cg || 0; sgstSum += sg || 0; igstSum += ig || 0;
    lines.push(row);
  });

  if (wrongType.length) add("hold", "WRONG_TAX_TYPE", null, interState
    ? "Seller (" + seller.stateName + ") and buyer (" + buyer.stateName + ") are in different states, so this is inter-state supply and IGST should be charged. The invoice charges CGST+SGST instead (lines " + wrongType.join(", ") + "). Input tax credit can get stuck until the vendor issues a corrected invoice."
    : "Seller and buyer are both in " + seller.stateName + ", so CGST+SGST should be charged, not IGST (lines " + wrongType.join(", ") + ").");

  poLines.forEach(function (pl, i) { if (!usedPo[i]) add("info", "PO_LINE_NOT_BILLED", null, "\"" + pl.description + "\" is on the PO but not on this invoice (maybe a later invoice)."); });

  // --- totals
  if (num(inv.grand_total) == null) add("review", "NO_TOTAL", "total", "Invoice grand total not found, so the total could not be checked.");
  var stated = v(inv.grand_total, texts.invoice, "total");
  var computed = taxableSum + cgstSum + sgstSum + igstSum;
  if (stated != null && Math.abs(stated - computed) > TOL)
    add("hold", "TOTAL_MISMATCH", "total", "Line items add up to " + inr(computed) + " but the invoice total says " + inr(stated) + ".");

  var holds = findings.filter(function (f) { return f.severity === "hold"; }).length;
  var reviews = findings.filter(function (f) { return f.severity === "review"; }).length;
  var verdict = holds ? "HOLD" : reviews ? "REVIEW" : "APPROVE";

  var m = { invoice_total: stated, computed_total: r2(computed), taxable: r2(taxableSum), cgst: r2(cgstSum), sgst: r2(sgstSum), igst: r2(igstSum), overbilled_taxable: r2(overbilled), not_on_po_taxable: r2(notOnPo), amount_to_hold: r2(overbilled + notOnPo + atRiskTax) };
  var text = {};
  Object.keys(m).forEach(function (k) { if (m[k] != null) text[k] = inr(m[k]); });
  return {
    verdict: verdict,
    refs: { invoice_number: inv.invoice_number || null, invoice_date: inv.invoice_date || null, po_number: po.po_number || inv.po_reference || null, grn_number: grn.grn_number || null },
    summary: { holds: holds, reviews: reviews, lines_checked: invLines.length, unverified_values: unverified },
    money: m,
    money_text: text,
    money_notes: "amount_to_hold = how much of this invoice should not be paid yet (overbilled value + items not on the PO, plus the GST charged on those two). It is NOT a GST amount. A wrong tax type (CGST+SGST vs IGST) is a separate problem with no amount of its own.",
    gst: { seller: seller, buyer: buyer, supply: interState === null ? "unknown" : interState ? "inter-state (IGST)" : "intra-state (CGST+SGST)" },
    lines: lines,
    findings: findings
  };
}

/* ---- Lamatic integration ---- */
function asJson(x) {
  if (x && typeof x === "object") {
    if (typeof x.generatedResponse === "string") return asJson(x.generatedResponse);
    return x;
  }
  var s = String(x == null ? "" : x).trim();
  if (s.slice(0, 3) === "```") s = s.replace(/^```[a-zA-Z]*\s*/, "").replace(/```\s*$/, "").trim();
  return JSON.parse(s);
}

var extracted = {{LLMNode_946.output}};
var request = {{triggerNode_1.output}};

try {
  output = audit(asJson(extracted), { po: request.po_text, invoice: request.invoice_text, grn: request.grn_text });
} catch (e) {
  output = { verdict: "REVIEW", summary: { holds: 0, reviews: 1, lines_checked: 0, unverified_values: 0 }, money: {}, gst: {}, lines: [],
    findings: [{ severity: "review", code: "EXTRACTION_FAILED", line: null, message: "Could not read the extracted data: " + e.message }] };
}

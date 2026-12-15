// node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { runChecker, load } from "./run-checker.mjs";

const clone = (x) => JSON.parse(JSON.stringify(x));
const codes = (out) => out.findings.map((f) => f.code);

test("clean intra-state invoice is approved", () => {
  const { fx, req } = load("clean");
  const out = runChecker(fx, req);
  assert.equal(out.verdict, "APPROVE");
  assert.equal(out.findings.length, 0);
});

test("mismatch invoice is held with the right reasons and amount", () => {
  const { fx, req } = load("mismatch");
  const out = runChecker(fx, req);
  assert.equal(out.verdict, "HOLD");
  for (const c of ["QTY_OVER_RECEIVED", "RATE_ABOVE_PO", "NOT_ON_PO", "WRONG_TAX_TYPE"]) assert.ok(codes(out).includes(c), c);
  assert.equal(out.money.overbilled_taxable, 154000);
  assert.equal(out.money.amount_to_hold, 199420);
});

test("a number the extractor made up is not used", () => {
  const { fx, req } = load("clean");
  const bad = clone(fx);
  bad.invoice.lines[0].rate = "5,900.00"; // not written anywhere in the invoice
  const out = runChecker(bad, req);
  assert.ok(codes(out).includes("UNVERIFIED_VALUE"));
  assert.notEqual(out.verdict, "APPROVE");
});

test("GSTIN with a wrong check character is caught", () => {
  const { fx, req } = load("clean");
  const bad = clone(fx);
  bad.invoice.seller_gstin = "29AACCS4321M1Z6";
  const r = { ...req, invoice_text: req.invoice_text.replace("29AACCS4321M1Z5", "29AACCS4321M1Z6") };
  const out = runChecker(bad, r);
  assert.ok(codes(out).includes("GSTIN_CHECKSUM"));
});

test("line maths and total errors are caught", () => {
  const { fx, req } = load("clean");
  const bad = clone(fx);
  bad.invoice.lines[0].amount = "74,000.00";
  bad.invoice.grand_total = "2,19,000.00";
  const r = { ...req, invoice_text: req.invoice_text.replace("74,400.00    18", "74,000.00    18").replace("2,18,772.00", "2,19,000.00") };
  const out = runChecker(bad, r);
  assert.ok(codes(out).includes("LINE_MATH"));
  assert.ok(codes(out).includes("TOTAL_MISMATCH"));
});

test("garbage from the extractor gives a review, not a crash", () => {
  const { req } = load("clean");
  const out = runChecker("not json at all", req);
  assert.equal(out.verdict, "REVIEW");
});

test("document text with $& or $' is passed through as plain text", () => {
  const { fx, req } = load("clean");
  const r = { ...req, invoice_text: req.invoice_text + "\nNote: pay via $& or $' only" };
  const out = runChecker(fx, r);
  assert.equal(out.verdict, "APPROVE");
});

// --- cases raised in review
test("12 is not accepted when the document says 12.5", () => {
  const { fx, req } = load("clean");
  const bad = clone(fx);
  bad.invoice.lines[0].quantity = "12";
  const r = { ...req, invoice_text: req.invoice_text.replace("94013000  12   6,200.00", "94013000  12.5   6,200.00") };
  const out = runChecker(bad, r);
  assert.ok(codes(out).includes("UNVERIFIED_VALUE"));
});

test("similar items are matched by their exact description", () => {
  const { fx, req } = load("clean");
  const f = clone(fx);
  f.invoice.lines.reverse();
  const out = runChecker(f, req);
  assert.equal(out.verdict, "APPROVE");
});

test("a missing quantity or total is never approved", () => {
  const { fx, req } = load("clean");
  const bad = clone(fx);
  bad.invoice.lines[0].quantity = "";
  bad.invoice.grand_total = "";
  const out = runChecker(bad, req);
  assert.ok(codes(out).includes("MISSING_VALUE"));
  assert.ok(codes(out).includes("NO_TOTAL"));
  assert.notEqual(out.verdict, "APPROVE");
});

test("an invoice with no readable lines is not approved", () => {
  const { fx, req } = load("clean");
  const bad = clone(fx);
  bad.invoice.lines = [];
  assert.notEqual(runChecker(bad, req).verdict, "APPROVE");
});

test("zero GST charged on an 18% line is caught", () => {
  const { fx, req } = load("clean");
  const bad = clone(fx);
  bad.invoice.lines[0].cgst = "0";
  bad.invoice.lines[0].sgst = "0";
  const r = { ...req, invoice_text: req.invoice_text + "\nCGST 0 SGST 0" };
  assert.ok(codes(runChecker(bad, r)).includes("GST_AMOUNT"));
});

test("only one of CGST/SGST charged is caught", () => {
  const { fx, req } = load("clean");
  const bad = clone(fx);
  bad.invoice.lines[0].cgst = "";
  bad.invoice.lines[0].sgst = "13,392.00";
  const r = { ...req, invoice_text: req.invoice_text + "\nSGST 13,392.00" };
  assert.ok(codes(runChecker(bad, r)).includes("CGST_SGST_UNEQUAL"));
});

test("an unordered line is counted once, not also as overbilling", () => {
  const { fx, req } = load("mismatch");
  const out = runChecker(fx, req);
  assert.equal(out.money.not_on_po_taxable, 15000);
  assert.equal(out.money.overbilled_taxable, 154000);
});

test("a description containing a template placeholder does not break the runner", () => {
  const { fx, req } = load("clean");
  const f = clone(fx);
  f.invoice.lines[0].description = "{{triggerNode_1.output}} chair";
  assert.ok(runChecker(f, req).verdict);
});

test("an unreadable rate or total is flagged, not skipped", () => {
  const { fx, req } = load("clean");
  const bad = clone(fx);
  bad.invoice.lines[0].rate = "N/A";
  bad.invoice.grand_total = "N/A";
  const out = runChecker(bad, req);
  assert.ok(codes(out).includes("MISSING_VALUE"));
  assert.ok(codes(out).includes("NO_TOTAL"));
  assert.notEqual(out.verdict, "APPROVE");
});

test("held amount only counts GST the invoice actually charges", () => {
  const { fx, req } = load("mismatch");
  const f = clone(fx);
  f.invoice.lines[3].cgst = "0";
  f.invoice.lines[3].sgst = "0";
  const r = { ...req, invoice_text: req.invoice_text + "\nCGST 0 SGST 0" };
  assert.equal(runChecker(f, r).money.amount_to_hold, 199420 - 2700);
});

test("a printed zero CGST next to IGST is not treated as split tax", () => {
  const { fx, req } = load("clean");
  const f = clone(fx);
  Object.assign(f.invoice.lines[0], { cgst: "0", sgst: "", igst: "13,392.00" });
  const r = { ...req, invoice_text: req.invoice_text + "\nCGST 0\nIGST 13,392.00" };
  assert.ok(!codes(runChecker(f, r)).includes("CGST_SGST_UNEQUAL"));
});

test("an unreadable printed tax value is flagged", () => {
  const { fx, req } = load("clean");
  const f = clone(fx);
  Object.assign(f.invoice.lines[0], { cgst: "N/A", sgst: "" });
  const out = runChecker(f, req);
  assert.ok(codes(out).includes("MISSING_VALUE"));
  assert.notEqual(out.verdict, "APPROVE");
});

// Step 1: find missing or conflicting details and prepare the questions for the AI.
const raw = {{triggerNode_1.output.loan_file}};

const REPEATS = 3;
const MAX_GAPS = 2;
// Low and high are made-up test values. Change them to suit your own applicants.
const FIELDS = [
  { key: "monthly_income", label: "Monthly income (INR)", name: "monthly income", low: 20000, high: 100000 },
  { key: "existing_payments", label: "Existing monthly loan payments (INR)", name: "existing monthly loan payments", low: 0, high: 20000 },
  { key: "new_payment", label: "Monthly payment for the new loan (INR)", name: "monthly payment for the new loan", low: 5000, high: 30000 },
  { key: "months_in_job", label: "Months in current job", name: "months in current job", low: 0, high: 36 },
  { key: "missed_payments", label: "Missed payments, last 12 months", name: "missed payments in the last 12 months", low: 0, high: 4 }
];

// "1,00,000" and 100000 both count. Anything that is not a plain number counts as not given.
function toNumber(value) {
  if (typeof value === "string") value = /^\d[\d,\s]*(\.\d+)?$/.test(value.trim()) ? Number(value.replace(/[,\s]/g, "")) : NaN;
  return typeof value === "number" && isFinite(value) && value >= 0 ? value : null;
}

// Notes and document names stay on one line, so they cannot add lines to the form.
function oneLine(text) { return String(text).replace(/\s+/g, " ").trim(); }

// Rounded up to 2 decimals, so a share just over 40% never shows as 40%.
function paymentShare(v) {
  // Whole paise, so decimals such as 1000.01 + 7000.03 add up exactly.
  const paise = function (x) { return Math.round(x * 100); };
  const total = paise(v.existing_payments) + paise(v.new_payment);
  const income = paise(v.monthly_income);
  if (income === 0) return total > 0 ? "over 100%" : "0%";
  return Math.ceil((total * 10000) / income) / 100 + "%";
}

function writeForm(show, share, notes) {
  const lines = FIELDS.map(function (f) { return f.label + ": " + show(f); });
  lines.splice(3, 0, "Payment share: " + share);
  return lines.join("\n") + "\nNotes: " + (notes || "none");
}

const file = typeof raw === "string" ? JSON.parse(raw) : raw;
if (!file || !Array.isArray(file.documents) || file.documents.length === 0) {
  throw new Error("loan_file must be JSON with a non-empty 'documents' list.");
}
const notes = typeof file.notes === "string" ? oneLine(file.notes) : "";

const known = {};
const stated = {};
const gaps = [];
FIELDS.forEach(function (f) {
  const found = [];
  file.documents.forEach(function (doc, i) {
    const value = doc ? toNumber(doc[f.key]) : null;
    if (value !== null) found.push({ value: value, source: oneLine(doc.name || "document " + (i + 1)) });
  });
  stated[f.key] = found;
  const values = found.map(function (x) { return x.value; });
  const low = Math.min.apply(null, values);
  const high = Math.max.apply(null, values);
  if (found.length === 0) gaps.push({ key: f.key, name: f.name, type: "missing", try: [f.low, f.high], stated: [] });
  else if (low !== high) gaps.push({ key: f.key, name: f.name, type: "conflicting", try: [low, high], stated: found });
  else known[f.key] = low;
});

let copies = [];
const questions = [];
if (gaps.length <= MAX_GAPS) {
  // Every combination of the values to try: 1, 2 or 4 copies.
  copies = gaps.reduce(function (list, gap) {
    return list.flatMap(function (c) {
      return gap.try.map(function (v) { return Object.assign({}, c, { [gap.key]: v }); });
    });
  }, [{}]);

  // The file as it arrived, to show what the AI says on its own.
  questions.push({
    copy: -1,
    form: writeForm(function (f) {
      if (f.key in known) return known[f.key];
      if (stated[f.key].length === 0) return "not provided";
      return stated[f.key].map(function (x) { return x.value + " (" + x.source + ")"; }).join(", ");
    }, gaps.some(function (g) { return ["monthly_income", "existing_payments", "new_payment"].includes(g.key); })
      ? "not available" : paymentShare(known), notes)
  });
  for (let r = 0; r < REPEATS; r++) {
    copies.forEach(function (c, i) {
      const v = Object.assign({}, known, c);
      questions.push({ copy: i, form: writeForm(function (f) { return v[f.key]; }, paymentShare(v), notes) });
    });
  }
}

output = { gaps: gaps, copies: copies, repeats: REPEATS, questions: questions };
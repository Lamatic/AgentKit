const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function checkInput(question, current, previous) {
  if (!question.trim() || question.length > 300) return "Type a question of up to 300 characters.";
  if (!MONTH.test(current) || !MONTH.test(previous)) return "Pick both months.";
  if (current === previous) return "Pick two different months.";
  return null;
}

// Turns 2.017.000 into 2,017,000. Percentages such as 35.000% are left alone.
export function fixSeparators(text) {
  return text.replace(/\b\d{1,3}(\.\d{3})+\b(?!\.?\d|\s*(%|percent))/g, (n) => n.replace(/\./g, ","));
}

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
const DATES = new RegExp(`\\b20\\d\\d-\\d\\d\\b|\\bin 20\\d\\d\\b|\\b(${MONTHS}),? 20\\d\\d\\b`, "g");

// Returns the figures in the answer that match nothing in the evidence.
// Percentages and amounts are compared separately.
export function unverifiedNumbers(answer, evidence) {
  const amounts = [];
  const percents = [];
  const discounts = []; // signed: -10% and 10% are different discounts
  for (const row of evidence) {
    for (const key of ["before", "after", "change", "unitsBefore", "unitsAfter"]) {
      if (typeof row[key] === "number") amounts.push(Math.abs(row[key]));
    }
    for (const key of ["discountBefore", "discountAfter"]) {
      if (typeof row[key] === "number") discounts.push(row[key] * 100);
    }
    if (typeof row.percentOfDrop === "number") percents.push(Math.abs(row.percentOfDrop));
    if (row.before) percents.push(Math.abs(row.change / row.before) * 100);
  }
  const found = answer.replace(DATES, "").matchAll(/((?<![\w%])-)?(\d[\d,]*(?:\.\d+)?)(\s*(?:%|percent))?/g);
  return [...found].flatMap(([, minus = "", raw, percent]) => {
    const x = Number(raw.replace(/,/g, ""));
    const ok = percent
      ? percents.some((v) => Math.abs(v - x) <= 0.5) || discounts.some((v) => Math.abs(v - (minus ? -x : x)) <= 0.5)
      : amounts.some((v) => Math.abs(v - x) < 1 || (x >= 1000 && Math.round(v / 1000) * 1000 === x));
    return ok ? [] : [minus + raw.replace(/,$/, "") + (percent ? "%" : "")];
  });
}

const monthIndex = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));

// Months where revenue fell 5% or more against the calendar month before.
export function findDrops(trend) {
  return trend.slice(1).flatMap((row, i) => {
    if (monthIndex(row.month) - monthIndex(trend[i].month) !== 1) return [];
    const change = Number(row.revenue) / Number(trend[i].revenue) - 1;
    return change <= -0.05 ? [{ month: row.month, previous: trend[i].month, change }] : [];
  });
}

const hits = [];
export function allowRequest(now = Date.now(), limit = 10, windowMs = 60_000) {
  while (hits.length && now - hits[0] >= windowMs) hits.shift();
  if (hits.length >= limit) return false;
  hits.push(now);
  return true;
}



// True when the answer has figures other than dates.
export const hasFigures = (answer) => /\d/.test(answer.replace(DATES, ""));

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function checkInput(question, current, previous) {
  if (!question.trim() || question.length > 300) return "Type a question of up to 300 characters.";
  if (!MONTH.test(current) || !MONTH.test(previous)) return "Pick both months.";
  if (current === previous) return "Pick two different months.";
  return null;
}

// Returns the figures in the answer that match nothing in the evidence.
export function unverifiedNumbers(answer, evidence) {
  const known = evidence
    .flatMap((row) => Object.values(row))
    .filter((v) => typeof v === "number")
    .flatMap((v) => [Math.abs(v), Math.abs(v) * 100]);
  const text = answer.replace(/\b20\d\d(-\d\d)?\b/g, "");
  return (text.match(/\d[\d,]*(\.\d+)?/g) ?? []).filter((raw) => {
    const x = Number(raw.replace(/,/g, ""));
    if (x < 10) return false;
    return !known.some((v) => Math.abs(v - x) <= 1 || Math.round(v / 1000) * 1000 === x);
  });
}

// Months where revenue fell 5% or more against the month before.
export function findDrops(trend) {
  return trend.slice(1).flatMap((row, i) => {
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

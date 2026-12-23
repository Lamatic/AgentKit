import type { CheckedResult, FinalStatus } from "./verify";

export const MAX_PRIORITIES = 3;

// statuses that need work from the student, most urgent first. "not_assessed" isn't here:
// we don't know whether it's covered, so it shouldn't be sold as a revision task.
const GAP_ORDER: FinalStatus[] = ["missing", "unverified", "partial"];

const ID_ONLY = /^\s*(C\d+)\s*[:.)\-–—]?\s*$/i;
const ID_PREFIX = /^\s*(C\d+)\s*[:.)\-–—]\s*(.+)$/i;

const isNone = (step: string) => !step || /^none( needed)?\.?$/i.test(step);

function describe(r: CheckedResult, modelText?: string): string {
  // the advice behind an unverified result was written for a "met" we rejected, so don't reuse it
  if (r.status === "unverified") {
    // could be a quote that isn't in the draft, or one too short to prove anything
    return `${r.criterion}: check this one yourself. The AI's evidence for it didn't hold up.`;
  }
  // sometimes the model only repeats the criterion after the ID, which isn't advice
  const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const repeats = modelText !== undefined && letters(r.criterion).startsWith(letters(modelText));
  const step = (repeats ? r.nextStep : (modelText ?? r.nextStep)).trim();
  if (!isNone(step)) return `${r.criterion}: ${step}`;
  return r.status === "partial" ? `${r.criterion}: only partly covered.` : `${r.criterion}: not covered yet.`;
}

/**
 * Builds "Fix these first" from the checked results.
 * Only criteria the checker says still need work can be on it. The model's top_priorities
 * set the order, and "C5: do X" keeps the model's wording for that criterion (unless its
 * verdict was rejected). Free text with no ID is dropped, because it can't be tied to a
 * criterion and could point at something already covered. The rest is filled in by marks.
 */
export function buildPriorities(results: CheckedResult[], modelPriorities: unknown): string[] {
  const byId = new Map(results.map((r) => [r.id.toUpperCase(), r]));
  const isGap = (r: CheckedResult) => GAP_ORDER.includes(r.status);
  const out: string[] = [];
  const used = new Set<string>();

  const add = (r: CheckedResult, modelText?: string) => {
    if (out.length >= MAX_PRIORITIES || used.has(r.id) || !isGap(r)) return;
    used.add(r.id);
    out.push(describe(r, modelText));
  };

  if (Array.isArray(modelPriorities)) {
    for (const item of modelPriorities) {
      if (typeof item !== "string") continue;
      const only = item.match(ID_ONLY);
      const prefixed = item.match(ID_PREFIX);
      const id = (only?.[1] ?? prefixed?.[1])?.toUpperCase();
      const r = id ? byId.get(id) : undefined;
      // the model's own wording is only kept for real gaps it described next to the ID
      if (r) add(r, prefixed && r.status !== "unverified" ? prefixed[2] : undefined);
    }
  }

  const rest = results
    .filter(isGap)
    .sort((a, b) => (b.marks ?? 0) - (a.marks ?? 0) || GAP_ORDER.indexOf(a.status) - GAP_ORDER.indexOf(b.status));
  for (const r of rest) add(r);

  return out;
}

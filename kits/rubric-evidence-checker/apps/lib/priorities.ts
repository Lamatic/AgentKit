import type { CheckedResult, FinalStatus } from "./verify";

export const MAX_PRIORITIES = 3;

// statuses that still need work, most urgent first
const GAP_ORDER: FinalStatus[] = ["missing", "unverified", "partial", "not_assessed"];

const ID_ONLY = /^\s*(C\d+)\s*[:.)\-–—]?\s*$/i;
const ID_PREFIX = /^\s*(C\d+)\s*[:.)\-–—]\s*(.+)$/i;

function describe(r: CheckedResult): string {
  const step = r.nextStep.trim();
  const usefulStep = step && !/^none( needed)?\.?$/i.test(step);
  return usefulStep ? `${r.criterion}: ${step}` : `${r.criterion}: not covered yet.`;
}

/**
 * Cleans up the model's `top_priorities`.
 * In testing the model sometimes sent just IDs like "C4" instead of actual actions, and it
 * can also list things that are already covered. So IDs get swapped for the criterion +
 * its next step, covered ones are dropped, and if nothing useful is left we build the
 * list ourselves from the biggest gaps (by marks).
 */
export function buildPriorities(results: CheckedResult[], modelPriorities: unknown): string[] {
  const byId = new Map(results.map((r) => [r.id.toUpperCase(), r]));
  const isGap = (r: CheckedResult) => GAP_ORDER.includes(r.status);
  const out: string[] = [];
  const used = new Set<string>();

  const push = (text: string, id?: string) => {
    if (out.length >= MAX_PRIORITIES) return;
    if (id && used.has(id)) return;
    const clean = text.trim();
    if (!clean || out.some((o) => o.toLowerCase() === clean.toLowerCase())) return;
    if (id) used.add(id);
    out.push(clean);
  };

  if (Array.isArray(modelPriorities)) {
    for (const item of modelPriorities) {
      if (typeof item !== "string" || !item.trim()) continue;
      const only = item.match(ID_ONLY);
      const prefixed = item.match(ID_PREFIX);
      const id = (only?.[1] ?? prefixed?.[1])?.toUpperCase();
      if (id) {
        const r = byId.get(id);
        if (!r || !isGap(r)) continue; // unknown or already covered
        push(only ? describe(r) : `${r.criterion}: ${prefixed![2]}`, id);
      } else if (item.trim().split(/\s+/).length >= 3) {
        push(item);
      }
    }
  }

  if (out.length === 0) {
    const gaps = results
      .filter(isGap)
      .sort((a, b) => {
        const byStatus = GAP_ORDER.indexOf(a.status) - GAP_ORDER.indexOf(b.status);
        return (b.marks ?? 0) - (a.marks ?? 0) || byStatus;
      });
    for (const r of gaps) push(describe(r), r.id.toUpperCase());
  }

  return out;
}

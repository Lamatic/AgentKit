import type { Assessment, Obligation, Requirement, Status } from "./types";

export const WEIGHT: Record<Obligation, number> = { mandatory: 3, desirable: 1, informational: 0 };
export const CREDIT: Record<Status, number> = { met: 1, partial: 0.5, conflict: 0, missing: 0, verify: 0 };

export type Verdict = "ready" | "fix" | "risk";

export interface Scorecard {
  readiness: number; // 0..100, weighted
  verdict: Verdict;
  counts: Record<Status, number>;
  mandatory: Record<Status, number> & { total: number };
  blockers: number; // mandatory conflict + missing
}

const empty = (): Record<Status, number> => ({ met: 0, partial: 0, conflict: 0, missing: 0, verify: 0 });

/**
 * Deterministic bid-readiness score. Mandatory items weigh 3, desirable 1.
 * Any unmet mandatory requirement (conflict or missing) makes the bid a
 * non-responsive risk regardless of the overall percentage, because most
 * evaluators screen those out before scoring. Items marked "verify" (submission
 * process rules such as deadlines and page limits) are excluded from the score
 * and listed for a manual check instead.
 */
export function displayStatus(r: Requirement, a: Assessment | undefined): Status | "note" | null {
  if (!a) return null;
  if (r.obligation === "informational" && a.status !== "conflict") return "note";
  return a.status;
}

export function score(requirements: Requirement[], matrix: Assessment[]): Scorecard {
  const byId = new Map(matrix.map((m) => [m.id, m]));
  const counts = empty();
  const mandatory = { ...empty(), total: 0 };
  let earned = 0;
  let possible = 0;
  for (const r of requirements) {
    const status = byId.get(r.id)?.status ?? "missing";
    // Informational notes are context, not obligations: they only count when
    // the proposal contradicts them.
    if (r.obligation === "informational" && status !== "conflict") continue;
    counts[status]++;
    if (r.obligation === "mandatory") {
      mandatory[status]++;
      mandatory.total++;
    }
    // Submission-process items ("verify") can't be shown by proposal text;
    // they go on a hand checklist and don't move the score either way.
    if (status === "verify") continue;
    earned += WEIGHT[r.obligation] * CREDIT[status];
    possible += WEIGHT[r.obligation];
  }
  const readiness = possible ? Math.round((earned / possible) * 100) : 0;
  const blockers = mandatory.conflict + mandatory.missing;
  const verdict: Verdict = blockers > 0 ? "risk" : mandatory.partial > 0 || readiness < 85 ? "fix" : "ready";
  return { readiness, verdict, counts, mandatory, blockers };
}

const SEVERITY: Record<Status, number> = { conflict: 0, missing: 1, partial: 2, met: 3, verify: 4 };
const OBLIGATION_RANK: Record<Obligation, number> = { mandatory: 0, desirable: 1, informational: 2 };

/** Orders gaps the way a bid manager would work them: mandatory blockers first. */
export function prioritizeGaps(requirements: Requirement[], matrix: Assessment[]) {
  const byId = new Map(requirements.map((r) => [r.id, r]));
  return matrix
    .filter((m) => m.status !== "met" && m.status !== "verify" && byId.get(m.id)?.obligation !== "informational")
    .sort((a, b) => {
      const ra = byId.get(a.id)!;
      const rb = byId.get(b.id)!;
      return (
        OBLIGATION_RANK[ra.obligation] - OBLIGATION_RANK[rb.obligation] ||
        SEVERITY[a.status] - SEVERITY[b.status] ||
        ra.source.start - rb.source.start
      );
    });
}

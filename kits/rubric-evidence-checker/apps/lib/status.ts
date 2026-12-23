import type { CheckedResult, FinalStatus } from "./verify";

/** How each verdict reads on the page: the label, the examiner's pen mark, and the highlight for its evidence. */
export const STATUS: Record<FinalStatus, { label: string; pen: "tick" | "half" | "cross" | "query" | "dash"; mark: string; help: string }> = {
  met: {
    label: "Met",
    pen: "tick",
    mark: "bg-hl-met",
    help: "Covered, and the evidence was found in your draft.",
  },
  partial: {
    label: "Partial",
    pen: "half",
    mark: "bg-hl-partial",
    help: "Touched on but not fully covered. Counts as half.",
  },
  missing: {
    label: "Missing",
    pen: "cross",
    mark: "",
    help: "Not addressed in your draft.",
  },
  unverified: {
    label: "Unverified",
    pen: "query",
    mark: "",
    help: "The AI said this was covered, but its evidence couldn't be confirmed in your draft, so it isn't counted.",
  },
  not_assessed: {
    label: "Not assessed",
    pen: "dash",
    mark: "",
    help: "No usable result came back for this criterion.",
  },
};

export const STATUS_ORDER: FinalStatus[] = ["met", "partial", "missing", "unverified", "not_assessed"];

/**
 * Marks a criterion earns, using the same rule as the coverage score: met is full marks, partial is half.
 * Null if it has no marks, or if it wasn't assessed, since 0 would look like a verdict.
 */
export function awardedMarks(r: Pick<CheckedResult, "status" | "marks">): number | null {
  if (r.marks === null || r.status === "not_assessed") return null;
  if (r.status === "met") return r.marks;
  if (r.status === "partial") return r.marks / 2;
  return 0;
}

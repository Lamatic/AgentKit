import type { FinalStatus } from "./verify";

export const STATUS: Record<FinalStatus, { label: string; badge: string; mark: string; help: string }> = {
  met: {
    label: "Met",
    badge: "bg-emerald-100 text-emerald-800 ring-emerald-600/20",
    mark: "bg-emerald-100 decoration-emerald-500",
    help: "Covered, and the evidence was found in your draft.",
  },
  partial: {
    label: "Partial",
    badge: "bg-amber-100 text-amber-900 ring-amber-600/20",
    mark: "bg-amber-100 decoration-amber-500",
    help: "Touched on but not fully covered. Counts as half.",
  },
  missing: {
    label: "Missing",
    badge: "bg-rose-100 text-rose-800 ring-rose-600/20",
    mark: "",
    help: "Not addressed in your draft.",
  },
  unverified: {
    label: "Unverified",
    badge: "bg-violet-100 text-violet-800 ring-violet-600/20",
    mark: "",
    help: "The AI said this was covered, but its evidence couldn't be confirmed in your draft, so it isn't counted.",
  },
  not_assessed: {
    label: "Not assessed",
    badge: "bg-slate-200 text-slate-700 ring-slate-500/20",
    mark: "",
    help: "No usable result came back for this criterion.",
  },
};

export const STATUS_ORDER: FinalStatus[] = ["met", "partial", "missing", "unverified", "not_assessed"];

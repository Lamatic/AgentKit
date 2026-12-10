import type { Assessment, Fix, Requirement } from "./types";

// Spreadsheet apps execute cells that start with these characters (CSV
// injection), so such cells are quoted and prefixed with an apostrophe.
const FORMULA_START = /^[=+\-@\t\r]/;

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  const risky = FORMULA_START.test(s);
  if (!risky && !/[",\n\r]/.test(s)) return s;
  return `"${(risky ? "'" : "") + s.replace(/"/g, '""')}"`;
};

/** Compliance matrix as CSV, the format bid teams paste into their trackers. */
export function toCsv(requirements: Requirement[], matrix: Assessment[], fixes: Fix[]): string {
  const m = new Map(matrix.map((a) => [a.id, a]));
  const f = new Map(fixes.map((x) => [x.id, x]));
  const header = ["ID", "Clause", "Requirement", "Obligation", "Category", "Status", "Model verdict", "Verified evidence", "Gap", "Suggested fix", "Placement", "Owner", "Effort", "Lock flags", "RFP source"];
  const rows = requirements.map((r) => {
    const a = m.get(r.id);
    const x = f.get(r.id);
    return [
      r.id, r.clause_ref ?? "", r.requirement, r.obligation, r.category,
      a?.status ?? "missing", a?.claimed_status ?? "",
      (a?.evidence ?? []).map((e) => `"${e.quote}" [chars ${e.start}-${e.end}]`).join(" | "),
      a?.gap ?? "", x?.fix_text ?? "", x?.placement ?? "", x?.owner ?? "", x?.effort ?? "",
      (a?.flags ?? []).join(" "), r.source.quote,
    ].map(cell).join(",");
  });
  return [header.map(cell).join(","), ...rows].join("\r\n");
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

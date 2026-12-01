// Report wording shared by the result card and the markdown report. No imports, so the kit's
// offline tests can load this file directly with Node.

interface Counted {
  status: string
  summary: { errors: number; warnings: number; rulesRun: number }
}

/** "1 error", "2 errors". */
export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`
}

/** "2 errors · 1 warning · 9 rules run", or null when the flow couldn't be read (no rules ran). */
export function countsLine(audit: Counted): string | null {
  if (audit.status === "unreadable") return null
  const { errors, warnings, rulesRun } = audit.summary
  return `${plural(errors, "error")} · ${plural(warnings, "warning")} · ${rulesRun} ${rulesRun === 1 ? "rule" : "rules"} run`
}

/** "Word Count (broken)" -> "flow-doctor-word-count-broken.md". */
export function reportFileName(flowName: string): string {
  const slug = flowName.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase()
  return `flow-doctor-${slug || "report"}.md`
}

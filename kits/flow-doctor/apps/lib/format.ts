// Report wording shared by the result card and the markdown report. No imports, so the kit's
// offline tests can load this file directly with Node.

interface Counted {
  status: string
  summary: { errors: number; warnings: number; rulesRun: number }
}

/** Shown on the card and in the report when tests were given without a flow ID. */
export const TESTS_SKIPPED = "Tests not run: add the deployed flow ID to run them."

/** Shown on the card and in the report when tests ran without an uploaded flow. */
export const WIRING_NOT_CHECKED = "Wiring not checked — upload the flow to check it."

/** Why "Run checks" can't run yet, or null when it can. A flow alone, or a flow ID plus tests, is enough. */
export function runBlocker(input: { hasFlow: boolean; flowId: string; testsText: string }): string | null {
  if (input.hasFlow) return null
  const hasId = input.flowId.trim().length > 0
  const hasTests = input.testsText.trim().length > 0
  if (hasId && hasTests) return null
  if (hasTests) return "Add the deployed flow ID to run the tests."
  if (hasId) return "Add test cases to run against this flow."
  return "Upload a flow, or add a flow ID and test cases."
}

/** A label that agrees with its count: countLabel(1, "Error", "Errors") -> "Error". */
export function countLabel(n: number, one: string, many: string): string {
  return n === 1 ? one : many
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

interface VerdictLike {
  path: string
  match: string
  expected?: unknown
  actual: unknown
  pass: boolean
  rule?: string
  reason: string
}

interface TestLike {
  verdicts: VerdictLike[]
  leaks: { rule: string; path: string; value: string }[]
}

/** One line of a test's result, shared by the card and the markdown report. */
export interface TestLine {
  pass: boolean
  path: string
  match?: string
  rule?: string
  /** What came back instead of a value (FD-RUN-1). */
  returned?: string
  /** The value a passing check matched. */
  value?: string
  /** What the check expected (shown as Expected beside Got). Absent for leaks and `exists`. */
  expected?: string
  reason?: string
}

const show = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v))

/** Each path once: the checks first, then any variable names returned at paths no check covers. */
export function testLines(t: TestLike): TestLine[] {
  const lines: TestLine[] = t.verdicts.map((v) => {
    const base = { pass: v.pass, path: v.path, match: v.match, ...(v.expected !== undefined ? { expected: show(v.expected) } : {}) }
    if (v.pass) return { ...base, value: show(v.actual) }
    if (v.rule === "FD-RUN-1") return { ...base, rule: v.rule, returned: show(v.actual) }
    return { ...base, rule: v.rule, reason: v.reason }
  })
  const checked = new Set(t.verdicts.map((v) => v.path))
  for (const l of t.leaks) if (!checked.has(l.path)) lines.push({ pass: false, path: l.path, rule: l.rule, returned: l.value })
  return lines
}

/** A line's description as text, plus the literal to set as code when there is one. */
export function lineParts(l: TestLine): { text: string; code?: string; after?: string } {
  if (l.pass) return { text: l.value ?? "" }
  const rule = l.rule ? `${l.rule}: ` : ""
  if (l.returned !== undefined) return { text: `${rule}returned `, code: l.returned, after: " instead of its value" }
  return { text: `${rule}${l.reason ?? ""}` }
}

/** Point the user at the Flow ID when Lamatic can't find the flow; otherwise keep the message. */
export function flowRunError(message: string, flowId: string): string {
  return /workflow not found/i.test(message) ? `No deployed flow with ID ${flowId} — check the Flow ID.` : message
}

/** The line under the verdict on the result card, or null when the flow couldn't be read. */
export function summaryLine(report: { audit: Counted | null; tests: { status: string }[] }): string | null {
  const { audit, tests } = report
  if (!audit) return WIRING_NOT_CHECKED
  const passed = tests.filter((t) => t.status === "pass").length
  // The card's red Tests line already gives the count, so only say the audit itself passed.
  if (audit.status === "pass" && passed < tests.length) return "Audit: PASS"
  if (audit.status === "pass" && audit.summary.errors + audit.summary.warnings === 0) {
    return `No problems found · ${audit.summary.rulesRun} ${audit.summary.rulesRun === 1 ? "rule" : "rules"} run`
  }
  return countsLine(audit)
}

/** "180e22fa-a150-…" -> "180e22fa…". */
export function shortId(id: string): string {
  return id.length > 8 ? `${id.slice(0, 8)}…` : id
}

// Shared data contracts for Flow Doctor. These mirror what the two code-node scripts return
// (the audit flow's three code steps, assembled by the last one, and the check flow's one).

export type Severity = "error" | "warning"

export interface Finding {
  rule: string
  title: string
  severity: Severity
  where: string
  found: string
  fix: string
}

export interface AuditReport {
  status: "pass" | "fail" | "unreadable"
  flow: { name: string; nodes: number; edges: number } | null
  summary: { errors: number; warnings: number; rulesRun: number; rulesSkipped: string[] }
  findings: Finding[]
  problems: string[]
}

export type MatchType = "exact" | "numeric" | "contains" | "regex" | "exists"

export interface Expectation {
  path: string
  match?: MatchType
  value?: unknown
  tolerance?: number
}

export interface TestCase {
  name?: string
  input: Record<string, unknown>
  expect: Expectation[]
}

export interface Verdict {
  path: string
  match: MatchType
  expected: unknown
  actual: unknown
  pass: boolean
  rule?: string
  reason: string
}

export interface CheckResult {
  name: string
  status: "pass" | "fail" | "unreadable" | "error"
  summary?: { checks: number; passed: number; leaks: number }
  verdicts: Verdict[]
  leaks: { rule: string; path: string; value: string; fix: string }[]
  /** Set when the target flow itself could not be run. */
  error?: string
}

/** What the audit flow receives: the flow text plus what it needs to check references and files. */
export interface AuditEnvelope {
  flow: string
  resources: Record<string, string>
  files: string[] | null
}

export interface DoctorReport {
  /** Null when only tests ran (no flow uploaded), so the wiring wasn't checked. */
  audit: AuditReport | null
  tests: CheckResult[]
  /** The deployed flow the tests ran against, when tests ran. */
  targetFlowId?: string
  /** Tests were given but not run, because no flow ID was entered. */
  testsSkipped?: boolean
}

// Framework-agnostic helpers — safe to import from both the server action and client components
// (no React, no server-only APIs).

import type { AuditReport, CheckResult, DoctorReport } from "@/lib/types"
import { countsLine, lineParts, plural, testLines, TESTS_SKIPPED, WIRING_NOT_CHECKED } from "@/lib/format"

/** Decode the HTML entities Lamatic sometimes emits (e.g. &#039; -> '). */
export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
}

/** A code step's object output can arrive as an object or as JSON text; accept both. */
export function parseFlowOutput<T>(raw: unknown, label: string): T {
  if (raw && typeof raw === "object") return raw as T
  if (typeof raw === "string") {
    for (const text of [raw, decodeHtmlEntities(raw)]) {
      try {
        const parsed = JSON.parse(text)
        if (parsed && typeof parsed === "object") return parsed as T
      } catch {
        // try the next form
      }
    }
  }
  throw new Error(`${label} returned something that is not a report: ${String(raw).slice(0, 120)}`)
}

/** Run `fn` over `items` with at most `limit` in flight at once. */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error("Concurrency limit must be a positive integer")
  }
  const results = new Array<R>(items.length)
  let cursor = 0

  async function worker(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor++
      results[index] = await fn(items[index], index)
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker())
  await Promise.all(workers)
  return results
}

/** Overall verdict: any audit error or failed test fails the flow. Without an audit, the tests decide. */
export function overallStatus(report: DoctorReport): "pass" | "fail" | "unreadable" {
  if (report.audit?.status === "unreadable") return "unreadable"
  const testsFailed = report.tests.some((t) => t.status !== "pass")
  return report.audit?.status === "fail" || testsFailed ? "fail" : "pass"
}

const fence = (s: string) => "`" + s.replace(/`/g, "'") + "`"

function auditMarkdown(audit: AuditReport | null): string[] {
  if (!audit) return ["## Audit — NOT CHECKED", "", WIRING_NOT_CHECKED]
  const lines = [`## Audit — ${audit.status.toUpperCase()}`, ""]
  if (audit.flow) lines.push(`Flow: ${audit.flow.name || "(unnamed)"} · ${plural(audit.flow.nodes, "step")} · ${plural(audit.flow.edges, "connection")}`, "")
  const counts = countsLine(audit)
  if (counts) lines.push(counts, "")
  for (const p of audit.problems) lines.push(`- ${p}`)
  for (const f of audit.findings) {
    lines.push(`- **${f.severity === "error" ? "✗" : "⚠"} ${f.rule} — ${f.title}** (${f.where})`, `  - Found: ${fence(f.found)}`, `  - Fix: ${f.fix}`)
  }
  for (const s of audit.summary.rulesSkipped) lines.push(`- Not checked: ${s}`)
  return lines
}

function testMarkdown(t: CheckResult): string[] {
  const lines = [`### ${t.status === "pass" ? "✓" : "✗"} ${t.name}`]
  if (t.error) lines.push(`- ${t.error}`)
  for (const l of testLines(t)) {
    const p = lineParts(l)
    const desc = p.text + (p.code !== undefined ? fence(p.code) : "") + (p.after ?? "")
    lines.push(`- ${l.pass ? "✓" : "✗"} ${fence(l.path)}${l.match ? ` (${l.match})` : ""}${desc ? ` — ${desc}` : ""}`)
  }
  return lines
}

export function reportToMarkdown(report: DoctorReport): string {
  const lines = [`# Flow Doctor report — ${overallStatus(report).toUpperCase()}`, "", ...auditMarkdown(report.audit)]
  if (report.testsSkipped) lines.push("", "## Tests", "", TESTS_SKIPPED)
  if (report.tests.length) {
    const passed = report.tests.filter((t) => t.status === "pass").length
    const target = report.targetFlowId ? ` · flow ${report.targetFlowId}` : ""
    lines.push("", `## Tests — ${passed} of ${report.tests.length} passed${target}`, "")
    for (const t of report.tests) lines.push(...testMarkdown(t), "")
  }
  return lines.join("\n") + "\n"
}

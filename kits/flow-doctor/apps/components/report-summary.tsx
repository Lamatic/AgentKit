"use client"

import { useState } from "react"
import { CheckCircle2, ClipboardCopy, Download, FileWarning, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { overallStatus, reportToMarkdown } from "@/lib/eval"
import { countLabel, plural, reportFileName, summaryLine, TESTS_SKIPPED } from "@/lib/format"
import type { DoctorReport } from "@/lib/types"

export function ReportSummary({ report }: { report: DoctorReport }) {
  const [copied, setCopied] = useState(false)
  const status = overallStatus(report)
  const { audit, tests } = report
  const testsPassed = tests.filter((t) => t.status === "pass").length
  const passed = status === "pass"

  const copy = async () => {
    await navigator.clipboard.writeText(reportToMarkdown(report))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([reportToMarkdown(report)], { type: "text/markdown" }))
    const a = document.createElement("a")
    a.href = url
    a.download = reportFileName(audit?.flow?.name || "")
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-sm",
      )}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className={cn("inline-flex items-center gap-2 rounded-md border-2 border-current px-3 py-1 text-xl font-extrabold tracking-wide", passed ? "text-pass" : status === "unreadable" ? "text-muted-foreground" : "text-fail")}>
            {passed ? <CheckCircle2 className="h-5 w-5" /> : status === "unreadable" ? <FileWarning className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
            {passed ? "PASS" : status === "unreadable" ? "COULDN'T READ THE FLOW" : "FAIL"}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={copy} className="gap-1.5 text-muted-foreground hover:text-foreground">
              <ClipboardCopy className="h-3.5 w-3.5" />
              {copied ? "Copied" : "Copy report"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={download} className="gap-1.5 text-muted-foreground hover:text-foreground">
              <Download className="h-3.5 w-3.5" />
              Download .md
            </Button>
          </div>
        </div>
        {status === "unreadable" && audit ? (
          <p className="mt-1 text-sm text-muted-foreground">{audit.problems.join(" ")}</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {audit ? (
              <>
                <Stat label={countLabel(audit.summary.errors, "Error", "Errors")} value={audit.summary.errors} tone={audit.summary.errors ? "bad" : "muted"} />
                <Stat label={countLabel(audit.summary.warnings, "Warning", "Warnings")} value={audit.summary.warnings} tone={audit.summary.warnings ? "warn" : "muted"} />
                <Stat label={countLabel(audit.summary.rulesRun, "Rule run", "Rules run")} value={audit.summary.rulesRun} tone="muted" />
              </>
            ) : (
              <Stat label="Wiring" value="Not checked" tone="muted" />
            )}
            {tests.length > 0 && (
              <Stat label="Tests passed" value={`${testsPassed} of ${tests.length}`} tone={testsPassed === tests.length ? "good" : "bad"} />
            )}
          </div>
        )}
        {audit?.flow && (
          <p className="mt-3 text-xs text-muted-foreground">
            {audit.flow.name || "Unnamed flow"} · {plural(audit.flow.nodes, "step")} · {plural(audit.flow.edges, "connection")}
          </p>
        )}
        {!audit && <p className="mt-3 text-xs text-muted-foreground">{summaryLine(report)}</p>}
        {report.testsSkipped && <p className="mt-2 text-sm text-muted-foreground">{TESTS_SKIPPED}</p>}
      </div>
      {audit && audit.summary.rulesSkipped.length > 0 && (
        <p className="mt-4 text-xs text-muted-foreground">Not checked: {audit.summary.rulesSkipped.join(" · ")}</p>
      )}
    </div>
  )
}

const TONES = {
  bad: "border-fail/40 bg-fail-soft text-fail",
  warn: "border-warn/40 bg-warn-soft text-warn",
  good: "border-pass/40 bg-pass-soft text-pass",
  muted: "border-border bg-muted text-foreground",
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone: keyof typeof TONES }) {
  return (
    <div className={cn("rounded-lg border px-3 py-1.5", TONES[tone])}>
      <div className="text-lg font-semibold leading-tight tabular-nums">{value}</div>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  )
}

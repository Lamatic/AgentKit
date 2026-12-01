"use client"

import { useState } from "react"
import { CheckCircle2, ClipboardCopy, Download, FileWarning, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { overallStatus, reportToMarkdown } from "@/lib/eval"
import { countsLine, plural, reportFileName } from "@/lib/format"
import type { DoctorReport } from "@/lib/types"

export function ReportSummary({ report, testsSkipped = false }: { report: DoctorReport; testsSkipped?: boolean }) {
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
    a.download = reportFileName(audit.flow?.name || "")
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border p-6",
        passed
          ? "border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 to-transparent"
          : "border-rose-500/25 bg-gradient-to-br from-rose-500/10 to-transparent",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className={cn("flex items-center gap-2 text-2xl font-bold tracking-tight", passed ? "text-emerald-400" : "text-rose-400")}>
            {passed ? <CheckCircle2 className="h-6 w-6" /> : status === "unreadable" ? <FileWarning className="h-6 w-6" /> : <XCircle className="h-6 w-6" />}
            {passed ? "PASS" : status === "unreadable" ? "COULDN'T READ THE FLOW" : "FAIL"}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {status === "unreadable"
              ? audit.problems.join(" ")
              : passed && audit.findings.length === 0
                ? `No problems found · ${audit.summary.rulesRun} ${audit.summary.rulesRun === 1 ? "rule" : "rules"} run`
                : countsLine(audit)}
          </p>
          {audit.flow && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {audit.flow.name || "Unnamed flow"} · {plural(audit.flow.nodes, "step")} · {plural(audit.flow.edges, "connection")}
            </p>
          )}
          {testsSkipped && <p className="mt-2 text-sm text-muted-foreground">Tests not run: add the deployed flow ID to run them.</p>}
          {tests.length > 0 && (
            <p className={cn("mt-2 text-sm font-medium", testsPassed === tests.length ? "text-emerald-400" : "text-rose-400")}>
              Tests: {testsPassed} of {tests.length} passed
            </p>
          )}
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
      {audit.summary.rulesSkipped.length > 0 && (
        <p className="mt-4 text-xs text-muted-foreground">Not checked: {audit.summary.rulesSkipped.join(" · ")}</p>
      )}
    </div>
  )
}

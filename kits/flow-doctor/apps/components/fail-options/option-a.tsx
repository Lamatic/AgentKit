"use client"
// Option A · Expected / Got: each failed answer shows Expected beside Got, then its cause's fix inline.
// Wiring rows lead with a plain line, then the same Do-this box.

import { Check, CheckCircle2, X, XCircle } from "lucide-react"
import { testLines } from "@/lib/format"
import { lineFix, plainWhat, typeThis, wherePlain, whereText } from "@/lib/fix-plan"
import type { CheckResult, Finding } from "@/lib/types"
import { bySeverity, DoThis, ExpectedGot, FoundDetails, LineSentence, RuleChip, SevIcon, TestsHeader } from "./shared"

export function TestsA({ tests, findings, targetFlowId }: { tests: CheckResult[]; findings: Finding[]; targetFlowId?: string }) {
  if (!tests.length) return null
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <TestsHeader tests={tests} targetFlowId={targetFlowId} />
      <div className="divide-y divide-border">
        {tests.map((t, i) => (
          <div key={`${t.name}-${i}`} className="space-y-3 px-4 py-3.5">
            <div className="flex items-center gap-2">
              {t.status === "pass" ? <CheckCircle2 className="h-4 w-4 text-pass" /> : <XCircle className="h-4 w-4 text-fail" />}
              <span className="text-sm font-medium">{t.name}</span>
            </div>
            {t.error && <p className="pl-6 text-sm text-fail">{t.error}</p>}
            <div className="space-y-3 pl-6">
              {testLines(t).map((l, j) => {
                if (l.pass)
                  return (
                    <p key={j} className="flex items-center gap-2 text-sm">
                      <Check className="h-4 w-4 text-pass" strokeWidth={2.5} />
                      <code className="font-mono text-xs">{l.path}</code>
                      {l.match && <span className="text-xs text-muted-foreground">({l.match})</span>}
                      <span className="text-muted-foreground">{l.value}</span>
                    </p>
                  )
                const fx = lineFix(l, findings)
                return (
                  <div key={j} className="space-y-2.5 rounded-xl border border-border p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <X className="h-4 w-4 text-fail" strokeWidth={2.5} />
                      <code className="font-mono text-sm font-semibold">{l.path}</code>
                      {l.match && <span className="text-xs text-muted-foreground">({l.match})</span>}
                      <span className="ml-auto flex gap-1.5">
                        {l.rule && <RuleChip rule={l.rule} />}
                        {fx?.cause && <RuleChip rule={fx.cause.rule} />}
                      </span>
                    </div>
                    <ExpectedGot l={l} />
                    <LineSentence l={l} />
                    {fx && <DoThis where={whereText(fx.where)} id={fx.where.id} type={fx.type} fix={fx.fix} cause={fx.cause} />}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function FindingsA({ findings, tests }: { findings: Finding[]; tests: CheckResult[] }) {
  if (!findings.length) return null
  const breaks = (f: Finding) => tests.flatMap((t) => testLines(t)).filter((l) => lineFix(l, findings)?.cause === f).map((l) => l.path)
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="border-b border-border bg-muted px-4 py-2.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Wiring problems ({findings.length})
      </div>
      <div className="divide-y divide-border">
        {[...findings].sort(bySeverity).map((f, i) => {
          const warn = f.severity !== "error"
          const w = wherePlain(f)
          const b = breaks(f)
          return (
            <div key={`${f.rule}-${i}`} className="space-y-2 px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <SevIcon warn={warn} />
                <RuleChip rule={f.rule} warn={warn} />
                <span className="text-sm font-semibold">{plainWhat(f)}</span>
              </div>
              <p className="pl-6 text-xs text-muted-foreground">{f.title}</p>
              {b.length > 0 && <p className="pl-6 text-xs font-medium text-fail">Breaks the answer: {b.join(", ")}</p>}
              <div className="space-y-2 pl-6">
                <DoThis where={whereText(w)} id={w.id} type={typeThis(f)} fix={f.fix} />
                <FoundDetails found={f.found} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

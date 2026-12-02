"use client"
// Option C · By step: one card per step to open in Studio. Each fix appears once, with everything it explains
// (wiring problems and failed answers) listed under it.

import { X } from "lucide-react"
import { cn } from "@/lib/utils"
import { plainWhat } from "@/lib/fix-plan"
import type { CheckResult, Finding } from "@/lib/types"
import { DoThis, FoundDetails, RuleChip } from "./shared"
import { TestsStrip, AnswerLine } from "./option-b"
import { fixItems, type FixItem } from "./plan"

export function ByStepC({ tests, findings, targetFlowId }: { tests: CheckResult[]; findings: Finding[]; targetFlowId?: string }) {
  const items = fixItems(tests, findings)
  const groups: { step: string; id?: string; items: FixItem[] }[] = []
  for (const it of items) {
    let g = groups.find((x) => x.step === it.where.step)
    if (!g) groups.push((g = { step: it.where.step, id: it.where.id, items: [] }))
    g.items.push(it)
    g.id ??= it.where.id
  }
  const stepOf = (t: string, p: string) => groups.find((g) => g.items.some((it) => it.answers.some((a) => a.test === t && a.line.path === p)))?.step ?? null
  return (
    <>
      <TestsStrip tests={tests} targetFlowId={targetFlowId} pointer={stepOf} />
      {groups.length > 0 && (
        <div className="space-y-3">
          <div className="px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Fix by step ({groups.length} steps · {items.length} fixes)
          </div>
          {groups.map((g) => {
            const answers = g.items.reduce((n, it) => n + it.answers.length, 0)
            const warnOnly = g.items.every((it) => it.warn)
            return (
              <div key={g.step} className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border bg-muted px-4 py-3">
                  <span className="text-base font-bold">{g.step}</span>
                  {g.id && <code className="font-mono text-xs text-muted-foreground">{g.id}</code>}
                  <span className={cn("ml-auto text-xs font-semibold", warnOnly ? "text-warn" : "text-fail")}>
                    {g.items.length} {g.items.length === 1 ? "fix" : "fixes"}
                    {answers > 0 && ` · fixes ${answers} failed ${answers === 1 ? "answer" : "answers"}`}
                  </span>
                </div>
                <div className="divide-y divide-border">
                  {g.items.map((it) => (
                    <div key={it.key} className="space-y-2.5 px-4 py-3.5">
                      <DoThis where={it.where.field} type={it.type} fix={it.fix} />
                      <ul className="space-y-2 pl-1">
                        {it.answers.map((a, j) => (
                          <li key={j} className="flex gap-2">
                            <X className="mt-0.5 h-4 w-4 shrink-0 text-fail" strokeWidth={2.5} />
                            <AnswerLine test={a.test} l={a.line} />
                          </li>
                        ))}
                        {it.finding && (
                          <li className="flex gap-2">
                            <span className={cn("mt-0.5 w-4 shrink-0 text-center text-sm font-bold", it.warn ? "text-warn" : "text-fail")}>{it.warn ? "⚠" : "✗"}</span>
                            <div className="min-w-0 space-y-0.5">
                              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                                {plainWhat(it.finding)}
                                <RuleChip rule={it.finding.rule} warn={it.warn} />
                              </p>
                              <p className="text-xs text-muted-foreground">{it.finding.title}</p>
                              <FoundDetails found={it.finding.found} />
                            </div>
                          </li>
                        )}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

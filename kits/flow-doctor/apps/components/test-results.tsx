"use client"

import { CheckCircle2, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { lineParts, shortId, testLines } from "@/lib/format"
import type { CheckResult } from "@/lib/types"

export function TestResults({ tests, targetFlowId }: { tests: CheckResult[]; targetFlowId?: string }) {
  if (!tests.length) return null

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
      <div className="border-b border-white/10 bg-white/[0.03] px-4 py-2.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Tests ({tests.filter((t) => t.status === "pass").length} of {tests.length} passed)
        {targetFlowId && (
          <span className="normal-case tracking-normal" title={targetFlowId}>
            {" "}
            · flow <span className="font-mono">{shortId(targetFlowId)}</span>
          </span>
        )}
      </div>
      <div className="divide-y divide-white/5">
        {tests.map((t, i) => {
          const ok = t.status === "pass"
          return (
            <div key={`${t.name}-${i}`} className="space-y-2 px-4 py-3.5">
              <div className="flex items-center gap-2">
                {ok ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-rose-400" />}
                <span className="text-sm font-medium">{t.name}</span>
              </div>
              {t.error && <p className="pl-6 text-sm text-rose-400">{t.error}</p>}
              <ul className="space-y-3 pl-6">
                {testLines(t).map((l, j) => {
                  const p = lineParts(l)
                  return (
                    <li key={j} className="grid grid-cols-[16px_1fr] gap-x-2 gap-y-1 text-sm">
                      <span className={cn("font-mono text-xs leading-5", l.pass ? "text-emerald-400" : "text-rose-400")}>{l.pass ? "✓" : "✗"}</span>
                      <div className="min-w-0 space-y-1">
                        <div>
                          <code className="font-mono text-xs">{l.path}</code>
                          {l.match && <span className="text-xs text-muted-foreground"> ({l.match})</span>}
                        </div>
                        <div className={l.pass ? "text-muted-foreground" : "text-rose-300"}>
                          {p.text}
                          {p.code !== undefined && (
                            <code className="mx-0.5 rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-xs text-rose-200 [overflow-wrap:anywhere]">{p.code}</code>
                          )}
                          {p.after}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
    </div>
  )
}

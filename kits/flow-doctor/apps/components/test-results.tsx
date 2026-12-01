"use client"

import { CheckCircle2, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import type { CheckResult } from "@/lib/types"

const show = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v))

export function TestResults({ tests }: { tests: CheckResult[] }) {
  if (!tests.length) return null

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
      <div className="border-b border-white/10 bg-white/[0.03] px-4 py-2.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Tests ({tests.filter((t) => t.status === "pass").length} of {tests.length} passed)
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
              {t.error && <p className="pl-6 text-sm text-rose-400">Could not run your flow: {t.error}</p>}
              <ul className="space-y-1 pl-6">
                {t.verdicts.map((v, j) => (
                  <li key={j} className="text-sm">
                    <span className={cn("font-mono text-xs", v.pass ? "text-emerald-400" : "text-rose-400")}>{v.pass ? "✓" : "✗"}</span>{" "}
                    <code className="font-mono text-xs">{v.path}</code>{" "}
                    <span className="text-muted-foreground">({v.match})</span>
                    {v.pass ? (
                      <span className="text-muted-foreground"> {show(v.actual)}</span>
                    ) : (
                      <span className="text-rose-300">
                        {" "}
                        {v.rule ? `${v.rule}: ` : ""}
                        {v.reason}
                      </span>
                    )}
                  </li>
                ))}
                {t.leaks
                  .filter((l) => !t.verdicts.some((v) => v.path === l.path))
                  .map((l, j) => (
                    <li key={`leak-${j}`} className="text-sm text-rose-300">
                      <span className="font-mono text-xs text-rose-400">✗</span> <code className="font-mono text-xs">{l.path}</code> {l.rule}: returned{" "}
                      <code className="font-mono text-xs">{l.value}</code> instead of a value
                    </li>
                  ))}
              </ul>
            </div>
          )
        })}
      </div>
    </div>
  )
}

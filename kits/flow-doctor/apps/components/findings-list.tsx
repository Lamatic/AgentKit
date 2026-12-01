"use client"

import { AlertTriangle, Wrench, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Finding } from "@/lib/types"

export function FindingsList({ findings }: { findings: Finding[] }) {
  if (!findings.length) return null
  const ordered = [...findings].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1))

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="border-b border-border bg-muted px-4 py-2.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Wiring problems ({findings.length})
      </div>
      <div className="divide-y divide-border">
        {ordered.map((f, i) => {
          const error = f.severity === "error"
          return (
            <div key={`${f.rule}-${i}`} className="space-y-2 px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                {error ? <XCircle className="h-4 w-4 shrink-0 text-fail" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-warn" />}
                <span
                  className={cn(
                    "rounded-md px-2 py-0.5 font-mono text-xs font-semibold",
                    error ? "bg-fail-soft text-fail" : "bg-warn-soft text-warn",
                  )}
                >
                  {f.rule}
                </span>
                <span className="text-sm font-medium">{f.title}</span>
              </div>
              <p className="pl-6 text-xs text-muted-foreground">{f.where}</p>
              <div className="space-y-2 pl-6">
                <div className="flex items-start gap-2 rounded-lg border border-fix-rule bg-fix px-3 py-2 text-sm leading-relaxed">
                  <Wrench className="mt-1 h-3.5 w-3.5 shrink-0 text-brand" />
                  <span className="whitespace-pre-wrap">
                    <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wide text-brand">Fix</span>
                    {f.fix}
                  </span>
                </div>
                <details className="group px-1 text-xs text-muted-foreground">
                  <summary className="cursor-pointer list-none select-none text-[11px] font-semibold uppercase tracking-wide hover:text-foreground [&::-webkit-details-marker]:hidden">
                    <span className="inline-block transition-transform group-open:rotate-90">›</span> Found
                  </summary>
                  <code className="mt-1.5 block whitespace-pre-wrap rounded-md bg-code px-2.5 py-2 font-mono leading-relaxed [overflow-wrap:anywhere]">{f.found}</code>
                </details>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

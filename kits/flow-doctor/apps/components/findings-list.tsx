"use client"

import { AlertTriangle, Wrench, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Finding } from "@/lib/types"

export function FindingsList({ findings }: { findings: Finding[] }) {
  if (!findings.length) return null
  const ordered = [...findings].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1))

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
      <div className="border-b border-white/10 bg-white/[0.03] px-4 py-2.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Wiring problems ({findings.length})
      </div>
      <div className="divide-y divide-white/5">
        {ordered.map((f, i) => {
          const error = f.severity === "error"
          return (
            <div key={`${f.rule}-${i}`} className="space-y-2 px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                {error ? <XCircle className="h-4 w-4 shrink-0 text-rose-400" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />}
                <span
                  className={cn(
                    "rounded-md px-2 py-0.5 font-mono text-xs font-semibold",
                    error ? "bg-rose-500/15 text-rose-400" : "bg-amber-500/15 text-amber-400",
                  )}
                >
                  {f.rule}
                </span>
                <span className="text-sm font-medium">{f.title}</span>
              </div>
              <p className="pl-6 text-xs text-muted-foreground">{f.where}</p>
              <div className="space-y-2 pl-6">
                <div className="flex items-start gap-2 rounded-lg border border-teal-500/25 bg-teal-500/[0.08] px-3 py-2 text-sm leading-relaxed">
                  <Wrench className="mt-1 h-3.5 w-3.5 shrink-0 text-teal-400" />
                  <span className="whitespace-pre-wrap">
                    <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wide text-teal-400">Fix</span>
                    {f.fix}
                  </span>
                </div>
                <details className="group px-1 text-xs text-muted-foreground">
                  <summary className="cursor-pointer list-none select-none text-[11px] font-semibold uppercase tracking-wide hover:text-foreground [&::-webkit-details-marker]:hidden">
                    <span className="inline-block transition-transform group-open:rotate-90">›</span> Found
                  </summary>
                  <code className="mt-1.5 block whitespace-pre-wrap rounded-md bg-black/30 px-2.5 py-2 font-mono leading-relaxed [overflow-wrap:anywhere]">{f.found}</code>
                </details>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

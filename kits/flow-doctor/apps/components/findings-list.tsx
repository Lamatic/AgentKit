"use client"

import type { ReactNode } from "react"
import { AlertTriangle, XCircle } from "lucide-react"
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
              <div className="space-y-1.5 pl-6">
                <Row label="Found">
                  <code className="font-mono text-xs break-all">{f.found}</code>
                </Row>
                <Row label="Fix">{f.fix}</Row>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[48px_1fr] gap-2 text-sm leading-relaxed">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="whitespace-pre-wrap">{children}</span>
    </div>
  )
}

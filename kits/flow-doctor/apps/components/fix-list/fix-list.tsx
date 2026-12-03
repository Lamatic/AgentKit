"use client"
// Fix list (picked in polish V4): one numbered card per thing to fix, read as a checklist:
// ✗ What failed · Where · ✓ Do this. A failed answer and the wiring problem behind it share one card.

import { useRef, useState, type ReactNode } from "react"
import { AlertTriangle, Check, CheckCircle2, MapPin, X, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { testLines } from "@/lib/format"
import { plainWhat, whatLabel, whereText } from "@/lib/fix-plan"
import type { CheckResult, Finding } from "@/lib/types"
import { DoThis, FoundDetails, LineSentence, RuleChip, TestsHeader } from "./shared"
import { fixItems, itemFor, type FixItem } from "./plan"

export function TestsStrip({ tests, targetFlowId, pointer, onJump }: { tests: CheckResult[]; targetFlowId?: string; pointer: (test: string, path: string) => number | null; onJump: (n: number) => void }) {
  if (!tests.length) return null
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <TestsHeader tests={tests} targetFlowId={targetFlowId} />
      <div className="divide-y divide-border">
        {tests.map((t, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
            {t.status === "pass" ? <CheckCircle2 className="h-4 w-4 text-pass" /> : <XCircle className="h-4 w-4 text-fail" />}
            <span className="mr-2 font-medium">{t.name}</span>
            {t.error && <span className="text-fail">{t.error}</span>}
            {testLines(t).map((l, j) => {
              const to = l.pass ? null : pointer(t.name, l.path)
              const chip = cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs", l.pass ? "border-pass/40 text-pass" : "border-fail/40 bg-fail-soft text-fail")
              const body = (
                <>
                  {l.pass ? <Check className="h-3 w-3" strokeWidth={3} /> : <X className="h-3 w-3" strokeWidth={3} />}
                  <code className="font-mono">{l.path}</code>
                  {to && <span className="font-semibold">→ #{to}</span>}
                </>
              )
              // A failed answer with a card jumps to it; the href also works without JavaScript.
              return to ? (
                <a
                  key={j}
                  href={`#fix-${to}`}
                  onClick={(e) => {
                    e.preventDefault()
                    onJump(to)
                  }}
                  className={cn(chip, "cursor-pointer hover:border-fail focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-card")}
                >
                  {body}
                </a>
              ) : (
                <span key={j} className={chip}>
                  {body}
                </span>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

export function AnswerLine({ test, l }: { test: string; l: FixItem["answers"][number]["line"] }) {
  return (
    <div className="space-y-1">
      <p className="text-sm">
        <span className="text-muted-foreground">Answer check “{test}”: </span>
        <code className="font-mono font-semibold">{l.path}</code> expected <code className="rounded bg-muted px-1.5 font-mono font-semibold">{l.expected ?? "a value"}</code>, got{" "}
        <code className="rounded bg-fail-soft px-1.5 font-mono font-semibold text-fail [overflow-wrap:anywhere]">{l.returned ?? "a different value"}</code>
      </p>
      <LineSentence l={l} />
    </div>
  )
}

function Row({ icon, label, tone, children }: { icon: ReactNode; label: string; tone: string; children: ReactNode }) {
  return (
    <>
      <dt className={cn("flex items-start gap-1.5 pt-0.5 text-[11px] font-bold uppercase tracking-wide", tone)}>
        {icon}
        {label}
      </dt>
      <dd className="min-w-0">{children}</dd>
    </>
  )
}

export function FixList({ tests, findings, targetFlowId }: { tests: CheckResult[]; findings: Finding[]; targetFlowId?: string }) {
  const items = fixItems(tests, findings)
  const [flash, setFlash] = useState<number | null>(null)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Bring card n into view below the sticky header (its scroll margin), focus it, and flash it.
  const jump = (n: number) => {
    const card = document.getElementById(`fix-${n}`)
    if (!card) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    card.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" })
    card.focus({ preventScroll: true })
    history.replaceState(null, "", `#fix-${n}`)
    setFlash(n)
    clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setFlash(null), 1200)
  }

  return (
    <>
      <TestsStrip
        tests={tests}
        targetFlowId={targetFlowId}
        pointer={(t, p) => {
          const n = itemFor(items, t, p)
          return n >= 0 ? n + 1 : null
        }}
        onJump={jump}
      />
      {items.length > 0 && (
        <div className="space-y-3">
          <div className="px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">To fix ({items.length})</div>
          {items.map((it, i) => {
            const f = it.finding
            return (
              <div
                key={it.key}
                id={`fix-${i + 1}`}
                tabIndex={-1}
                className={cn("flex scroll-mt-24 gap-3 rounded-2xl border border-border bg-card p-4 outline-none transition-shadow duration-300", flash === i + 1 && "ring-2 ring-brand")}
              >
                <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold", it.warn ? "bg-warn-soft text-warn" : "bg-fail-soft text-fail")}>{i + 1}</span>
                <dl className="grid min-w-0 flex-1 grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-[104px_minmax(0,1fr)]">
                  <Row icon={it.warn ? <AlertTriangle className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" strokeWidth={3} />} label={whatLabel(it)} tone={it.warn ? "text-warn" : "text-fail"}>
                    <div className="space-y-2">
                      {it.answers.map((a, j) => <AnswerLine key={j} test={a.test} l={a.line} />)}
                      {f && (
                        <div className="space-y-0.5">
                          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                            {it.answers.length > 0 && <span className="font-normal text-muted-foreground">Cause:</span>}
                            {plainWhat(f)}
                            <RuleChip rule={f.rule} warn={it.warn} />
                          </p>
                          <p className="text-xs text-muted-foreground">{f.title}</p>
                        </div>
                      )}
                      {!f && it.answers[0]?.line.rule && <RuleChip rule={it.answers[0].line.rule} />}
                    </div>
                  </Row>
                  <Row icon={<MapPin className="h-3.5 w-3.5" />} label="Where" tone="text-muted-foreground">
                    <p className="text-sm">
                      <b className="font-semibold">{whereText(it.where)}</b>
                      {it.where.id && <code className="ml-2 font-mono text-xs text-muted-foreground">{it.where.id}</code>}
                    </p>
                  </Row>
                  <Row icon={<Check className="h-3.5 w-3.5" strokeWidth={3} />} label="Do this" tone="text-brand">
                    <DoThis type={it.type} fix={it.fix} title={false} />
                    {f && <FoundDetails found={f.found} />}
                  </Row>
                </dl>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

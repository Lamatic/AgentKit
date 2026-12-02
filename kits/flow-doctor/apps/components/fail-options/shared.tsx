"use client"
// Pieces shared by the V4 failure-display options (?fail=a|b|c). Temporary until one option is picked.

import { useState } from "react"
import { AlertTriangle, Check, Copy, Wrench, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { lineParts, shortId, type TestLine } from "@/lib/format"
import type { TypeThis } from "@/lib/fix-plan"
import type { CheckResult, Finding } from "@/lib/types"

export function CopyCode({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {}
  }
  return (
    <span className="inline-flex max-w-full items-stretch overflow-hidden rounded-md border border-fix-rule bg-card">
      <code className="px-2 py-1 font-mono text-[13px] font-semibold text-foreground [overflow-wrap:anywhere]">{text}</code>
      <button type="button" onClick={copy} className="inline-flex shrink-0 items-center gap-1 border-l border-fix-rule px-2 text-xs font-medium text-brand hover:bg-brand-soft">
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Copied" : "Copy"}
      </button>
    </span>
  )
}

/** The one action every failure ends in: where, what to type, and the verbatim Fix. */
export function DoThis({ where, id, type, fix, cause, className, title = true }: { where?: string; id?: string; type?: TypeThis | null; fix: string; cause?: Finding; className?: string; title?: boolean }) {
  return (
    <div className={cn("space-y-2 rounded-xl border-2 border-brand bg-fix px-3.5 py-3", className)}>
      {title && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-brand">
          <Wrench className="h-3.5 w-3.5" />
          Do this
          {cause && <span className="font-mono normal-case tracking-normal text-muted-foreground">fixes {cause.rule}</span>}
        </div>
      )}
      {where && (
        <p className="text-sm">
          <span className="text-muted-foreground">In Studio: </span>
          <b className="font-semibold">{where}</b>
          {id && <code className="ml-2 font-mono text-xs text-muted-foreground">{id}</code>}
        </p>
      )}
      {type && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
          <span className="text-muted-foreground">Type</span>
          <CopyCode text={type.to} />
          {type.from && (
            <span className="text-xs text-muted-foreground">
              instead of <s className="font-mono [overflow-wrap:anywhere]">{type.from}</s>
            </span>
          )}
        </div>
      )}
      <p className="text-sm leading-relaxed">
        <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wide text-brand">Fix</span>
        {fix}
      </p>
    </div>
  )
}

export function RuleChip({ rule, warn }: { rule: string; warn?: boolean }) {
  return <span className={cn("rounded-md px-2 py-0.5 font-mono text-xs font-semibold", warn ? "bg-warn-soft text-warn" : "bg-fail-soft text-fail")}>{rule}</span>
}

export const SevIcon = ({ warn }: { warn?: boolean }) =>
  warn ? <AlertTriangle className="h-4 w-4 shrink-0 text-warn" /> : <XCircle className="h-4 w-4 shrink-0 text-fail" />

export function ExpectedGot({ l }: { l: TestLine }) {
  const got = l.returned ?? lineParts(l).text
  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-border text-sm sm:grid-cols-2">
      <div className="space-y-0.5 bg-card px-3 py-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Expected</div>
        <div className="font-mono font-semibold">{l.expected ?? "a value"}</div>
      </div>
      <div className="space-y-0.5 border-t border-border bg-fail-soft px-3 py-2 sm:border-t-0 sm:border-l">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-fail">Got</div>
        <div className="font-mono font-semibold text-fail [overflow-wrap:anywhere]">{got}</div>
      </div>
    </div>
  )
}

/** The verbatim lineParts sentence, kept as a secondary line. */
export function LineSentence({ l }: { l: TestLine }) {
  const p = lineParts(l)
  return (
    <p className="text-xs text-muted-foreground">
      {p.text}
      {p.code !== undefined && <code className="font-mono [overflow-wrap:anywhere]">{p.code}</code>}
      {p.after}
    </p>
  )
}

export function TestsHeader({ tests, targetFlowId }: { tests: CheckResult[]; targetFlowId?: string }) {
  return (
    <div className="border-b border-border bg-muted px-4 py-2.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
      Tests ({tests.filter((t) => t.status === "pass").length} of {tests.length} passed)
      {targetFlowId && (
        <span className="normal-case tracking-normal" title={targetFlowId}>
          {" "}
          · flow <span className="font-mono">{shortId(targetFlowId)}</span>
        </span>
      )}
    </div>
  )
}

export function FoundDetails({ found }: { found: string }) {
  return (
    <details className="group px-1 text-xs text-muted-foreground">
      <summary className="cursor-pointer list-none select-none text-[11px] font-semibold uppercase tracking-wide hover:text-foreground [&::-webkit-details-marker]:hidden">
        <span className="inline-block transition-transform group-open:rotate-90">›</span> Found
      </summary>
      <code className="mt-1.5 block whitespace-pre-wrap rounded-md bg-code px-2.5 py-2 font-mono leading-relaxed [overflow-wrap:anywhere]">{found}</code>
    </details>
  )
}

export const bySeverity = (a: Finding, b: Finding) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1)

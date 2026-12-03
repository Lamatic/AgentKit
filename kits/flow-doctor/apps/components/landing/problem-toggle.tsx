"use client"
// Landing "Problem" section: Without / With Flow Doctor, on the real broken example.

import { useState } from "react"
import { Check, CheckCircle2, MapPin, X, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { DoThis, RuleChip } from "@/components/fix-list/shared"

const LIT = "workflow.codeNode_1.output.word_count"

export function ProblemToggle() {
  const [withFd, setWithFd] = useState(false)
  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-lg border border-border bg-card p-1" role="tablist" aria-label="Compare">
        {[false, true].map((v) => (
          <button
            key={String(v)}
            type="button"
            role="tab"
            aria-selected={withFd === v}
            onClick={() => setWithFd(v)}
            className={cn("rounded-md px-4 py-1.5 text-sm", withFd === v ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {v ? "With Flow Doctor" : "Without"}
          </button>
        ))}
      </div>

      {!withFd ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="min-w-0 space-y-3 rounded-2xl border border-border bg-card p-5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">The run in Studio</div>
            <div className="flex items-center gap-2 text-2xl font-extrabold text-pass">
              <CheckCircle2 className="h-6 w-6" /> Success
            </div>
            <p className="text-sm text-muted-foreground">Word Count · 7 steps · every step test passed</p>
          </div>
          <div className="min-w-0 space-y-3 rounded-2xl border border-border bg-card p-5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">What the caller gets</div>
            <pre className="whitespace-pre-wrap rounded-lg border border-fail/40 bg-fail-soft px-3 py-2.5 font-mono text-[13px] text-fail [overflow-wrap:anywhere]">{"{ \"word_count\": \""}{LIT.split(".").map((part, k, all) => (<span key={k}>{part}{k < all.length - 1 && <>.<wbr /></>}</span>))}{"\" }"}</pre>
            <p className="text-sm">
              Expected <code className="rounded bg-muted px-1.5 font-mono font-semibold">11</code>. Nothing turned red.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-md border-2 border-fail px-2.5 py-0.5 text-xl font-extrabold tracking-wide text-fail">
              <XCircle className="h-5 w-5" /> FAIL
            </span>
            <span className="text-sm text-muted-foreground">Word Count (broken) · 5 errors · 3 warnings · 0 of 1 tests passed</span>
          </div>
          <div className="flex gap-3 rounded-xl border border-border p-4">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-fail-soft text-sm font-bold text-fail">1</span>
            <dl className="grid min-w-0 flex-1 grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-[104px_minmax(0,1fr)]">
              <dt className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-fail"><X className="h-3.5 w-3.5" strokeWidth={3} />What failed</dt>
              <dd className="min-w-0 space-y-1 text-sm">
                <p>
                  <code className="font-mono font-semibold">word_count</code> expected <code className="rounded bg-muted px-1.5 font-mono font-semibold">11</code>, got{" "}
                  <code className="rounded bg-fail-soft px-1.5 font-mono font-semibold text-fail [overflow-wrap:anywhere]">{LIT}</code>
                </p>
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  <span className="font-normal text-muted-foreground">Cause:</span> Sends the variable&apos;s name as text, not its value. <RuleChip rule="FD-REF-1" />
                </p>
              </dd>
              <dt className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground"><MapPin className="h-3.5 w-3.5" />Where</dt>
              <dd className="text-sm font-semibold">API Response step → Output mapping</dd>
              <dt className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-brand"><Check className="h-3.5 w-3.5" strokeWidth={3} />Do this</dt>
              <dd className="min-w-0">
                <DoThis
                  title={false}
                  type={{ to: "{{codeNode_1.output.word_count}}", from: LIT }}
                  fix="Use {{codeNode_1.output.word_count}} — outside code nodes this text is passed through literally."
                />
              </dd>
            </dl>
          </div>
        </div>
      )}
    </div>
  )
}

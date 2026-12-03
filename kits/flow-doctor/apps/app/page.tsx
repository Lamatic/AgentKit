import Link from "next/link"
import { ArrowDown, CheckCircle2, FlaskConical, XCircle } from "lucide-react"
import { ProblemToggle } from "@/components/landing/problem-toggle"
import { DemoWindow } from "@/components/landing/demo-window"

// Landing: hero → problem (Without / With) → the app on the broken example → Try it.
export default function Home() {
  return (
    <main className="mx-auto max-w-6xl space-y-24 px-4 pb-24 pt-14 sm:px-6 sm:pt-20">
      {/* Hero */}
      <section className="flex flex-col items-center space-y-6 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-pass">
            <CheckCircle2 className="h-4 w-4" /> Studio test: Success
          </span>
          <span className="text-muted-foreground">→</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-fail/40 bg-fail-soft px-3 py-1 font-semibold text-fail">
            <XCircle className="h-4 w-4" /> Flow Doctor: FAIL
          </span>
        </div>
        <h1 className="mx-auto max-w-4xl text-4xl font-extrabold leading-[1.05] tracking-tight text-balance sm:text-6xl">Catch the flow bugs that still test green.</h1>
        <p className="mx-auto max-w-4xl text-lg text-muted-foreground">Finds the wiring that returns empty or wrong output, and shows exactly what to type to fix it.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/app?example=broken" className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground hover:bg-primary/90">
            <FlaskConical className="h-4 w-4" /> Try it on a broken flow
          </Link>
          <a href="#demo" className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-5 py-3 font-semibold hover:bg-muted">
            See an example <ArrowDown className="h-4 w-4" />
          </a>
        </div>
      </section>

      {/* Problem */}
      <section className="space-y-5" aria-labelledby="problem">
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand">The problem</p>
          <h2 id="problem" className="text-3xl font-extrabold tracking-tight">The run says success. The answer is wrong.</h2>
          <p className="max-w-2xl text-muted-foreground">A name written the wrong way doesn&apos;t crash anything. It quietly becomes empty or literal text.</p>
        </div>
        <ProblemToggle />
      </section>

      {/* Demo */}
      <section id="demo" className="scroll-mt-24 space-y-5" aria-labelledby="demo-h">
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand">The app</p>
          <h2 id="demo-h" className="text-3xl font-extrabold tracking-tight">Every failure. Where it is. What to type.</h2>
        </div>
        <DemoWindow />
      </section>

      {/* Closing CTA */}
      <section className="flex flex-col items-start gap-5 rounded-2xl border border-border bg-card p-8 sm:flex-row sm:items-center sm:justify-between sm:p-10">
        <div className="space-y-1.5">
          <h2 className="text-3xl font-extrabold tracking-tight">Point it at your flow.</h2>
          <p className="text-muted-foreground">Export from Studio, drop the folder, read the fixes.</p>
        </div>
        <Link href="/app" className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground hover:bg-primary/90">
          Try it
        </Link>
      </section>
    </main>
  )
}

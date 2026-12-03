import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowDown, ArrowRight } from "lucide-react"

export const metadata = { title: "How we built it · Flow Doctor" }

// Titles come from the kit (scripts' TITLES and agent.md); fixes are the strings the rules return.
const RULES: { id: string; sev: "error" | "warning"; title: string; fix: string }[] = [
  { id: "FD-REF-1", sev: "error", title: "Reference written in code syntax outside a code node", fix: "Use {{codeNode_1.output.word_count}} — outside code nodes this text is passed through literally." },
  { id: "FD-REF-2", sev: "error", title: "Reference to a step that does not exist (silently empty)", fix: "No step with id \"codeNode_9\" in this flow … Pick the step from the variable picker." },
  { id: "FD-REF-3", sev: "warning", title: "Suspicious reference syntax", fix: "Check this reference: outside code, wrap step.output.field in double braces; inside code, prefix it with the workflow object." },
  { id: "FD-FILE-1", sev: "error", title: "Referenced file is missing", fix: "Add prompts/… to the kit, or fix the path." },
  { id: "FD-BR-1", sev: "error", title: "Branch step has no branches configured", fix: "Re-create the branches in Studio so each drawn path has a rule." },
  { id: "FD-EDGE-1", sev: "error", title: "Connection points at a step that does not exist", fix: "Delete the connection or restore the step." },
  { id: "FD-EDGE-2", sev: "warning", title: "Step can never run (not connected to the trigger)", fix: "Connect it, or delete it if unused." },
  { id: "FD-CRED-1", sev: "warning", title: "Placeholder credential", fix: "Select a real credential in Studio before deploying." },
  { id: "FD-MODEL-1", sev: "warning", title: "Retired model", fix: "Retired 2025-10-22. Pick a current model in Studio." },
  { id: "FD-RUN-1", sev: "error", title: "A response field that holds a variable path instead of data", fix: "Map this field with double braces around the step's output in the response step." },
  { id: "FD-RUN-2", sev: "error", title: "Actual output does not match the expectation", fix: "Expected 11, got 12. Fix the step, or the expectation." },
]

const PROOF = [
  ["37", "automated tests"],
  ["322", "public flows scanned · 45 findings"],
  ["97.9%", "precision · 46 of 47 graded findings"],
  ["13 / 13", "findings confirmed · Dec 2026 survey of real kits"],
  ["=", "live results identical to offline"],
]

const TREE = `kits/flow-doctor/
├─ lamatic.config.ts      kit metadata, env keys, deploy link
├─ flows/
│  ├─ flow-doctor-audit.ts   Parse → References → Structure
│  └─ flow-doctor-check.ts   Match
├─ scripts/               the code steps, plain JavaScript
├─ tests/                 offline harness + 37 tests
└─ apps/                  this Next.js app`

function Section({ id, kicker, title, children }: { id: string; kicker: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-5" aria-labelledby={`${id}-h`}>
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand">{kicker}</p>
        <h2 id={`${id}-h`} className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h2>
      </div>
      {children}
    </section>
  )
}

const Node = ({ children, sub, tone = "step" }: { children: ReactNode; sub?: string; tone?: "step" | "io" | "out" }) => (
  <div className={tone === "io" ? "rounded-lg border border-dashed border-border px-3 py-2" : tone === "out" ? "rounded-lg border border-brand bg-brand-soft px-3 py-2" : "rounded-lg border border-border bg-muted px-3 py-2"}>
    <div className="text-sm font-semibold">{children}</div>
    {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
  </div>
)
const Arrow = () => <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />

export default function How() {
  return (
    <main className="mx-auto max-w-6xl space-y-20 px-4 pb-24 pt-14 sm:px-6">
      <header className="space-y-3">
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">How we built it</h1>
        <p className="text-lg text-muted-foreground">Two Lamatic flows, plain rules, no model.</p>
        <nav className="flex flex-wrap gap-2 pt-2 text-sm" aria-label="On this page">
          {[["architecture", "Architecture"], ["rules", "Rules"], ["runtime", "Runtime"], ["proof", "Proof"], ["ship", "Ships with the PR"], ["own", "Your flow"], ["limits", "Limits"]].map(([h, l]) => (
            <a key={h} href={`#${h}`} className="rounded-full border border-border bg-card px-3 py-1 text-muted-foreground hover:text-foreground">{l}</a>
          ))}
        </nav>
      </header>

      <Section id="architecture" kicker="Architecture" title="The app collects input. Two flows do the work.">
        <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Wiring audit · flow-doctor-audit</div>
            <div className="flex flex-wrap items-center gap-2">
              <Node tone="io" sub=".ts + prompt files">Exported flow</Node><Arrow />
              <Node sub="steps, connections, files">Parse</Node><Arrow />
              <Node sub="names that resolve to nothing">References</Node><Arrow />
              <Node sub="branches, reachability, credentials, models">Structure</Node><Arrow />
              <Node tone="io" sub="rule · where · fix">Findings</Node>
            </div>
          </div>
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Answer check · flow-doctor-check</div>
            <div className="flex flex-wrap items-center gap-2">
              <Node tone="io" sub="input + expectations">Test cases</Node><Arrow />
              <Node tone="io" sub="once per test, from the app">Your deployed flow</Node><Arrow />
              <Node sub="exact · numeric · contains · regex · exists">Match</Node><Arrow />
              <Node tone="io" sub="incl. variable names returned as data">Verdicts</Node>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <ArrowDown className="h-4 w-4 text-muted-foreground" />
            <Node tone="out" sub="PASS / FAIL · what failed · where · do this">One report</Node>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">No model grades anything. Same flow in, same report out.</p>
      </Section>

      <Section id="rules" kicker="The rules" title="Eleven checks, each with a fix.">
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr><th className="px-4 py-2.5">Rule</th><th className="px-4 py-2.5">What it catches</th><th className="px-4 py-2.5">Example fix</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {RULES.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className={r.sev === "error" ? "rounded-md bg-fail-soft px-2 py-0.5 font-mono text-xs font-semibold text-fail" : "rounded-md bg-warn-soft px-2 py-0.5 font-mono text-xs font-semibold text-warn"}>{r.id}</span>
                  </td>
                  <td className="px-4 py-3 font-medium">{r.title}</td>
                  <td className="px-4 py-3 text-muted-foreground">{r.fix}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="runtime" kicker="The runtime insight" title="A deployed code step only sees the steps it names.">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Studio test run</div>
            <div className="flex flex-wrap items-center gap-2"><Node>Parse</Node><Node>References</Node><Arrow /><Node tone="out">Structure</Node></div>
            <p className="text-sm">Every earlier step is passed in.</p>
          </div>
          <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Deployed run</div>
            <div className="flex flex-wrap items-center gap-2"><Node tone="io">Parse</Node><Node>{"{{References…}}"}</Node><Arrow /><Node tone="out">Structure</Node></div>
            <p className="text-sm">Only the trigger and the steps its code mentions in {"{{ }}"}.</p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">So the offline harness runs each code step the deployed way. It reproduced the live failure first, and live results now match offline field for field.</p>
      </Section>

      <Section id="proof" kicker="Proof" title="Counted, not claimed.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {PROOF.map(([n, l]) => (
            <div key={l} className="rounded-2xl border border-border bg-card p-4">
              <div className="text-3xl font-extrabold tracking-tight">{n}</div>
              <div className="mt-1 text-sm text-muted-foreground">{l}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section id="ship" kicker="Ships with the PR" title="An AgentKit kit, after the PR merges.">
        <div className="grid gap-4 lg:grid-cols-2">
          <pre className="overflow-x-auto rounded-2xl border border-border bg-card p-5 font-mono text-[13px] leading-relaxed">{TREE}</pre>
          <ol className="space-y-3">
            {[
              ["Deploy the two flows", "Import flow-doctor-audit and flow-doctor-check in Studio, then deploy both."],
              ["Set five env vars", "LAMATIC_API_URL · LAMATIC_PROJECT_ID · LAMATIC_API_KEY · FLOW_DOCTOR_AUDIT · FLOW_DOCTOR_CHECK"],
              ["Deploy the app", "The kit's Vercel button clones kits/flow-doctor/apps and asks for those values."],
              ["PR checks", "The repo's validate-pr workflow checks the kit layout and config."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-3 rounded-2xl border border-border bg-card p-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">{i + 1}</span>
                <div className="min-w-0"><div className="font-semibold">{t}</div><div className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{d}</div></div>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      <Section id="own" kicker="Your flow" title="Run it on your own flow.">
        <ol className="grid gap-3 md:grid-cols-3">
          {[
            ["Export", "In Studio: ⋮ → Export on your flow."],
            ["Drop it in", "Open App and choose the exported folder, or paste the flow file."],
            ["Check answers", "Optional: Advanced → deployed flow ID + test cases → Run checks."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3 rounded-2xl border border-border bg-card p-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">{i + 1}</span>
              <div><div className="font-semibold">{t}</div><div className="text-sm text-muted-foreground">{d}</div></div>
            </li>
          ))}
        </ol>
        <Link href="/app" className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:bg-primary/90">Open the app</Link>
      </Section>

      <Section id="limits" kicker="Limits" title="What it doesn't do.">
        <ul className="grid gap-3 md:grid-cols-2">
          {[
            "Reads exported flows. It doesn't fetch a flow from a project by ID.",
            "The missing-file check needs the folder upload.",
            "The retired-model list is short, dated and conservative.",
            "The answer check calls your flow with the same project key, so it must be deployed in that project.",
          ].map((t) => (
            <li key={t} className="rounded-2xl border border-border bg-card p-4 text-sm">{t}</li>
          ))}
        </ul>
      </Section>
    </main>
  )
}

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

type StreamStep = { t: string; s: string; who?: "App" | "Lamatic flow"; io?: boolean }

/** One work stream: its own card, number and accent, steps top to bottom. */
function Stream({ n, name, flow, io, needs, tone, steps }: { n: number; name: string; flow: string; io: string; needs: string; tone: "brand" | "stream"; steps: StreamStep[] }) {
  const accent = tone === "brand" ? { border: "border-brand/50", badge: "bg-brand text-primary-foreground", soft: "bg-brand-soft", text: "text-brand" } : { border: "border-stream/50", badge: "bg-stream text-background", soft: "bg-stream-soft", text: "text-stream" }
  return (
    <div className={`overflow-hidden rounded-2xl border-2 ${accent.border} bg-card`}>
      <div className={`space-y-2 px-5 py-4 ${accent.soft}`}>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold ${accent.badge}`}>{n}</span>
          <div className="min-w-0">
            <div className="text-lg font-extrabold leading-tight">{name}</div>
            <div className="font-mono text-xs text-muted-foreground">{flow}</div>
          </div>
          <span className={`ml-auto rounded-full border border-current px-2.5 py-0.5 text-xs font-semibold ${accent.text}`}>Runs on its own</span>
        </div>
        <p className="text-sm font-semibold">{io}</p>
        <p className="text-xs text-muted-foreground">{needs}</p>
      </div>
      <ol className="space-y-1.5 px-5 py-4">
        {steps.map((st, k) => (
          <li key={st.t} className="space-y-1.5">
            {k > 0 && <ArrowDown className="mx-auto h-4 w-4 text-muted-foreground" />}
            <div className={st.io ? "rounded-lg border border-dashed border-border px-3 py-2" : "rounded-lg border border-border bg-muted px-3 py-2"}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{st.t}</span>
                {st.who && <span className="rounded border border-border bg-card px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{st.who}</span>}
              </div>
              <div className="text-xs text-muted-foreground">{st.s}</div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function How() {
  return (
    <main className="mx-auto max-w-6xl space-y-20 px-4 pb-24 pt-14 sm:px-6">
      <header className="space-y-3">
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">How we built it</h1>
        <p className="text-lg text-muted-foreground">Two Lamatic flows, plain rules, no model.</p>
        <nav className="flex flex-wrap gap-2 pt-2 text-sm" aria-label="On this page">
          {[["architecture", "Architecture"], ["rules", "Rules"], ["runtime", "Runtime"], ["ship", "Ships with the PR"], ["own", "Your flow"], ["limits", "Limits"]].map(([h, l]) => (
            <a key={h} href={`#${h}`} className="rounded-full border border-border bg-card px-3 py-1 text-muted-foreground hover:text-foreground">{l}</a>
          ))}
        </nav>
      </header>

      <Section id="architecture" kicker="Architecture" title="Two separate checks. One report.">
        <div className="grid gap-5 md:grid-cols-2">
          <Stream
            n={1}
            name="Wiring audit"
            flow="flow-doctor-audit"
            io="Your exported flow files → wiring findings"
            needs="Needs only an upload"
            tone="brand"
            steps={[
              { t: "Upload", s: "the exported folder or flow file", who: "App", io: true },
              { t: "Parse", s: "steps, connections, files", who: "Lamatic flow" },
              { t: "References", s: "names that resolve to nothing", who: "Lamatic flow" },
              { t: "Structure", s: "branches, reachability, credentials, models", who: "Lamatic flow" },
              { t: "Findings", s: "rule · where · fix", io: true },
            ]}
          />
          <Stream
            n={2}
            name="Answer check"
            flow="flow-doctor-check"
            io="Your deployed flow + test cases → pass/fail per answer"
            needs="Needs only a flow ID and test cases"
            tone="stream"
            steps={[
              { t: "Test cases", s: "input + expectations", who: "App", io: true },
              { t: "Run your deployed flow", s: "the app calls it, once per test", who: "App" },
              { t: "Match", s: "flow-doctor-check only compares: exact · numeric · contains · regex · exists", who: "Lamatic flow" },
              { t: "Verdicts", s: "pass / fail per answer", io: true },
            ]}
          />
        </div>
        <div className="flex flex-col items-center gap-1">
          <svg viewBox="0 0 400 56" className="hidden h-14 w-full max-w-3xl text-muted-foreground md:block" aria-hidden="true">
            <defs><marker id="fd-arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor" /></marker></defs>
            <path d="M100 2 C100 34 200 22 200 50" fill="none" stroke="currentColor" strokeWidth="1.5" markerEnd="url(#fd-arr)" />
            <path d="M300 2 C300 34 200 22 200 50" fill="none" stroke="currentColor" strokeWidth="1.5" markerEnd="url(#fd-arr)" />
          </svg>
          <ArrowDown className="h-5 w-5 text-muted-foreground md:hidden" />
          <div className="rounded-xl border-2 border-brand bg-brand-soft px-5 py-3 text-center">
            <div className="font-extrabold">One report</div>
            <div className="text-xs text-muted-foreground">PASS / FAIL · what failed · where · do this</div>
          </div>
        </div>
        <p className="text-center text-sm text-muted-foreground">Run either check alone, or both. The report is the only place they meet. No model grades anything.</p>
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

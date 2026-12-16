import { ScoreWorkbench } from "@/components/score-workbench";

// The flow runs three model calls; give the server action room on Vercel.
export const maxDuration = 120;

export default function Page() {
  return (
    <main className="mx-auto max-w-6xl px-5 py-10 md:py-14">
      <header className="mb-10 border-b border-rule pb-8">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted">Lamatic AgentKit · Procurement</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight md:text-5xl">ToR Fit Scorer</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
          Score a CV against the Terms of Reference the way an evaluation panel would — using the ToR&apos;s own
          weighted criteria. Every claim is checked against your CV text, so the verdict and the draft Expression of
          Interest only rest on evidence you actually have.
        </p>
      </header>
      <ScoreWorkbench />
      <footer className="mt-16 border-t border-rule pt-6 text-sm text-muted">
        Decision support only — panels apply their own judgement and the issuing agency&apos;s procurement rules.
      </footer>
    </main>
  );
}

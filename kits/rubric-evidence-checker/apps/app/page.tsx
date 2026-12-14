import { Checker } from "@/components/checker";

export default function Page() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight">Rubric Evidence Checker</h1>
        <p className="mt-2 max-w-3xl text-slate-600">
          Paste your assignment rubric and your draft. For every criterion you get met, partial or missing, with
          the exact line of your draft that proves it. Each quote is checked against your draft in code, so a
          criterion only counts if the evidence is really there.
        </p>
      </header>
      <Checker />
      <footer className="mt-12 border-t border-slate-200 pt-4 text-sm text-slate-500">
        Feedback on rubric coverage only. It doesn&apos;t write your assignment or predict your grade. Built with
        Lamatic AgentKit.
      </footer>
    </main>
  );
}

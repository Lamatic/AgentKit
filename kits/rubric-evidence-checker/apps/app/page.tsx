import { Checker } from "@/components/checker";
import { FoolIt } from "@/components/fool-it";
import { ThemeSwitch } from "@/components/theme-switch";

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-5">
        <p className="font-serif text-xl font-semibold">Rubric Evidence Checker</p>
        <ThemeSwitch />
      </header>

      <main>
        <section className="max-w-3xl pb-10 pt-12 sm:pt-16">
          <h1 className="font-serif text-4xl font-semibold leading-[1.1] sm:text-5xl">
            No evidence, no marks.
          </h1>
          <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-ink-soft">
            Paste your rubric and your draft. Each criterion comes back met, partial or missing, with the line
            from your draft that proves it. That line is checked against your draft in code, so the AI can&apos;t
            give you credit for something you never wrote.
          </p>
        </section>

        <Checker />
        <FoolIt />
      </main>

      <footer className="mt-16 border-t border-line pt-5 text-sm text-ink-soft">
        Feedback on rubric coverage only. It doesn&apos;t write your assignment or predict your grade. Built with
        Lamatic AgentKit.
      </footer>
    </div>
  );
}

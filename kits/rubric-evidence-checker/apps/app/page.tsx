import { Checker } from "@/components/checker";
import { FoolIt } from "@/components/fool-it";
import { HowItWorks } from "@/components/how-it-works";
import { READER_ENV_KEY } from "@/lib/lamatic-client";
import { ThemeSwitch } from "@/components/theme-switch";

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-5">
        <p className="font-serif text-xl font-semibold">Rubric Evidence Checker</p>
        <ThemeSwitch />
      </header>

      <main>
        <Checker
          canRead={Boolean(process.env[READER_ENV_KEY])}
          intro={
            <section className="max-w-3xl pb-6 pt-12 sm:pt-16">
              <h1 className="font-serif text-4xl font-semibold leading-[1.1] sm:text-5xl">
                No evidence, no marks.
              </h1>
              <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-ink-soft">
                Your teacher marks your work from a list of points, called a rubric. This app shows which of those points
                your draft covers and which it misses, before you hand it in. It has to show the line that proves each one,
                and code checks that the line is really in your draft, so the AI can&apos;t make it up.
              </p>
            </section>
          }
        >
          <section className="pb-12">
            <HowItWorks />
          </section>
        </Checker>
        <FoolIt />
      </main>

      <footer className="mt-16 border-t border-line pt-5 text-sm text-ink-soft">
        Feedback on rubric coverage only. It doesn&apos;t write your assignment or predict your grade. Built with
        Lamatic AgentKit.
      </footer>
    </div>
  );
}

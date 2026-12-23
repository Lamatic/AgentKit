import type { ReactNode } from "react";
import { PenMark } from "./pen-mark";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="min-w-0 border-t border-line px-5 py-5 first:border-t-0 md:border-l md:border-t-0 md:first:border-l-0">
      <h2 className="text-sm font-medium text-ink-soft">{title}</h2>
      <div className="mt-2">{children}</div>
    </li>
  );
}

/** One criterion from the built-in example, followed from the rubric to the verdict. */
export function HowItWorks() {
  return (
    <ol className="grid rounded-md border border-line bg-paper md:grid-cols-3" aria-label="How it works, with one example">
      <Part title="1. A point on your teacher's list">
        <p className="font-medium leading-relaxed">Ends with a specific action plan for next time (20 marks)</p>
      </Part>
      <Part title="2. The best proof in your draft">
        <p className="font-serif text-[1.125rem] leading-relaxed">
          <mark className="box-decoration-clone bg-hl-partial px-0.5">Next time I want our team to work better together.</mark>
        </p>
      </Part>
      <Part title="3. What you're told">
        <div className="flex gap-3">
          <PenMark status="partial" />
          <p className="min-w-0 leading-relaxed">
            <span className="font-medium">Partial, so it counts as half.</span> There&apos;s an aim, but no plan. Name one thing
            you&apos;ll do and when.
          </p>
        </div>
      </Part>
    </ol>
  );
}

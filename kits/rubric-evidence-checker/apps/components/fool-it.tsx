"use client";

import { useState } from "react";
import { SAMPLE_DRAFT } from "@/lib/sample";
import { STATUS } from "@/lib/status";
import { checkResults } from "@/lib/verify";
import { HighlightedDraft } from "./highlighted-draft";
import { PenMark } from "./pen-mark";

const TRIES = [
  { label: "A real line", quote: "we agreed on the tables in the first week" },
  { label: "One word changed", quote: "we agreed on the tables in the second week" },
  { label: "A line nobody wrote", quote: "As Tuckman's model suggests, our team went through a storming stage" },
];

/**
 * Plays the AI's part: whatever is typed here is treated as evidence for a "met" and goes through
 * the same check as a real answer. No AI call, so it works without any keys.
 */
export function FoolIt() {
  const [quote, setQuote] = useState("");
  const result = quote.trim()
    ? checkResults(
        [{ id: "YOU", criterion: "", marks: null }],
        [{ criterion_id: "YOU", status: "met", evidence_quote: quote }],
        SAMPLE_DRAFT,
      ).results[0]
    : null;
  const accepted = result?.status === "met";

  return (
    <section aria-labelledby="fool-heading" className="mt-16 border-t border-line pt-10">
      <h2 id="fool-heading" className="font-serif text-3xl font-semibold">
        Try to fool it
      </h2>
      <p className="mt-2 max-w-[62ch] text-ink-soft">
        Pretend you&apos;re the AI and claim a line as evidence from this example draft. It goes through the same check
        as a real answer. No AI is used here, just code.
      </p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        <div className="overflow-hidden rounded-md border border-line">
          <HighlightedDraft draft={SAMPLE_DRAFT} results={result ? [result] : []} pulled={[]} />
        </div>

        <div>
          <label className="block">
            <span className="font-medium">Your &quot;evidence&quot;</span>
            <textarea
              className="mt-2 block h-28 w-full rounded-md border border-line bg-paper px-3 py-2.5 text-[15px] leading-relaxed text-ink placeholder:text-ink-soft/70 focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25"
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              maxLength={500}
              placeholder="Type a line, or pick one below"
            />
          </label>
          <div className="mt-2 flex flex-wrap gap-x-5">
            {TRIES.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => setQuote(t.quote)}
                className="min-h-11 text-sm font-medium underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink"
              >
                {t.label}
              </button>
            ))}
          </div>
          <div aria-live="polite" className="mt-4">
            {result && (
              <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3">
                <PenMark status={result.status} className="mt-0.5" />
                <div>
                  <p className="font-medium">{accepted ? "Counted" : `${STATUS[result.status].label}: earns nothing`}</p>
                  <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">
                    {accepted ? `That line is in the draft, in paragraph ${result.match.paragraph}.` : result.note}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

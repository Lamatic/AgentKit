import type { CheckOutcome } from "@/actions/orchestrate";
import { awardedMarks, STATUS, STATUS_ORDER } from "@/lib/status";
import type { CheckedResult } from "@/lib/verify";
import { HighlightedDraft } from "./highlighted-draft";
import { PenMark } from "./pen-mark";

type Success = Extract<CheckOutcome, { ok: true }>;

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function ScoreCircle({ percent }: { percent: number }) {
  return (
    <div className="relative grid h-28 w-36 shrink-0 place-items-center text-red-pen">
      {/* a slightly lopsided loop, like a circle drawn by hand around the mark */}
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 144 112" fill="none" aria-hidden="true">
        <path
          className="pen-circle"
          d="M88 10C52 4 14 22 10 54c-3 28 30 48 66 46 36-2 60-22 58-50C132 24 106 8 70 12"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
      <p className="relative font-serif text-5xl font-semibold tabular-nums">
        {percent}
        <span className="text-3xl">%</span>
      </p>
    </div>
  );
}

function Criterion({ r }: { r: CheckedResult }) {
  const s = STATUS[r.status];
  const got = awardedMarks(r);
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 border-t border-line py-5 first:border-t-0">
      <PenMark status={r.status} className="mt-0.5" />
      <div>
        <div className="flex items-start justify-between gap-4">
          <p className="font-medium leading-snug">
            <span className="mr-2 text-ink-soft">{r.id}</span>
            {r.criterion}
          </p>
          {got !== null && (
            <p className="shrink-0 font-serif text-lg tabular-nums text-red-pen" aria-label={`${fmt(got)} of ${r.marks} marks`}>
              {fmt(got)}
              <span className="text-ink-soft">/{r.marks}</span>
            </p>
          )}
        </div>
        <p className="mt-1 text-sm text-ink-soft" title={s.help}>
          {s.label}
        </p>

        {r.quote && (
          <figure className="mt-3">
            <blockquote className="font-serif text-[1.0625rem] italic leading-relaxed">
              <span className={`box-decoration-clone px-0.5 ${r.match.found ? s.mark : ""}`}>&ldquo;{r.quote}&rdquo;</span>
            </blockquote>
            <figcaption className="mt-1 text-sm text-ink-soft">
              {r.match.found ? `Found in your draft, paragraph ${r.match.paragraph}` : "Not in your draft word for word"}
            </figcaption>
          </figure>
        )}

        {r.note && <p className="mt-3 text-sm text-red-pen">{r.note}</p>}
        {r.reasoning && <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{r.reasoning}</p>}
        {/* An unverified result's next step was written for a "met" verdict we rejected, so it isn't shown. */}
        {r.nextStep && (r.status === "partial" || r.status === "missing") && (
          <p className="mt-2 text-[15px] leading-relaxed">
            <span className="font-medium">Next step: </span>
            {r.nextStep}
          </p>
        )}
        {r.nextStep && r.status === "met" && !/^none( needed)?\.?$/i.test(r.nextStep) && (
          <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
            <span className="font-medium text-ink">To make it stronger: </span>
            {r.nextStep}
          </p>
        )}
      </div>
    </li>
  );
}

export function Results({ outcome, draft }: { outcome: Success; draft: string }) {
  const { report, summary, summaryNote, priorities } = outcome;
  const { coverage } = report;
  const totalMarks = coverage.weighted ? report.results.reduce((sum, r) => sum + (r.marks ?? 0), 0) : null;
  const counts = STATUS_ORDER.filter((s) => coverage.counts[s] > 0)
    .map((s) => `${coverage.counts[s]} ${STATUS[s].label.toLowerCase()}`)
    .join(", ");

  return (
    <section aria-labelledby="results-heading" className="grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-6 pb-5">
          <div className="max-w-sm">
            <h2 id="results-heading" className="font-serif text-3xl font-semibold">
              Your draft, marked
            </h2>
            <p className="mt-2 text-ink-soft">
              {counts}.{" "}
              {coverage.weighted
                ? `Weighted by marks (${totalMarks} in total). Partial counts half.`
                : "Each criterion counts the same, since not all of them have marks. Partial counts half."}
            </p>
          </div>
          <div className="text-center">
            <ScoreCircle percent={coverage.percent} />
            <p className="mt-1 text-sm text-ink-soft">of the rubric covered, not a grade</p>
          </div>
        </div>

        <div className="overflow-hidden rounded-md border border-line shadow-[0_1px_0_var(--line),0_8px_24px_-12px_rgb(27_42_74/0.25)]">
          <HighlightedDraft draft={draft} results={report.results} />

          {(summary || summaryNote || priorities.length > 0) && (
            <div className="border-t border-line bg-paper px-5 py-6 sm:pl-[4.25rem]">
              {summary && <p className="font-serif text-lg italic leading-relaxed text-red-pen">{summary}</p>}
              {summaryNote && <p className="mt-3 text-sm text-ink-soft">{summaryNote}</p>}
              {priorities.length > 0 && (
                <div className="mt-5">
                  <h3 className="font-medium">Fix these first</h3>
                  <ol className="mt-2 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed marker:text-red-pen">
                    {priorities.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>
        <p className="mt-3 text-sm text-ink-soft">Highlighted lines are the evidence that was found in your draft. The small red labels say which criterion each one supports.</p>
      </div>

      <div>
        <h2 className="font-serif text-3xl font-semibold">Marking scheme</h2>
        {coverage.counts.unverified > 0 && (
          <p className="mt-4 border-l-2 border-red-pen pl-4 text-[15px] leading-relaxed">
            {coverage.counts.unverified === 1
              ? "1 criterion was marked as covered by the AI, but its evidence couldn't be found in your draft. It isn't counted, so check it yourself."
              : `${coverage.counts.unverified} criteria were marked as covered by the AI, but their evidence couldn't be found in your draft. They aren't counted, so check them yourself.`}
          </p>
        )}
        <ol className="mt-2">
          {report.results.map((r) => (
            <Criterion key={r.id} r={r} />
          ))}
        </ol>

        {report.issues.length > 0 && (
          <details className="mt-4 border-t border-line pt-4 text-sm text-ink-soft">
            <summary className="cursor-pointer font-medium text-ink">Notes on the AI&apos;s answer ({report.issues.length})</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {report.issues.map((issue, i) => (
                <li key={i}>{issue}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}

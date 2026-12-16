import type { CheckOutcome } from "@/actions/orchestrate";
import { STATUS, STATUS_ORDER } from "@/lib/status";
import { HighlightedDraft } from "./highlighted-draft";

type Success = Extract<CheckOutcome, { ok: true }>;

export function Results({ outcome, draft }: { outcome: Success; draft: string }) {
  const { report, summary, summaryNote, priorities } = outcome;
  const { coverage } = report;
  const totalMarks = coverage.weighted ? report.results.reduce((sum, r) => sum + (r.marks ?? 0), 0) : null;

  return (
    <section className="space-y-6" aria-label="Check results">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Rubric coverage</h2>
            <p className="text-sm text-slate-500">
              {coverage.weighted
                ? `Weighted by marks (${totalMarks} in total). Met counts fully, partial counts half.`
                : "Each criterion counts equally because not every criterion has marks. Met counts fully, partial counts half."}
            </p>
          </div>
          <p className="text-4xl font-semibold tabular-nums">{coverage.percent}%</p>
        </div>
        <div
          className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={coverage.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Rubric coverage"
        >
          <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${coverage.percent}%` }} />
        </div>
        <ul className="mt-4 flex flex-wrap gap-2 text-xs">
          {STATUS_ORDER.filter((s) => coverage.counts[s] > 0).map((s) => (
            <li key={s} className={`rounded-full px-2.5 py-1 font-medium ring-1 ring-inset ${STATUS[s].badge}`}>
              {coverage.counts[s]} {STATUS[s].label.toLowerCase()}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          This is coverage of the rubric, not a predicted grade.
        </p>

        {summary && <p className="mt-5 text-slate-700">{summary}</p>}
        {summaryNote && <p className="mt-5 text-sm text-violet-800">{summaryNote}</p>}
        {priorities.length > 0 && (
          <div className="mt-5">
            <h3 className="text-sm font-semibold">Fix these first</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
              {priorities.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ol>
          </div>
        )}
        {coverage.counts.unverified > 0 && (
          <p className="mt-5 rounded-lg bg-violet-50 px-3 py-2 text-sm text-violet-900">
            {coverage.counts.unverified === 1
              ? "1 criterion was marked as covered by the AI, but its evidence couldn't be confirmed in your draft. It isn't counted, so check it yourself."
              : `${coverage.counts.unverified} criteria were marked as covered by the AI, but their evidence couldn't be confirmed in your draft. They aren't counted, so check them yourself.`}
          </p>
        )}
      </div>

      <ol className="space-y-4">
        {report.results.map((r) => (
          <li key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="font-medium">
                <span className="mr-2 text-slate-400">{r.id}</span>
                {r.criterion}
                {r.marks !== null && <span className="ml-2 text-sm font-normal text-slate-500">({r.marks} marks)</span>}
              </p>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${STATUS[r.status].badge}`}
                title={STATUS[r.status].help}
              >
                {STATUS[r.status].label}
              </span>
            </div>

            {r.quote && (
              <figure className="mt-3">
                <blockquote className="border-l-4 border-slate-200 pl-3 text-sm italic text-slate-700">
                  &ldquo;{r.quote}&rdquo;
                </blockquote>
                <figcaption className="mt-1 text-xs">
                  {r.match.found ? (
                    <span className="text-emerald-700">✓ Found in your draft, paragraph {r.match.paragraph}</span>
                  ) : (
                    <span className="text-violet-700">✗ Not found in your draft word for word</span>
                  )}
                </figcaption>
              </figure>
            )}

            {r.note && <p className="mt-3 text-sm text-violet-800">{r.note}</p>}
            {r.reasoning && <p className="mt-3 text-sm text-slate-700">{r.reasoning}</p>}
            {/* An unverified result's next step was written for a "met" verdict we rejected, so it isn't shown. */}
            {r.nextStep && (r.status === "partial" || r.status === "missing") && (
              <p className="mt-2 text-sm">
                <span className="font-semibold">Next step: </span>
                {r.nextStep}
              </p>
            )}
            {r.nextStep && r.status === "met" && !/^none( needed)?\.?$/i.test(r.nextStep) && (
              <p className="mt-2 text-sm text-slate-600">
                <span className="font-semibold">To make it stronger: </span>
                {r.nextStep}
              </p>
            )}
          </li>
        ))}
      </ol>

      {report.issues.length > 0 && (
        <details className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
          <summary className="cursor-pointer font-medium">Notes on the AI&apos;s answer ({report.issues.length})</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {report.issues.map((issue, i) => (
              <li key={i}>{issue}</li>
            ))}
          </ul>
        </details>
      )}

      <HighlightedDraft draft={draft} results={report.results} />
    </section>
  );
}

"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { pullLine, type CheckInput, type CheckOutcome } from "@/actions/orchestrate";
import { withRetry } from "@/lib/retry";
import { judgePull, wasPulled, type PullVerdict } from "@/lib/pull";
import { sentenceRanges, type Range } from "@/lib/sentences";
import { awardedMarks, STATUS, STATUS_ORDER } from "@/lib/status";
import type { CheckedResult } from "@/lib/verify";
import { HighlightedDraft } from "./highlighted-draft";
import { PenMark } from "./pen-mark";

type Success = Extract<CheckOutcome, { ok: true }>;

type Pull = { removed: Range[]; after: CheckedResult; savedOn: string | null };

const PULL_HEADING: Record<PullVerdict, string> = {
  rests: "This criterion rests on that passage alone.",
  weaker: "This criterion leans on that passage.",
  holds: "This criterion holds without that passage.",
  unclear: "The second check didn't give a clear answer.",
};

function pullDetail(verdict: PullVerdict, before: CheckedResult, after: CheckedResult): string {
  if (verdict === "rests") return `Without it, the verdict drops from ${STATUS[before.status].label.toLowerCase()} to missing. The check found nothing else in your draft that covers it.`;
  if (verdict === "weaker") return "Without it, the verdict drops from met to partial. What's left in your draft is:";
  if (verdict === "holds") return "The check found other evidence in your draft:";
  return "The AI couldn't point to a real line in the rest of your draft, or gave no usable answer. Look for a second piece of evidence yourself.";
}

/** What happened to a criterion when its line was taken out. */
function PullResult({ before, pull, draft }: { before: CheckedResult; pull: Pull; draft: string }) {
  const taken = sentenceRanges(draft).filter((s) => pull.removed.some((r) => r.start <= s.start && s.end <= r.end)).length;
  const verdict = judgePull(before.status, pull.after);
  const backup = verdict === "weaker" || verdict === "holds" ? pull.after : null;
  return (
    <div className="mt-3 border-l-2 border-red-pen pl-4 text-[15px] leading-relaxed">
      <p className="text-sm text-ink-soft">Checked again without {taken === 1 ? "1 sentence" : `${taken} sentences`} of your draft.</p>
      <p className="mt-1 font-medium">{PULL_HEADING[verdict]}</p>
      <p className="mt-1 text-ink-soft">{pullDetail(verdict, before, pull.after)}</p>
      {backup && (
        <p className="mt-1 font-serif text-[1.0625rem] italic">
          &ldquo;{backup.quote}&rdquo; <span className="font-sans text-sm not-italic text-ink-soft">(paragraph {backup.match.paragraph})</span>
        </p>
      )}
      {pull.savedOn && <p className="mt-1 text-sm text-ink-soft">Saved answer from {pull.savedOn}, not a live one.</p>}
    </div>
  );
}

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

type CriterionProps = {
  r: CheckedResult;
  draft: string;
  sharedWith: string[];
  pull: Pull | undefined;
  /** this criterion's line is being pulled right now */
  pulling: boolean;
  /** some line is being pulled, so no other one can start */
  busy: boolean;
  error: string | null;
  /** the AI was busy, so the pull starts again in this many seconds */
  waiting: number | null;
  onPull: () => void;
};

function Criterion({ r, draft, sharedWith, pull, pulling, busy, error, waiting, onPull }: CriterionProps) {
  const s = STATUS[r.status];
  const got = awardedMarks(r);
  const answer = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (pulling) asked.current = true;
    else if (asked.current) {
      // the button is replaced by the answer, so the focus moves there
      asked.current = false;
      if (pull) answer.current?.focus({ preventScroll: true });
    }
  }, [pulling, pull]);
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 border-t border-line py-5 first:border-t-0">
      <PenMark status={r.status} className="mt-0.5" />
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <div className="flex items-start justify-between gap-4">
          <p className="font-medium leading-snug">
            <span className="mr-1 text-ink-soft">{r.id}</span>{" "}
            {r.criterion}
          </p>
          {r.marks !== null && (
            <p
              className="shrink-0 font-serif text-lg tabular-nums text-red-pen"
              aria-label={got === null ? `Not assessed, out of ${r.marks} marks` : `${fmt(got)} of ${r.marks} marks`}
            >
              {got === null ? "–" : fmt(got)}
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

        {r.closest && (
          <figure className="mt-3">
            <blockquote className="font-serif text-[1.0625rem] italic leading-relaxed">&ldquo;{r.closest.quote}&rdquo;</blockquote>
            <figcaption className="mt-1 text-sm text-ink-soft">
              Closest line in your draft, paragraph {r.closest.paragraph}. If you think it covers this, check it yourself.
            </figcaption>
          </figure>
        )}

        {sharedWith.length > 0 && (
          <p className="mt-2 text-sm text-red-pen">Same line as {sharedWith.join(", ")}.</p>
        )}

        {(r.status === "met" || r.status === "partial") && !pull && (
          <button
            type="button"
            // aria-disabled keeps the keyboard focus here while the pull runs
            onClick={() => !busy && onPull()}
            aria-disabled={busy}
            aria-label={`Pull this line and check ${r.id} without it`}
            className="mt-3 min-h-11 rounded-md border border-ink px-4 py-2 text-sm font-medium transition-colors hover:bg-paper aria-disabled:cursor-wait aria-disabled:opacity-50"
          >
            {pulling ? "Checking without this line…" : "Pull this line"}
          </button>
        )}
        <div ref={answer} tabIndex={-1} aria-live="polite" className="outline-none">
          {pulling && waiting !== null && <p className="mt-2 text-sm text-ink-soft">The AI is busy. Trying again by itself in {waiting} seconds.</p>}
          {error && <p className="mt-2 text-sm text-red-pen">{error}</p>}
          {pull && <PullResult before={r} pull={pull} draft={draft} />}
        </div>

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

export function Results({ outcome, input }: { outcome: Success; input: CheckInput }) {
  const { report, summary, summaryNote, priorities } = outcome;
  const { coverage } = report;
  const [pulls, setPulls] = useState<Record<string, Pull>>({});
  const [target, setTarget] = useState<string | null>(null);
  const [pullError, setPullError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [pulling, startPull] = useTransition();

  function pull(r: CheckedResult) {
    setTarget(r.id);
    setPullError(null);
    startPull(async () => {
      try {
        const res = await withRetry(() => pullLine({ ...input, quote: r.quote }), setWaiting);
        if (!res.ok) {
          setPullError(res.error);
          return;
        }
        // one pull answers for every criterion that had all its evidence in that line
        const fresh: Record<string, Pull> = {};
        for (const before of report.results) {
          const after = res.after.find((a) => a.id === before.id);
          if (after && wasPulled(before, res.removed)) fresh[before.id] = { removed: res.removed, after, savedOn: res.savedOn };
        }
        setPulls((old) => ({ ...fresh, ...old }));
      } catch {
        setPullError("Couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  const pulledLines = Object.values(pulls).flatMap((p) => p.removed);
  const canPull = coverage.counts.met + coverage.counts.partial > 0;
  const totalMarks = coverage.weighted ? report.results.reduce((sum, r) => sum + (r.marks ?? 0), 0) : null;
  const counts = STATUS_ORDER.filter((s) => coverage.counts[s] > 0)
    .map((s) => `${coverage.counts[s]} ${STATUS[s].label.toLowerCase()}`)
    .join(", ");

  return (
    <section aria-labelledby="results-heading" className="grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
      <div>
        {outcome.savedOn && (
          <p className="mb-6 border-l-2 border-red-pen bg-paper px-4 py-3 text-[15px] leading-relaxed">
            This is a saved answer, not a live one. The AI gave it for this example on {outcome.savedOn}, and it&apos;s shown when the AI can&apos;t be reached, isn&apos;t set up, or has hit its limit of checks. The quotes were still checked against the draft just now. Your own draft needs the live AI.
          </p>
        )}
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
          {coverage.percent !== null && (
            <div className="text-center">
              <ScoreCircle percent={coverage.percent} />
              <p className="mt-1 text-sm text-ink-soft">of the rubric covered, not a grade</p>
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-md border border-line shadow-[0_1px_0_var(--line),0_8px_24px_-12px_rgb(27_42_74/0.25)]">
          <HighlightedDraft draft={input.draft} results={report.results} pulled={pulledLines} />

          {(summary || summaryNote || priorities.length > 0) && (
            <div className="border-t border-line bg-paper [overflow-wrap:anywhere] px-5 py-6 sm:pl-[4.25rem]">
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
        <p className="mt-3 text-sm text-ink-soft">Highlighted lines are the evidence that was found in your draft. The small red labels say which criterion each one supports.{pulledLines.length > 0 && " A line you pulled is struck through."}</p>
      </div>

      <div>
        <h2 className="font-serif text-3xl font-semibold">Marking scheme</h2>
        {coverage.counts.not_assessed > 0 && (
          <p className="mt-4 border-l-2 border-red-pen pl-4 text-[15px] leading-relaxed">
            The score is incomplete. {coverage.counts.not_assessed === 1 ? "1 criterion" : `${coverage.counts.not_assessed} criteria`} got no usable answer and {coverage.counts.not_assessed === 1 ? "counts" : "count"} as nothing. Run the check again for a full one.
          </p>
        )}
        {coverage.counts.unverified > 0 && (
          <p className="mt-4 border-l-2 border-red-pen pl-4 text-[15px] leading-relaxed">
            {coverage.counts.unverified === 1
              ? "1 criterion was marked as covered by the AI, but its evidence couldn't be found in your draft. It isn't counted, so check it yourself."
              : `${coverage.counts.unverified} criteria were marked as covered by the AI, but their evidence couldn't be found in your draft. They aren't counted, so check them yourself.`}
          </p>
        )}
        {report.shared.map((s) => (
          <p key={s.ids.join()} className="mt-4 border-l-2 border-red-pen pl-4 text-[15px] leading-relaxed">
            {s.ids.join(" and ")} rest on the same line of your draft{s.marks !== null && `, worth ${fmt(s.marks)} marks together`}. That can be fair, but a marker may want separate evidence for each.
          </p>
        ))}
        {canPull && (
          <p className="mt-4 text-sm leading-relaxed text-ink-soft">
            <span className="font-medium text-ink">Test the proof.</span> Press &quot;Pull this line&quot; under a criterion. The app checks your draft again without the sentences that line is in, and tells you if the criterion still stands. Each pull uses one of your checks. It&apos;s one more AI answer, so take it as a hint, not proof.
          </p>
        )}
        <ol className="mt-2">
          {report.results.map((r) => (
            <Criterion
              key={r.id}
              r={r}
              draft={input.draft}
              sharedWith={report.shared.find((s) => s.ids.includes(r.id))?.ids.filter((id) => id !== r.id) ?? []}
              pull={pulls[r.id]}
              pulling={pulling && target === r.id}
              busy={pulling}
              error={target === r.id ? pullError : null}
              waiting={waiting}
              onPull={() => pull(r)}
            />
          ))}
        </ol>

        {outcome.outside.length > 0 && (
          <div className="border-t border-line pt-5 text-[15px] leading-relaxed">
            <h3 className="font-medium">Check these yourself</h3>
            <p className="text-ink-soft">A draft can&apos;t show them, so they weren&apos;t checked and aren&apos;t in the score.</p>
            <ul className="mt-2 list-disc pl-5">
              {outcome.outside.map((c) => (
                <li key={c.id}>
                  {c.criterion}
                  {c.marks !== null && ` (${c.marks} marks)`}
                </li>
              ))}
            </ul>
          </div>
        )}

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

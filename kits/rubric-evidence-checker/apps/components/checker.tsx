"use client";

import { useDeferredValue, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { checkDraft, readRubric, type CheckInput, type CheckOutcome } from "@/actions/orchestrate";
import { withRetry } from "@/lib/retry";
import { countWords, LIMITS, parseRubric, rubricText } from "@/lib/rubric";
import { RubricPreview } from "./rubric-preview";
import { SAMPLE_BRIEF, SAMPLE_DRAFT, SAMPLE_RUBRIC } from "@/lib/sample";
import { Results } from "./results";

const box =
  "mt-2 block w-full rounded-md border border-line bg-paper px-3 py-2.5 text-[15px] leading-relaxed text-ink placeholder:text-ink-soft/70 focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25";

function TooLong({ length, max }: { length: number; max: number }) {
  if (length <= max) return null;
  const n = (x: number) => x.toLocaleString("en-US");
  return (
    <span className="mt-1 block text-sm text-red-pen">
      {n(length)} characters is over the limit of {n(max)}. Nothing was cut, so shorten it or check one part at a time.
    </span>
  );
}

const waitingFor = (seconds: number) => `The AI is busy. Trying again by itself in ${seconds} seconds.`;

type Props = {
  /** the flow that reads messy rubrics is set up */
  canRead: boolean;
  intro: ReactNode;
  children: ReactNode;
};

/** `intro` and `children` go above the form, with a first "Try an example" button between them. */
export function Checker({ canRead, intro, children }: Props) {
  const [rubric, setRubric] = useState("");
  const [brief, setBrief] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  // what the results on screen were made from, since the form can be edited afterwards
  const [checked, setChecked] = useState<{ input: CheckInput; outcome: Extract<CheckOutcome, { ok: true }>; run: number } | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [pending, startTransition] = useTransition();

  // what "Try an example" replaced, so nobody loses the text they pasted
  const [replaced, setReplaced] = useState<CheckInput | null>(null);

  // the rubric as it was before the list under it was corrected
  const [pasted, setPasted] = useState<string | null>(null);

  // set when the list came from the AI: what the student should know about it
  const [readByAI, setReadByAI] = useState<string[] | null>(null);
  const [readNote, setReadNote] = useState<string | null>(null);
  const [reading, startReading] = useTransition();
  const [waiting, setWaiting] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const busy = pending || reading;

  const words = countWords(draft);
  const typedRubric = useDeferredValue(rubric);

  const edited = checked !== null && (["rubric", "brief", "draft"] as const).some((k) => checked.input[k] !== { rubric, brief, draft }[k]);

  // on a phone the results start below the screen, so without this it looks like nothing happened
  const run = checked?.run ?? 0;
  const shownRun = useRef(0);
  useEffect(() => {
    // the button row can change height until the check is over, so the scroll waits for that
    if (pending || run === shownRun.current) return;
    shownRun.current = run;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultsRef.current?.focus({ preventScroll: true });
    resultsRef.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  }, [run, pending]);

  // nothing is stored, so a refresh would lose the draft
  const own = draft.trim() !== "" && draft !== SAMPLE_DRAFT;
  useEffect(() => {
    if (!own) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [own]);

  function changeRubric(text: string) {
    setRubric(text);
    setPasted(null);
    setReadByAI(null);
    setReadNote(null);
  }

  function readWithAI() {
    const text = pasted ?? rubric;
    setReadNote(null);
    startReading(async () => {
      try {
        const read = await withRetry(() => readRubric(text), (s) => setReadNote(s === null ? null : waitingFor(s)));
        if (!read.ok) {
          setReadNote(read.error);
          return;
        }
        setRubric(rubricText(read.criteria));
        setPasted(text);
        const { dropped, notes } = read;
        setReadByAI([...notes, ...(dropped.length > 0 ? [`Left out, because your text doesn't have them: ${dropped.join(", ")}.`] : [])]);
      } catch {
        setReadNote("Couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  function loadSample() {
    const typed = [rubric, brief, draft].some((s) => s.trim()) && draft !== SAMPLE_DRAFT;
    if (typed) setReplaced({ rubric, brief, draft });
    changeRubric(SAMPLE_RUBRIC);
    setBrief(SAMPLE_BRIEF);
    setDraft(SAMPLE_DRAFT);
    setChecked(null);
    setError(null);
  }

  function putBack() {
    if (!replaced) return;
    changeRubric(replaced.rubric);
    setBrief(replaced.brief);
    setDraft(replaced.draft);
    setReplaced(null);
    setChecked(null);
    setError(null);
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = { rubric, brief, draft };
    startTransition(async () => {
      try {
        const outcome = await withRetry(() => checkDraft(input), (s) => setWaiting(s === null ? null : waitingFor(s)));
        // a failed check leaves the last results and their pulls on screen
        setError(outcome.ok ? null : outcome.error);
        if (outcome.ok) setChecked((c) => ({ input, outcome, run: (c?.run ?? 0) + 1 }));
      } catch {
        setError("Couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  return (
    <>
      {intro}
      <button
        type="button"
        onClick={() => {
          loadSample();
          const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          formRef.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
        }}
        disabled={busy}
        className="mb-10 min-h-11 rounded-md border border-ink px-5 py-2.5 font-medium text-ink transition-colors hover:bg-paper disabled:cursor-wait disabled:opacity-50"
      >
        Try an example
      </button>
      {children}
      <div className="space-y-14">
        <form ref={formRef} onSubmit={submit} className="scroll-mt-6">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="min-w-0 space-y-6">
              <label className="block">
                <span className="font-medium">Rubric</span>
                <span className="block text-sm text-ink-soft">
                  The list your teacher marks from. Put one point on each line, with its marks if you have them, like &quot;(10 marks)&quot; or &quot;20%&quot;.
                </span>
                <textarea
                  className={`${box} h-56`}
                  value={rubric}
                  onChange={(e) => changeRubric(e.target.value)}
                  readOnly={reading}
                  placeholder={"1. Clear introduction (10 marks)\n2. Uses three academic sources (20 marks)\n3. ..."}
                  required
                />
              </label>
              <RubricPreview
                rubric={typedRubric}
                disabled={busy}
                pasted={pasted ?? typedRubric}
                onRead={canRead ? readWithAI : null}
                reading={reading}
                readByAI={readByAI}
                readNote={readNote}
                onCorrect={(change) => {
                  setPasted((p) => p ?? rubric);
                  setRubric((latest) => {
                    const rows = parseRubric(latest).criteria;
                    return rows ? rubricText(change(rows)) : latest;
                  });
                }}
                onUndo={pasted === null ? null : () => changeRubric(pasted)}
              />
              <label className="block">
                <span className="font-medium">
                  Assignment brief <span className="font-normal text-ink-soft">(optional)</span>
                </span>
                <span className="block text-sm text-ink-soft">The question or task your teacher set.</span>
                <textarea
                  className={`${box} h-28`}
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  placeholder="Write a 500-word essay about..."
                />
                <TooLong length={brief.length} max={LIMITS.maxBriefChars} />
              </label>
            </div>

            <label className="block">
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-medium">Your draft</span>
                <span className="text-sm tabular-nums text-ink-soft">{words.toLocaleString("en-US")} words</span>
              </span>
              <span className="block text-sm text-ink-soft">What you&apos;ve written so far.</span>
              <textarea
                className="ruled mt-2 block h-[26rem] w-full resize-y rounded-md border border-line font-serif text-[1.125rem] text-ink placeholder:text-ink-soft/70 focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Paste your draft here"
                required
              />
              <TooLong length={draft.length} max={LIMITS.maxDraftChars} />
            </label>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-md bg-button px-6 py-2.5 font-medium text-button-ink transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
            >
              {pending ? "Checking your draft…" : "Check my draft"}
            </button>
            <button
              type="button"
              onClick={loadSample}
              // loading the example mid-check would let the old result land on top of it
              disabled={busy}
              className="min-h-11 rounded-md border border-ink px-5 py-2.5 font-medium text-ink transition-colors hover:bg-paper disabled:cursor-wait disabled:opacity-50"
            >
              Try an example
            </button>
            {replaced && (
              <button
                type="button"
                onClick={putBack}
                disabled={busy}
                className="min-h-11 rounded-md px-2 font-medium text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink disabled:cursor-wait disabled:opacity-50"
              >
                Bring back my text
              </button>
            )}
            <span className="text-sm text-ink-soft">Each check, each pull and each rubric the AI reads sends your text to Lamatic and the AI model it uses.</span>
          </div>
        </form>

        <div role="status" className={waiting ? "border-l-2 border-line bg-paper px-4 py-3" : "sr-only"}>
          {waiting ?? (pending ? "Checking your draft. This can take up to a minute." : "")}
        </div>
        {error && (
          <p role="alert" className="border-l-2 border-red-pen bg-paper px-4 py-3 text-red-pen">
            {error}
            {checked && " The results below are from your last check."}
          </p>
        )}
        {checked && (
          <div ref={resultsRef} tabIndex={-1} aria-label="Results of the check" role="region" className="scroll-mt-6 space-y-6 outline-none">
            {edited && !pending && (
              <p role="status" className="border-l-2 border-line bg-paper px-4 py-3 text-[15px]">
                You changed your text after this check. These results are for the earlier version.
              </p>
            )}
            <Results key={checked.run} outcome={checked.outcome} input={checked.input} />
          </div>
        )}
      </div>
    </>
  );
}

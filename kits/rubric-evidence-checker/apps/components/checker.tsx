"use client";

import { useState, useTransition } from "react";
import { checkDraft, type CheckInput, type CheckOutcome } from "@/actions/orchestrate";
import { countWords, LIMITS } from "@/lib/rubric";
import { SAMPLE_BRIEF, SAMPLE_DRAFT, SAMPLE_RUBRIC } from "@/lib/sample";
import { Results } from "./results";

const box =
  "mt-2 block w-full rounded-md border border-line bg-paper px-3 py-2.5 text-[15px] leading-relaxed text-ink placeholder:text-ink-soft/70 focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25";

export function Checker() {
  const [rubric, setRubric] = useState("");
  const [brief, setBrief] = useState("");
  const [draft, setDraft] = useState("");
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  // what the results on screen were made from, since the form can be edited afterwards
  const [checked, setChecked] = useState<{ input: CheckInput; run: number } | null>(null);
  const [pending, startTransition] = useTransition();

  // what "Try an example" replaced, so nobody loses the text they pasted
  const [replaced, setReplaced] = useState<CheckInput | null>(null);

  const words = countWords(draft);

  function loadSample() {
    const own = [rubric, brief, draft].some((s) => s.trim()) && draft !== SAMPLE_DRAFT;
    if (own) setReplaced({ rubric, brief, draft });
    setRubric(SAMPLE_RUBRIC);
    setBrief(SAMPLE_BRIEF);
    setDraft(SAMPLE_DRAFT);
    setOutcome(null);
  }

  function putBack() {
    if (!replaced) return;
    setRubric(replaced.rubric);
    setBrief(replaced.brief);
    setDraft(replaced.draft);
    setReplaced(null);
    setOutcome(null);
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = { rubric, brief, draft };
    startTransition(async () => {
      try {
        const result = await checkDraft(input);
        setChecked((c) => ({ input, run: (c?.run ?? 0) + 1 }));
        setOutcome(result);
      } catch {
        setOutcome({ ok: false, error: "Couldn't reach the server. Check your connection and try again." });
      }
    });
  }

  return (
    <div className="space-y-14">
      <form onSubmit={submit}>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="space-y-6">
            <label className="block">
              <span className="font-medium">Rubric</span>
              <span className="block text-sm text-ink-soft">
                One criterion per line. Marks like &quot;(10 marks)&quot;, &quot;[10]&quot; or &quot;20%&quot; are picked up.
              </span>
              <textarea
                className={`${box} h-56`}
                value={rubric}
                onChange={(e) => setRubric(e.target.value)}
                maxLength={LIMITS.maxRubricChars}
                placeholder={"1. Clear introduction (10 marks)\n2. Uses three academic sources (20 marks)\n3. ..."}
                required
              />
            </label>
            <label className="block">
              <span className="font-medium">
                Assignment brief <span className="font-normal text-ink-soft">(optional)</span>
              </span>
              <textarea
                className={`${box} h-28`}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                maxLength={LIMITS.maxBriefChars}
                placeholder="The question or task you were set"
              />
            </label>
          </div>

          <label className="block">
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-medium">Your draft</span>
              <span className="text-sm tabular-nums text-ink-soft">{words.toLocaleString("en-US")} words</span>
            </span>
            <textarea
              className="ruled mt-2 block h-[26rem] w-full resize-y rounded-md border border-line font-serif text-[1.125rem] text-ink placeholder:text-ink-soft/70 focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={LIMITS.maxDraftChars}
              placeholder="Paste your draft here"
              required
            />
          </label>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 rounded-md bg-button px-6 py-2.5 font-medium text-button-ink transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
          >
            {pending ? "Checking your draft…" : "Check my draft"}
          </button>
          <button
            type="button"
            onClick={loadSample}
            // loading the example mid-check would let the old result land on top of it
            disabled={pending}
            className="min-h-11 rounded-md px-2 font-medium text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink disabled:cursor-wait disabled:opacity-50"
          >
            Try an example
          </button>
          {replaced && (
            <button
              type="button"
              onClick={putBack}
              disabled={pending}
              className="min-h-11 rounded-md px-2 font-medium text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink disabled:cursor-wait disabled:opacity-50"
            >
              Bring back my text
            </button>
          )}
          <span className="text-sm text-ink-soft">Each check and each pull sends your text to Lamatic and the AI model it uses.</span>
        </div>
      </form>

      <div aria-live="polite">
        {outcome && !outcome.ok && (
          <p role="alert" className="border-l-2 border-red-pen bg-paper px-4 py-3 text-red-pen">
            {outcome.error}
          </p>
        )}
        {outcome && outcome.ok && checked && <Results key={checked.run} outcome={outcome} input={checked.input} />}
      </div>
    </div>
  );
}

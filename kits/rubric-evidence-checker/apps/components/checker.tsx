"use client";

import { useState, useTransition } from "react";
import { checkDraft, type CheckOutcome } from "@/actions/orchestrate";
import { countWords, LIMITS } from "@/lib/rubric";
import { SAMPLE_BRIEF, SAMPLE_DRAFT, SAMPLE_RUBRIC } from "@/lib/sample";
import { Results } from "./results";

const field =
  "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30";

export function Checker() {
  const [rubric, setRubric] = useState("");
  const [brief, setBrief] = useState("");
  const [draft, setDraft] = useState("");
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const [checkedDraft, setCheckedDraft] = useState("");
  const [pending, startTransition] = useTransition();

  const words = countWords(draft);

  function loadSample() {
    setRubric(SAMPLE_RUBRIC);
    setBrief(SAMPLE_BRIEF);
    setDraft(SAMPLE_DRAFT);
    setOutcome(null);
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const snapshot = draft;
    startTransition(async () => {
      try {
        const result = await checkDraft({ rubric, brief, draft: snapshot });
        setCheckedDraft(snapshot);
        setOutcome(result);
      } catch {
        setOutcome({ ok: false, error: "Couldn't reach the server. Check your connection and try again." });
      }
    });
  }

  return (
    <div className="space-y-8">
      <form onSubmit={submit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Your assignment</h2>
          <button
            type="button"
            onClick={loadSample}
            // loading the example mid-check would let the old result land on top of it
            disabled={pending}
            className="text-sm font-medium text-indigo-700 hover:text-indigo-900 hover:underline disabled:cursor-wait disabled:opacity-50"
          >
            Try an example
          </button>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-5">
            <label className="block">
              <span className="text-sm font-medium">Rubric (one criterion per line)</span>
              <textarea
                className={`${field} h-48 font-mono`}
                value={rubric}
                onChange={(e) => setRubric(e.target.value)}
                maxLength={LIMITS.maxRubricChars}
                placeholder={"1. Clear introduction (10 marks)\n2. Uses three academic sources (20 marks)\n3. ..."}
                required
              />
              <span className="mt-1 block text-xs text-slate-500">
                Marks like &quot;(10 marks)&quot;, &quot;[10]&quot; or &quot;20%&quot; are picked up automatically.
              </span>
            </label>
            <label className="block">
              <span className="text-sm font-medium">
                Assignment brief <span className="font-normal text-slate-500">(optional)</span>
              </span>
              <textarea
                className={`${field} h-24`}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                maxLength={LIMITS.maxBriefChars}
                placeholder="The question or task you were set"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-sm font-medium">Your draft</span>
            <textarea
              className={`${field} h-[22rem]`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={LIMITS.maxDraftChars}
              placeholder="Paste your draft here"
              required
            />
            <span className="mt-1 block text-xs text-slate-500">{words.toLocaleString("en-US")} words</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60"
          >
            {pending ? "Checking your draft…" : "Check my draft"}
          </button>
          <span className="text-xs text-slate-500">Your text is sent to the Lamatic flow for this check only.</span>
        </div>
      </form>

      <div aria-live="polite">
        {outcome && !outcome.ok && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {outcome.error}
          </p>
        )}
        {outcome && outcome.ok && <Results outcome={outcome} draft={checkedDraft} />}
      </div>
    </div>
  );
}

"use client";

import { useRef, useState, useTransition } from "react";
import { scoreTorFit } from "@/actions/orchestrate";
import { SAMPLE_APPLICANT_NAME, SAMPLE_PROFILE, SAMPLE_TOR } from "@/lib/samples";
import { MAX_INPUT_CHARS, type Report } from "@/lib/schema";
import { ReportView } from "./report-view";

const STAGES = [
  "Extracting the ToR's evaluation frame…",
  "Scoring the profile against each criterion…",
  "Verifying evidence quotes against the CV…",
  "Drafting the Expression of Interest…",
];

type Inputs = { torText: string; profileText: string; applicantName: string };

type ScoredResult = {
  report: Report;
  coverLetter: string;
  letterMissing: boolean;
  /** The exact inputs this report was produced from. */
  inputs: Inputs;
};

function sameInputs(a: Inputs, b: Inputs): boolean {
  return a.torText === b.torText && a.profileText === b.profileText && a.applicantName === b.applicantName;
}

export function ScoreWorkbench() {
  const [torText, setTorText] = useState("");
  const [profileText, setProfileText] = useState("");
  const [applicantName, setApplicantName] = useState("");
  const [result, setResult] = useState<ScoredResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState(0);
  const [isPending, startTransition] = useTransition();
  // Only the latest submission may write a result; earlier in-flight completions are dropped.
  const latestRequest = useRef(0);

  const currentInputs: Inputs = { torText, profileText, applicantName };
  const isStale = result !== null && !sameInputs(result.inputs, currentInputs);

  const canSubmit = torText.trim().length > 0 && profileText.trim().length > 0 && !isPending;

  function loadSample() {
    setTorText(SAMPLE_TOR);
    setProfileText(SAMPLE_PROFILE);
    setApplicantName(SAMPLE_APPLICANT_NAME);
    setResult(null);
    setError(null);
  }

  function submit() {
    const submitted: Inputs = { torText, profileText, applicantName };
    const requestId = latestRequest.current + 1;
    latestRequest.current = requestId;
    // Keep the current report on screen until a replacement succeeds.
    setError(null);
    setStage(0);
    const timer = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 9000);
    startTransition(async () => {
      try {
        const res = await scoreTorFit(submitted);
        if (requestId !== latestRequest.current) return;
        if (res.success) {
          setResult({
            report: res.report,
            coverLetter: res.coverLetter,
            letterMissing: res.letterMissing,
            inputs: submitted,
          });
        } else {
          setError(res.error);
        }
      } catch {
        if (requestId === latestRequest.current) {
          setError("Something went wrong while contacting the server. Please try again.");
        }
      } finally {
        clearInterval(timer);
      }
    });
  }

  return (
    <div className="space-y-10">
      <section aria-label="Inputs" className="space-y-5">
        <div className="grid gap-5 md:grid-cols-2">
          <TextPanel
            id="tor"
            label="Terms of Reference"
            hint="Paste the full ToR / REOI, including qualifications and evaluation criteria."
            value={torText}
            onChange={setTorText}
          />
          <TextPanel
            id="profile"
            label="Your CV or firm profile"
            hint="Plain text. Evidence is only accepted if it appears here word for word."
            value={profileText}
            onChange={setProfileText}
          />
        </div>

        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <label className="block md:w-80">
            <span className="text-sm font-medium">Name to sign the EOI (optional)</span>
            <input
              value={applicantName}
              onChange={(e) => setApplicantName(e.target.value)}
              maxLength={120}
              className="mt-1.5 w-full rounded-md border border-rule bg-white px-3 py-2 outline-none focus:border-accent"
              placeholder="e.g. Amina Yusuf"
            />
          </label>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={loadSample}
              disabled={isPending}
              className="rounded-md border border-rule bg-white px-4 py-2.5 text-sm font-medium hover:border-ink disabled:opacity-50"
            >
              Load sample
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={!canSubmit}
              className="rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isPending ? "Scoring…" : "Score my fit"}
            </button>
          </div>
        </div>
      </section>

      {isPending && (
        <div role="status" className="rounded-lg border border-rule bg-white p-6">
          <ol className="space-y-2 font-mono text-sm">
            {STAGES.map((label, i) => (
              <li key={label} className={i < stage ? "text-muted line-through" : i === stage ? "text-ink" : "text-rule"}>
                {i === stage ? "▸ " : "  "}
                {label}
              </li>
            ))}
          </ol>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-lg border border-nogo/40 bg-nogo/5 p-4 text-nogo">
          {error}
        </div>
      )}

      {result && isStale && (
        <div role="status" className="rounded-lg border border-fix/40 bg-fix/5 p-4 text-fix">
          You have edited the ToR, CV or name since this report was produced, so it no longer matches what is on
          screen. Click <strong>Score my fit</strong> again to update it.
        </div>
      )}

      {result && (
        <div className={isStale ? "opacity-40" : undefined} inert={isStale}>
          <ReportView report={result.report} coverLetter={result.coverLetter} letterMissing={result.letterMissing} />
        </div>
      )}
    </div>
  );
}

function TextPanel(props: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const tooLong = props.value.length > MAX_INPUT_CHARS;
  return (
    <label htmlFor={props.id} className="block">
      <span className="flex items-baseline justify-between">
        <span className="font-serif text-lg font-semibold">{props.label}</span>
        <span className={`font-mono text-xs ${tooLong ? "text-nogo" : "text-muted"}`}>
          {props.value.length.toLocaleString()} chars
        </span>
      </span>
      <span className="mt-0.5 block text-sm text-muted">{props.hint}</span>
      <textarea
        id={props.id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        rows={16}
        spellCheck={false}
        className="mt-2 w-full resize-y rounded-md border border-rule bg-white p-3 font-mono text-[13px] leading-relaxed outline-none focus:border-accent"
      />
    </label>
  );
}

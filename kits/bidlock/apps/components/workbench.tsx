"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { draftRemediation, extractRequirements, readDocument, traceEvidence } from "@/actions/orchestrate";
import { score } from "@/lib/scoring";
import { download, toCsv } from "@/lib/export";
import type { ExtractResult, RemediationResult, TraceResult } from "@/lib/types";
import Matrix from "./matrix";
import Strip from "./strip";

type StageId = "extract" | "trace" | "lock" | "draft";
const MAX_FIXES_LABEL = 15; // mirrors MAX_FIXES in actions/orchestrate.ts

type StageStatus = "waiting" | "active" | "done" | "failed" | "skipped";
interface StageState {
  status: StageStatus;
  startedAt?: number;
  endedAt?: number;
  note?: string;
}

const STAGES: { id: StageId; title: string; what: string }[] = [
  { id: "extract", title: "Break the RFP into requirements", what: "An LLM lists every obligation; a code check drops any it cannot find in the RFP." },
  { id: "trace", title: "Find evidence in the proposal", what: "An LLM judges each requirement and quotes the proposal text it relied on." },
  { id: "lock", title: "Evidence Lock", what: "Code, not AI, locates every quote in the proposal. Unfound quotes are discarded and the verdict drops." },
  { id: "draft", title: "Draft fixes for the gaps", what: "An LLM writes drop-in text; a code guard marks any specific it cannot back up as [CONFIRM]." },
];

const initialStages = (): Record<StageId, StageState> => ({
  extract: { status: "waiting" },
  trace: { status: "waiting" },
  lock: { status: "waiting" },
  draft: { status: "waiting" },
});

function titleFrom(text: string) {
  const line = text.split("\n").map((l) => l.trim()).find((l) => /[a-z]/i.test(l) && l.length > 12) ?? "";
  return line.slice(0, 120);
}

const n = (x: number) => x.toLocaleString("en-US");
const plural = (count: number, one: string, many = `${one}s`) => `${n(count)} ${count === 1 ? one : many}`;

export default function Workbench() {
  const [rfpTitle, setRfpTitle] = useState("");
  const [rfpText, setRfpText] = useState("");
  const [proposalText, setProposalText] = useState("");
  const [files, setFiles] = useState<{ rfp?: string; proposal?: string }>({});
  const [running, setRunning] = useState(false);
  const [editing, setEditing] = useState(true);
  const [stages, setStages] = useState(initialStages);
  const [error, setError] = useState<string | null>(null);
  const [extract, setExtract] = useState<ExtractResult | null>(null);
  const [trace, setTrace] = useState<TraceResult | null>(null);
  const [remediation, setRemediation] = useState<RemediationResult | null>(null);
  const [focus, setFocus] = useState<{ id: string; seq: number } | null>(null);
  const pickRequirement = useCallback((id: string) => setFocus((f) => ({ id, seq: (f?.seq ?? 0) + 1 })), []);
  // Uploads in flight, and a per-document token so a slow read can never
  // overwrite a newer selection (another upload, the sample, or typed text).
  const [reading, setReading] = useState<{ rfp: number; proposal: number }>({ rfp: 0, proposal: 0 });
  const readToken = useRef({ rfp: 0, proposal: 0 });
  // Title as it was when the current results were produced.
  const [analysedTitle, setAnalysedTitle] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const resultsRef = useRef<HTMLDivElement>(null);
  // Snapshot of the proposal the current results were computed against, so
  // evidence offsets stay correct even if the textarea is edited afterwards.
  const [analysedProposal, setAnalysedProposal] = useState("");
  const [analysedRfp, setAnalysedRfp] = useState("");

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);

  const card = useMemo(
    () => (extract && trace ? score(extract.requirements, trace.matrix) : null),
    [extract, trace],
  );

  const patch = (id: StageId, s: Partial<StageState>) => setStages((prev) => ({ ...prev, [id]: { ...prev[id], ...s } }));

  async function loadSample() {
    const rfpToken = ++readToken.current.rfp;
    const proposalToken = ++readToken.current.proposal;
    const owned = () => rfpToken === readToken.current.rfp && proposalToken === readToken.current.proposal;
    const get = async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`The sample could not be loaded (HTTP ${res.status}).`);
      return res.text();
    };
    let rfp: string, proposal: string;
    try {
      [rfp, proposal] = await Promise.all([get("/samples/rfp-larkspur-311.md"), get("/samples/proposal-halcyon.md")]);
    } catch (e) {
      // Leave both documents as they are; only report if nothing newer took over.
      if (owned()) setError(e instanceof Error ? e.message : "The sample could not be loaded.");
      return;
    }
    // An upload or typing during the fetch supersedes the sample.
    if (!owned()) return;
    setRfpText(rfp);
    setProposalText(proposal);
    setRfpTitle("City of Larkspur RFP LDIT-2026-114: Citizen Services Portal & 311");
    setFiles({ rfp: "rfp-larkspur-311.md", proposal: "proposal-halcyon.md" });
  }

  async function upload(which: "rfp" | "proposal", file: File) {
    setError(null);
    const token = ++readToken.current[which];
    setReading((r) => ({ ...r, [which]: r[which] + 1 }));
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await readDocument(fd);
      if (token !== readToken.current[which]) return; // a newer selection won
      if (!res.ok) return setError(res.error);
      if (which === "rfp") {
        setRfpText(res.data.text);
        setRfpTitle((t) => t || titleFrom(res.data.text));
      } else setProposalText(res.data.text);
      setFiles((f) => ({ ...f, [which]: res.data.name }));
    } catch (e) {
      // A failed request (network, body too large) is reported only if this read is still current.
      if (token === readToken.current[which]) setError(e instanceof Error ? e.message : "The file could not be read.");
    } finally {
      setReading((r) => ({ ...r, [which]: r[which] - 1 }));
    }
  }

  function typeText(which: "rfp" | "proposal", value: string) {
    readToken.current[which]++; // typing supersedes any read still in flight
    if (which === "rfp") setRfpText(value);
    else setProposalText(value);
  }

  async function run() {
    const title = rfpTitle.trim() || titleFrom(rfpText);
    setAnalysedTitle(title);
    setRunning(true);
    setEditing(false);
    setError(null);
    setExtract(null);
    setTrace(null);
    setRemediation(null);
    setFocus(null);
    setStages(initialStages());
    setAnalysedProposal(proposalText);
    setAnalysedRfp(rfpText);
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);

    try {
      patch("extract", { status: "active", startedAt: Date.now() });
      const ex = await extractRequirements(rfpText, title);
      if (!ex.ok) throw Object.assign(new Error(ex.error), { stage: "extract" as StageId });
      const s = ex.data.stats;
      patch("extract", {
        status: "done",
        endedAt: Date.now(),
        note: `${plural(s.traced, "requirement")} traced to the RFP (${n(s.mandatory)} mandatory, ${n(s.desirable)} desirable).${
          s.rejected ? ` ${plural(s.rejected, "extracted item")} dropped: not found in the RFP.` : ""
        }${s.obligations_corrected ? ` ${plural(s.obligations_corrected, "obligation")} corrected from the RFP's own wording.` : ""}`,
      });
      setExtract(ex.data);

      const batches = Math.ceil(ex.data.requirements.length / 8);
      const t0 = Date.now();
      patch("trace", { status: "active", startedAt: t0, note: `${plural(ex.data.requirements.length, "requirement")} in ${plural(batches, "batch", "batches")}, up to 3 at a time.` });
      patch("lock", { status: "active", startedAt: t0 });
      const tr = await traceEvidence(ex.data.requirements, proposalText);
      if (!tr.ok) throw Object.assign(new Error(tr.error), { stage: "trace" as StageId });
      const l = tr.data.lock;
      const end = Date.now();
      const judged = tr.data.matrix.filter((m) => !m.flags.includes("not_assessed")).length;
      const unassessed = tr.data.matrix.length - judged;
      patch("trace", {
        status: "done",
        endedAt: end,
        note: `${plural(judged, "requirement")} judged, ${plural(l.quotes_claimed, "quote")} cited.${unassessed ? ` ${plural(unassessed, "requirement")} could not be assessed; run again to retry.` : ""}`,
      });
      patch("lock", {
        status: "done",
        endedAt: end,
        note: `${n(l.quotes_verified)} of ${plural(l.quotes_claimed, "quote")} found verbatim in the proposal. ${
          l.quotes_rejected ? `${n(l.quotes_rejected)} rejected, ${plural(l.verdicts_downgraded, "verdict")} downgraded.` : "None rejected."
        }`,
      });
      setTrace(tr.data);

      const sc = score(ex.data.requirements, tr.data.matrix);
      const gaps = sc.counts.partial + sc.counts.conflict + sc.counts.missing;
      if (!gaps) {
        patch("draft", { status: "skipped", note: "No gaps to fix." });
      } else {
        patch("draft", { status: "active", startedAt: Date.now() });
        const snapshot = `Weighted readiness ${sc.readiness}%. Mandatory requirements: ${sc.mandatory.total} (met ${sc.mandatory.met}, partial ${sc.mandatory.partial}, conflict ${sc.mandatory.conflict}, missing ${sc.mandatory.missing}).`;
        const rm = await draftRemediation(ex.data.requirements, tr.data.matrix, proposalText, title, snapshot);
        if (!rm.ok) throw Object.assign(new Error(rm.error), { stage: "draft" as StageId });
        patch("draft", {
          status: "done",
          endedAt: Date.now(),
          note: `${plural(rm.data.fixes.length, "fix", "fixes")} drafted. ${
            rm.data.guard.specifics_flagged
              ? `${plural(rm.data.guard.specifics_flagged, "unsupported specific or changed commitment", "unsupported specifics or changed commitments")} marked for confirmation.`
              : "Nothing needed marking for confirmation."
          }${rm.data.skipped ? ` ${plural(rm.data.skipped, "gap")} left without a draft (beyond the ${MAX_FIXES_LABEL}-fix limit or not returned by the model).` : ""}`,
        });
        setRemediation(rm.data);
      }
    } catch (e) {
      const stage = (e as { stage?: StageId }).stage ?? "extract";
      setStages((prev) => {
        const next = { ...prev };
        for (const id of Object.keys(next) as StageId[]) if (next[id].status === "active") next[id] = { ...next[id], status: "failed", endedAt: Date.now() };
        next[stage] = { ...next[stage], status: "failed", endedAt: Date.now() };
        return next;
      });
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }

  const readsPending = reading.rfp > 0 || reading.proposal > 0;
  const canRun = rfpText.trim().length > 0 && proposalText.trim().length > 0 && !running && !readsPending;
  const started = stages.extract.status !== "waiting";

  return (
    <div className="page">
      <header className="masthead">
        <a className="brand" href="#" aria-label="BidLock home">
          <LockMark />
          <span>BidLock</span>
        </a>
        <p className="tagline">Check a proposal against its RFP before you submit. Every verdict is backed by a quote that code has verified.</p>
      </header>

      <main>
        {editing ? (
          <section className="inputs" aria-label="Documents">
            <div className="intro">
              <h1>Find what your proposal misses, with proof.</h1>
              <p>
                Paste or upload the RFP and your draft proposal. BidLock lists every requirement, finds the text in your proposal
                that answers it, and drafts fixes for the gaps. A model can only mark a requirement as covered if it quotes your
                proposal, and code checks every quote before it counts.
              </p>
              <button type="button" className="link-button" onClick={loadSample} disabled={running}>
                Load the sample: a city 311 RFP and a vendor proposal
              </button>
            </div>

            <label className="title-field">
              <span>RFP title</span>
              <input value={rfpTitle} onChange={(e) => setRfpTitle(e.target.value)} placeholder="For example: City of Larkspur RFP LDIT-2026-114" />
            </label>

            <div className="docs">
              <DocField label="RFP" hint="The tender or request for proposal" value={rfpText} onChange={(v) => typeText("rfp", v)} fileName={files.rfp} onFile={(f) => upload("rfp", f)} />
              <DocField label="Your proposal" hint="The draft you plan to submit" value={proposalText} onChange={(v) => typeText("proposal", v)} fileName={files.proposal} onFile={(f) => upload("proposal", f)} />
            </div>

            <div className="run-row">
              <button type="button" className="primary" onClick={run} disabled={!canRun}>
                Check compliance
              </button>
              <span className="run-hint">
                {readsPending ? "Reading your file…" : "Usually 30 to 90 seconds, depending on document length and model."}
              </span>
            </div>
          </section>
        ) : (
          <section className="inputs-collapsed" aria-label="Documents being checked">
            <p>
              <strong>{analysedTitle || titleFrom(analysedRfp) || "RFP"}</strong> ({n(analysedRfp.length)} characters) against your proposal (
              {n(analysedProposal.length)} characters)
            </p>
            <button type="button" className="link-button" onClick={() => setEditing(true)} disabled={running}>
              Edit documents
            </button>
          </section>
        )}

        {error && (
          <div className="error" role="alert">
            <strong>BidLock stopped.</strong> {error}
          </div>
        )}

        <div ref={resultsRef}>
          {started && (
            <section className="pipeline" aria-label="Progress" aria-live="polite">
              <ol>
                {STAGES.map((s, i) => {
                  const st = stages[s.id];
                  const secs = st.startedAt ? (((st.endedAt ?? now) - st.startedAt) / 1000).toFixed(1) : null;
                  return (
                    <li key={s.id} className={`stage stage-${st.status}`}>
                      <span className="stage-index" aria-hidden>
                        {st.status === "done" ? "✓" : st.status === "failed" ? "!" : i + 1}
                      </span>
                      <div>
                        <p className="stage-title">
                          {s.title}
                          {secs && st.status !== "skipped" && <span className="stage-time">{secs}s</span>}
                        </p>
                        <p className="stage-note">{st.note ?? s.what}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          {extract && trace && card && (
            <section className="verdict" aria-label="Verdict">
              <h2 className={`verdict-line verdict-${card.verdict}`}>
                {card.verdict === "risk" && "Not ready to submit."}
                {card.verdict === "fix" && "Close the gaps before you submit."}
                {card.verdict === "ready" && "Ready to submit."}
              </h2>
              <p className="verdict-detail">
                {card.verdict === "risk" &&
                  `${plural(card.blockers, "mandatory requirement")} ${card.blockers === 1 ? "is" : "are"} unmet (${[
                    card.mandatory.conflict ? `${n(card.mandatory.conflict)} in conflict with the RFP` : "",
                    card.mandatory.missing ? `${n(card.mandatory.missing)} missing` : "",
                  ].filter(Boolean).join(", ")}). Evaluators can rule the bid non-responsive for this.`}
                {card.verdict === "fix" &&
                  `Every mandatory requirement is addressed, but ${plural(card.mandatory.partial, "mandatory requirement")} ${card.mandatory.partial === 1 ? "is" : "are"} only partly covered.`}
                {card.verdict === "ready" &&
                  (card.mandatory.verify > 0
                    ? "Every mandatory requirement that proposal text can show is met with verified evidence."
                    : "Every mandatory requirement is met with verified evidence.")} Weighted readiness is {card.readiness}%.
                {card.counts.verify > 0 && ` ${plural(card.counts.verify, "submission rule")} also ${card.counts.verify === 1 ? "needs" : "need"} a check by hand.`}
              </p>

              <Strip requirements={extract.requirements} matrix={trace.matrix} counts={card.counts} onPick={pickRequirement} />

              <div className="receipt">
                <LockMark small />
                <p>
                  <strong>Evidence Lock receipt.</strong> {n(trace.lock.quotes_verified)} of {plural(trace.lock.quotes_claimed, "quote")} the model
                  cited were found word for word in the proposal.
                  {trace.lock.quotes_rejected > 0 && ` ${plural(trace.lock.quotes_rejected, "quote")} could not be found and ${trace.lock.quotes_rejected === 1 ? "was" : "were"} discarded; ${plural(trace.lock.verdicts_downgraded, "verdict")} downgraded as a result.`}
                  {extract.stats.rejected > 0 && ` ${plural(extract.stats.rejected, "requirement")} the model extracted ${extract.stats.rejected === 1 ? "does" : "do"} not appear in the RFP and ${extract.stats.rejected === 1 ? "was" : "were"} dropped.`}
                  {remediation && remediation.guard.specifics_flagged > 0 &&
                    ` In the drafted fixes, the commitment guard marked ${plural(remediation.guard.specifics_flagged, "item")} for confirmation: specifics your proposal does not support, and commitments that need an owner's sign-off.`}
                </p>
              </div>

              {remediation && (remediation.summary.top_risks.length > 0 || remediation.summary.win_themes.length > 0) && (
                <div className="briefing">
                  <div className="briefing-cols">
                    {remediation.summary.top_risks.length > 0 && (
                      <div>
                        <h3>Biggest risks</h3>
                        <ol>{remediation.summary.top_risks.map((r, i) => <li key={i}>{r}</li>)}</ol>
                      </div>
                    )}
                    {remediation.summary.win_themes.length > 0 && (
                      <div>
                        <h3>Strengths to keep</h3>
                        <ul>{remediation.summary.win_themes.map((r, i) => <li key={i}>{r}</li>)}</ul>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="exports">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => download("bidlock-compliance-matrix.csv", toCsv(extract.requirements, trace.matrix, remediation?.fixes ?? []), "text/csv;charset=utf-8")}
                >
                  Download matrix (CSV)
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    download(
                      "bidlock-run.json",
                      JSON.stringify({ rfp_title: analysedTitle, score: card, extract, trace, remediation }, null, 2),
                      "application/json",
                    )
                  }
                >
                  Download full run (JSON)
                </button>
              </div>
            </section>
          )}

          {extract && (
            <Matrix
              requirements={extract.requirements}
              matrix={trace?.matrix ?? null}
              fixes={remediation?.fixes ?? []}
              proposal={analysedProposal}
              focus={focus}
              drafting={stages.draft.status === "active"}
              traceFailed={stages.trace.status === "failed"}
            />
          )}
        </div>
      </main>

      <footer className="footer">
        <p>
          Built on Lamatic flows. BidLock checks that evidence exists; it does not replace a human review of whether that evidence is persuasive.
        </p>
      </footer>
    </div>
  );
}

function DocField(props: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  fileName?: string;
  onFile: (f: File) => Promise<void> | void;
}) {
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const id = props.label.toLowerCase().replace(/\s+/g, "-");
  const handle = async (f?: File | null) => {
    if (!f) return;
    setBusy(true);
    try {
      await props.onFile(f);
    } catch {
      // upload() reports its own errors; never leave an unhandled rejection here.
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      className={`doc ${over ? "doc-over" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        handle(e.dataTransfer.files?.[0]);
      }}
    >
      <div className="doc-head">
        <label htmlFor={id}>
          {props.label}
          <span>{props.hint}</span>
        </label>
        <label className="upload">
          <input type="file" accept=".pdf,.docx,.txt,.md" onChange={(e) => handle(e.target.files?.[0])} />
          {busy ? "Reading…" : "Upload PDF, DOCX or TXT"}
        </label>
      </div>
      <textarea id={id} value={props.value} onChange={(e) => props.onChange(e.target.value)} placeholder="Paste text here, or drop a file" spellCheck={false} />
      <p className="doc-meta">
        {props.fileName ? `${props.fileName}, ` : ""}
        {props.value.length ? `${props.value.length.toLocaleString("en-US")} characters` : "Empty"}
      </p>
    </div>
  );
}

export function LockMark({ small }: { small?: boolean }) {
  const s = small ? 18 : 22;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden className="lockmark">
      <rect x="4" y="10" width="16" height="11" rx="2" fill="currentColor" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <path d="M9 15.5l2 2 4-4" fill="none" stroke="var(--paper)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

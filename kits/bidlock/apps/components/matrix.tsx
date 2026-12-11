"use client";

import { useEffect, useMemo, useState } from "react";
import type { Assessment, Fix, Requirement, Status } from "@/lib/types";
import { STATUS_LABEL } from "./strip";
import { displayStatus } from "@/lib/scoring";

const OBLIGATION_LABEL = { mandatory: "Must", desirable: "Should", informational: "Note" } as const;
const REASON: Record<string, string> = {
  not_found_in_source: "not in the proposal",
  segments_not_contiguous: "pieces exist but not together",
  too_short: "too short to verify",
  empty_quote: "empty",
};
const FILTERS: (Status | "all")[] = ["all", "conflict", "missing", "partial", "met", "verify"];

export default function Matrix(props: {
  requirements: Requirement[];
  matrix: Assessment[] | null;
  fixes: Fix[];
  proposal: string;
  focus: { id: string; seq: number } | null;
  drafting: boolean;
  traceFailed?: boolean;
}) {
  const [filter, setFilter] = useState<Status | "all">("all");
  const [mandatoryOnly, setMandatoryOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());

  const byId = useMemo(() => new Map((props.matrix ?? []).map((m) => [m.id, m])), [props.matrix]);
  const fixById = useMemo(() => new Map(props.fixes.map((f) => [f.id, f])), [props.fixes]);

  // `seq` changes on every strip selection, so picking the same requirement
  // again (or after it was collapsed or filtered out) still opens and scrolls.
  useEffect(() => {
    const focus = props.focus;
    if (!focus) return;
    setFilter("all");
    setMandatoryOnly(false);
    setQuery("");
    setOpen((o) => new Set(o).add(focus.id));
    requestAnimationFrame(() =>
      requestAnimationFrame(() => document.getElementById(`row-${focus.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })),
    );
  }, [props.focus]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: props.requirements.length, met: 0, partial: 0, conflict: 0, missing: 0, verify: 0 };
    for (const r of props.requirements) {
      const s = displayStatus(r, byId.get(r.id));
      if (s && s !== "note") c[s]++;
    }
    return c;
  }, [props.requirements, byId]);

  const rows = props.requirements.filter((r) => {
    const a = byId.get(r.id);
    if (filter !== "all" && displayStatus(r, a) !== filter) return false;
    if (mandatoryOnly && r.obligation !== "mandatory") return false;
    if (query && !`${r.clause_ref} ${r.requirement} ${r.category}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  const toggle = (id: string) =>
    setOpen((o) => {
      const next = new Set(o);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section className="matrix" aria-label="Compliance matrix">
      <div className="matrix-head">
        <h2>Compliance matrix</h2>
        {props.matrix && (
          <div className="filters">
            <div className="segmented" role="group" aria-label="Filter by status">
              {FILTERS.map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} className={`seg seg-${f}`} onClick={() => setFilter(f)}>
                  {f === "all" ? "All" : STATUS_LABEL[f]} <span>{counts[f]}</span>
                </button>
              ))}
            </div>
            <label className="check">
              <input type="checkbox" checked={mandatoryOnly} onChange={(e) => setMandatoryOnly(e.target.checked)} /> Mandatory only
            </label>
            <input className="search" type="search" placeholder="Search requirements" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search requirements" />
          </div>
        )}
      </div>

      <div className="rows" role="list">
        <div className="row row-header" aria-hidden>
          <span>Clause</span>
          <span>Requirement</span>
          <span>Type</span>
          <span>Status</span>
          <span>Evidence</span>
        </div>
        {rows.map((r) => {
          const a = byId.get(r.id);
          const fix = fixById.get(r.id);
          const isOpen = open.has(r.id);
          const downgraded = a && a.claimed_status !== a.status;
          return (
            <div key={r.id} id={`row-${r.id}`} role="listitem" className={`row-wrap ${isOpen ? "is-open" : ""}`}>
              <button type="button" className="row" aria-expanded={isOpen} onClick={() => toggle(r.id)}>
                <span className="c-ref">{r.clause_ref ?? r.id}</span>
                <span className="c-req">{r.requirement}</span>
                <span className={`c-type type-${r.obligation}`}>{OBLIGATION_LABEL[r.obligation]}</span>
                <span className="c-status">
                  {(() => {
                    const ds = displayStatus(r, a);
                    if (!ds) return props.traceFailed ? <span className="pending">Not checked</span> : <span className="pending">Checking</span>;
                    if (a?.flags.includes("not_assessed")) return <span className="pending">Not assessed</span>;
                    return <span className={`pill pill-${ds}`}>{ds === "note" ? "Note" : STATUS_LABEL[ds]}</span>;
                  })()}
                </span>
                <span className="c-ev">
                  {a && a.evidence.length > 0 && <span className="ev-ok">{a.evidence.length} verified</span>}
                  {a && a.rejected_evidence.length > 0 && <span className="ev-bad">{a.rejected_evidence.length} rejected</span>}
                  {downgraded && <span className="ev-down">downgraded</span>}
                </span>
              </button>

              {isOpen && (
                <div className="detail">
                  <div className="detail-cols">
                    <div>
                      <h3>The RFP says{r.clause_ref ? ` (clause ${r.clause_ref})` : ""}</h3>
                      <blockquote className="doc-quote">{r.source.quote}</blockquote>
                      <p className="meta">
                        Category: {r.category}. Obligation: {r.obligation}
                        {r.obligation_corrected ? ", corrected from the RFP's own wording." : "."}
                      </p>
                    </div>
                    <div>
                      <h3>Your proposal</h3>
                      {!a && !props.traceFailed && <p className="muted">Waiting for the evidence trace.</p>}
                      {!a && props.traceFailed && <p className="muted">The evidence trace failed before this requirement was checked. Run the check again.</p>}
                      {a && a.flags.includes("not_assessed") && (
                        <p className="muted">The model returned no assessment for this requirement, so it is counted as missing until checked. Run the check again, or check it by hand.</p>
                      )}
                      {a && !a.flags.includes("not_assessed") && a.evidence.length === 0 && a.status === "verify" && <p className="muted">This is a submission rule that no proposal text can show. Check it by hand before you submit.</p>}
                      {a && !a.flags.includes("not_assessed") && a.evidence.length === 0 && a.status !== "verify" && <p className="muted">No text in the proposal answers this requirement.</p>}
                      {a?.evidence.map((e, i) => (
                        <figure key={i} className="evidence">
                          <blockquote className="doc-quote">
                            <Context text={props.proposal} start={e.start} end={e.end} />
                          </blockquote>
                          <figcaption>
                            Verified by Evidence Lock at characters {e.start.toLocaleString("en-US")}–{e.end.toLocaleString("en-US")}
                          </figcaption>
                        </figure>
                      ))}
                      {a && a.rejected_evidence.length > 0 && (
                        <div className="rejected">
                          <p>The model also cited text that is not in your proposal. Evidence Lock discarded it:</p>
                          {a.rejected_evidence.map((e, i) => (
                            <p key={i} className="rejected-quote">
                              <s>“{e.quote}”</s> <span>{REASON[e.reason] ?? e.reason}</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {a && (
                    <div className="assessment">
                      {downgraded && (
                        <p className="downgrade">
                          The model said <strong>{STATUS_LABEL[a.claimed_status].toLowerCase()}</strong>. Evidence Lock changed it to{" "}
                          <strong>{STATUS_LABEL[a.status].toLowerCase()}</strong>
                          {a.flags.includes("weak_evidence") ? " because the quoted text barely relates to the requirement." : " because its evidence could not be verified."}
                        </p>
                      )}
                      {a.reasoning && (
                        <p>
                          <strong>{downgraded ? "Model’s reasoning (not upheld):" : "Why:"}</strong> {a.reasoning}
                        </p>
                      )}
                      {a.gap && (
                        <p>
                          <strong>{a.status === "verify" ? "Check:" : "Gap:"}</strong> {a.gap}
                        </p>
                      )}
                    </div>
                  )}

                  {fix && <FixBlock fix={fix} />}
                  {!fix && a && a.status !== "met" && props.drafting && <p className="muted">Drafting a fix…</p>}
                </div>
              )}
            </div>
          );
        })}
        {rows.length === 0 && <p className="empty">No requirements match these filters.</p>}
      </div>
    </section>
  );
}

function Context({ text, start, end }: { text: string; start: number; end: number }) {
  const pad = 170;
  let a = Math.max(0, start - pad);
  let b = Math.min(text.length, end + pad);
  if (a > 0) a = text.indexOf(" ", a) + 1 || a;
  if (b < text.length) b = text.lastIndexOf(" ", b) > end ? text.lastIndexOf(" ", b) : b;
  return (
    <>
      {a > 0 && "…"}
      {text.slice(a, start)}
      <mark>{text.slice(start, end)}</mark>
      {text.slice(end, b)}
      {b < text.length && "…"}
    </>
  );
}

function FixBlock({ fix }: { fix: Fix }) {
  const [copied, setCopied] = useState(false);
  const parts = fix.fix_text.split(/(\[CONFIRM:[^\]]*\])/g);
  return (
    <div className="fix">
      <div className="fix-head">
        <h3>Suggested fix</h3>
        <p className="meta">
          {fix.placement && <>Goes in {fix.placement}. </>}
          {fix.owner && <>Owner: {fix.owner}. </>}
          Effort: {fix.effort}.
        </p>
        <button
          type="button"
          className="secondary small"
          onClick={async () => {
            await navigator.clipboard.writeText(fix.fix_text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied" : "Copy text"}
        </button>
      </div>
      <p className="fix-text">
        {parts.map((p, i) =>
          p.startsWith("[CONFIRM:") ? (
            <span key={i} className="confirm" title="Confirm this before submitting">
              {p.slice(9, -1).trim()}
            </span>
          ) : (
            <span key={i}>{p}</span>
          ),
        )}
      </p>
      {fix.placeholders > 0 && (
        <p className="meta">
          Highlighted items need confirmation before submission.
          {fix.guard_flagged.length > 0 && ` The guard marked ${fix.guard_flagged.length} unsupported ${fix.guard_flagged.length === 1 ? "specific" : "specifics"} the model left unmarked.`}
          {fix.signoff_required && " This fix changes or adds a commitment, so the guard requires sign-off before it goes in."}
        </p>
      )}
    </div>
  );
}

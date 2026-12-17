"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import type { Criterion, MandatoryCheck, Report } from "@/lib/schema";

const VERDICT_STYLE: Record<Report["verdict"], { label: string; tone: string; ring: string }> = {
  go: { label: "Go — bid", tone: "text-go", ring: "#1f7a4d" },
  "go-with-fixes": { label: "Go with fixes", tone: "text-fix", ring: "#b26b00" },
  "no-go": { label: "No-go", tone: "text-nogo", ring: "#b3261e" },
};

const STATUS_STYLE: Record<MandatoryCheck["status"], { label: string; cls: string }> = {
  met: { label: "Met", cls: "bg-go/10 text-go" },
  not_met: { label: "Not met", cls: "bg-nogo/10 text-nogo" },
  unclear: { label: "Not evidenced", cls: "bg-fix/10 text-fix" },
};

export function ReportView({
  report,
  coverLetter,
  letterMissing,
}: {
  report: Report;
  coverLetter: string;
  letterMissing: boolean;
}) {
  const v = VERDICT_STYLE[report.verdict];
  const criteria = [...report.criteria].sort((a, b) => b.weight - a.weight);
  const { quotes_checked, quotes_verified, quotes_removed } = report.integrity;

  return (
    <div className="space-y-10">
      {/* Verdict */}
      <section className="grid gap-6 rounded-lg border border-rule bg-white p-6 md:grid-cols-[auto_1fr] md:p-8">
        <ScoreRing value={report.weighted_score} color={v.ring} />
        <div>
          {report.assignment.title && (
            <p className="text-sm text-muted">
              {report.assignment.title}
              {report.assignment.contracting_entity && ` · ${report.assignment.contracting_entity}`}
            </p>
          )}
          <h2 className={`mt-1 font-serif text-3xl font-semibold ${v.tone}`}>{v.label}</h2>
          <p className="mt-2 max-w-2xl leading-relaxed">{report.verdict_reason}</p>
          <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs text-muted">
            {report.assignment.submission_deadline && (
              <Meta k="Deadline" v={report.assignment.submission_deadline} />
            )}
            {report.assignment.selection_method && <Meta k="Method" v={report.assignment.selection_method} />}
            <Meta k="Weights" v={report.weights_stated_in_tor ? "from ToR" : "partly inferred"} />
            <Meta
              k="Evidence"
              v={`${quotes_verified}/${quotes_checked} quotes verified${quotes_removed ? `, ${quotes_removed} removed` : ""}`}
            />
          </dl>
        </div>
      </section>

      {/* Mandatory */}
      {report.mandatory_extraction === "possibly_incomplete" && (
        <div role="alert" className="rounded-lg border border-fix/40 bg-fix/5 p-4 text-fix">
          The ToR appears to state more minimum qualifications (e.g. a degree or years of experience) than were
          extracted. Check its minimum qualifications manually before relying on this verdict.
        </div>
      )}
      {report.excluded.length > 0 && (
        <div role="status" className="rounded-lg border border-rule bg-white p-4 text-sm">
          <p className="font-medium">Needs your review: may concern a protected characteristic</p>
          <p className="mt-1 text-muted">
            These items were not assessed automatically and are left out of the score. While any are listed, the
            verdict cannot be “Go”. Check each one yourself against the ToR.
          </p>
          <ul className="mt-2 list-disc pl-5">
            {report.excluded.map((e) => (
              <li key={`${e.kind}-${e.id}`}>
                <span className="font-mono text-xs text-muted">{e.id}</span> {e.text}
              </li>
            ))}
          </ul>
        </div>
      )}
      {report.mandatory_extraction === "none_found" && (
        <p className="text-sm text-muted">
          No mandatory requirements were found in this ToR. Confirm its eligibility rules manually.
        </p>
      )}
      {report.mandatory.length > 0 && (
        <section>
          <SectionTitle n="01" title="Mandatory requirements" sub="Any “Not met” disqualifies the bid." />
          <ul className="divide-y divide-rule rounded-lg border border-rule bg-white">
            {report.mandatory.map((m) => (
              <li key={m.id} className="grid gap-2 p-4 md:grid-cols-[7rem_1fr]">
                <span className={`h-fit w-fit rounded px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[m.status].cls}`}>
                  {STATUS_STYLE[m.status].label}
                </span>
                <div>
                  <p className="font-medium">
                    <span className="font-mono text-xs text-muted">{m.id}</span> {m.requirement}
                  </p>
                  {m.evidence.map((q) => (
                    <Quote key={q} text={q} />
                  ))}
                  {m.note && <p className="mt-1 text-sm text-muted">{m.note}</p>}
                  <Flags flags={m.flags} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Criteria */}
      <section>
        <SectionTitle n="02" title="Scored criteria" sub="Ordered by the weight the panel gives them." />
        <div className="space-y-4">
          {criteria.map((c) => (
            <CriterionCard key={c.id} c={c} />
          ))}
        </div>
      </section>

      {/* Improvements + checklist */}
      <section className="grid gap-6 md:grid-cols-2">
        <ListCard title="Fix before you submit" items={report.suggested_improvements} />
        <ListCard title="Submission checklist" items={report.submission_checklist} />
      </section>

      {/* Cover letter */}
      {coverLetter && (
        <section>
          <SectionTitle
            n="03"
            title="Draft Expression of Interest"
            sub="Drafted only from your verified quotes, but the wording is AI-written. Check every claim against your CV before sending."
          />
          <CoverLetter text={coverLetter} />
        </section>
      )}
      {letterMissing && (
        <div role="status" className="rounded-lg border border-fix/40 bg-fix/5 p-4 text-fix">
          The report is complete, but the draft Expression of Interest was not returned. You can run the scoring
          again; this report stays on screen until a new one arrives.
        </div>
      )}
    </div>
  );
}

function CriterionCard({ c }: { c: Criterion }) {
  return (
    <article className="rounded-lg border border-rule bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="font-serif text-lg font-semibold">
          <span className="font-mono text-xs text-muted">{c.id}</span> {c.criterion}
        </h3>
        <p className="font-mono text-sm">
          <span className="font-semibold">{c.score}</span>
          <span className="text-muted">/100 × {c.weight}% = {c.weighted_points} pts</span>
        </p>
      </div>
      <div className="mt-3 h-1.5 w-full rounded bg-rule/60">
        <div className="h-1.5 rounded bg-accent" style={{ width: `${Math.max(2, c.score)}%` }} />
      </div>
      {c.rationale && <p className="mt-3 leading-relaxed">{c.rationale}</p>}
      {c.evidence.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-go">Verified evidence</p>
          {c.evidence.map((q) => (
            <Quote key={q} text={q} />
          ))}
        </div>
      )}
      {c.gaps.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-fix">Gaps</p>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {c.gaps.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </div>
      )}
      <Flags flags={c.flags} />
    </article>
  );
}

function CoverLetter({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "expression-of-interest.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="rounded-lg border border-rule bg-white">
      <div className="flex justify-end gap-2 border-b border-rule px-4 py-2">
        <button type="button" onClick={copy} className="rounded px-3 py-1 text-sm hover:bg-paper">
          {copied ? "Copied" : "Copy"}
        </button>
        <button type="button" onClick={download} className="rounded px-3 py-1 text-sm hover:bg-paper">
          Download .md
        </button>
      </div>
      <div className="prose-letter max-w-3xl p-6 md:p-8">
        {/* Model output is untrusted: never fetch images or render live links from it. */}
        <ReactMarkdown
          skipHtml
          disallowedElements={["img", "a"]}
          unwrapDisallowed
        >
          {text}
        </ReactMarkdown>
      </div>
    </div>
  );
}

function ScoreRing({ value, color }: { value: number; color: string }) {
  const r = 52;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <svg width="132" height="132" viewBox="0 0 132 132" role="img" aria-label={`Weighted score ${pct} out of 100`}>
      <circle cx="66" cy="66" r={r} fill="none" stroke="#dedad1" strokeWidth="10" />
      <circle
        cx="66"
        cy="66"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${(pct / 100) * circ} ${circ}`}
        transform="rotate(-90 66 66)"
      />
      <text x="66" y="64" textAnchor="middle" className="fill-ink font-serif text-[34px] font-semibold">
        {pct}
      </text>
      <text x="66" y="86" textAnchor="middle" className="fill-muted font-mono text-[11px]">
        / 100
      </text>
    </svg>
  );
}

function SectionTitle({ n, title, sub }: { n: string; title: string; sub: string }) {
  return (
    <div className="mb-4 flex items-baseline gap-3">
      <span className="font-mono text-xs text-muted">{n}</span>
      <div>
        <h2 className="font-serif text-2xl font-semibold">{title}</h2>
        <p className="text-sm text-muted">{sub}</p>
      </div>
    </div>
  );
}

function Quote({ text }: { text: string }) {
  return <blockquote className="mt-1.5 border-l-2 border-go/50 pl-3 text-sm italic text-ink/80">“{text}”</blockquote>;
}

function Flags({ flags }: { flags: string[] }) {
  if (flags.length === 0) return null;
  return (
    <ul className="mt-2 space-y-0.5">
      {flags.map((f) => (
        <li key={f} className="font-mono text-xs text-fix">
          ⚑ {f}
        </li>
      ))}
    </ul>
  );
}

function Meta({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-1.5">
      <dt>{k}:</dt>
      <dd className="text-ink">{v}</dd>
    </div>
  );
}

function ListCard({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="rounded-lg border border-rule bg-white p-5">
      <h3 className="font-serif text-lg font-semibold">{title}</h3>
      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item} className="flex gap-2 text-sm leading-relaxed">
            <span aria-hidden className="text-muted">
              □
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

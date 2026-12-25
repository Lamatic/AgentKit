"use client";

import { useState } from "react";
import { investigate, type Report, type Row } from "../actions/orchestrate";
import { findDrops, hasFigures } from "../lib/analysis.mjs";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

const monthName = (m: string) =>
  new Date(`${m}-15`).toLocaleString("en-US", { month: "long", year: "numeric" });

const signed = (n: number) => (n > 0 ? "+" : "") + fmt(n);

function causeOf(evidence: Row[]) {
  const last = evidence[evidence.length - 1];
  return last && last.label !== "All revenue" && !last.label.endsWith(" region") ? last : null;
}

// Before, the main cause, everything else, after.
function Waterfall({ evidence }: { evidence: Row[] }) {
  const total = evidence.find((r) => r.label === "All revenue");
  const cause = causeOf(evidence);
  if (!total || !cause) return null;
  const rest = total.change - cause.change;
  const mid = total.before + cause.change;
  const bars = [
    { label: "Before", from: 0, to: total.before, tone: "base", value: fmt(total.before) },
    { label: "Main cause", from: mid, to: total.before, tone: "down", value: signed(cause.change) },
    { label: "Everything else", from: Math.min(mid, total.after), to: Math.max(mid, total.after), tone: rest < 0 ? "soft" : "up", value: signed(rest) },
    { label: "After", from: 0, to: total.after, tone: "base", value: fmt(total.after) },
  ];
  const max = Math.max(total.before, mid, total.after);
  return (
    <section className="card">
      <h2>Revenue bridge</h2>
      {bars.map((b) => (
        <div className="bar" key={b.label}>
          <span>{b.label}</span>
          <div className="track"><i className={b.tone} style={{ marginLeft: `${(b.from / max) * 100}%`, width: `${((b.to - b.from) / max) * 100}%` }} /></div>
          <b>{b.value}</b>
        </div>
      ))}
    </section>
  );
}

function Tiles({ evidence }: { evidence: Row[] }) {
  const total = evidence.find((r) => r.label === "All revenue");
  if (!total) return null;
  const cause = causeOf(evidence);
  const percent = total.before ? (total.change / total.before) * 100 : 0;
  return (
    <div className="tiles">
      <div className="card"><span>Previous month</span><strong>{fmt(total.before)}</strong></div>
      <div className="card"><span>Selected month</span><strong>{fmt(total.after)}</strong></div>
      <div className="card"><span>Change</span><strong className={total.change < 0 ? "neg" : "pos"}>{signed(total.change)}</strong><small>{total.before ? `${percent.toFixed(1)}%` : "n/a"}</small></div>
      <div className="card"><span>Main cause</span><strong className="cause">{cause ? cause.label : "None identified"}</strong></div>
    </div>
  );
}

export default function Home() {
  const [question, setQuestion] = useState("Why did revenue drop?");
  const [current, setCurrent] = useState("2026-03");
  const [previous, setPrevious] = useState("2026-02");
  const [report, setReport] = useState<(Report & { current: string; previous: string }) | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(c = current, p = previous) {
    setCurrent(c);
    setPrevious(p);
    setBusy(true);
    setReport(null);
    setMessage("");
    try {
      const result = await investigate(question, c, p);
      if (typeof result === "string") setMessage(result);
      else {
        setReport({ ...result, current: c, previous: p });
        setMessage("");
      }
    } catch {
      setMessage("Could not reach the app. Is it still running?");
    }
    setBusy(false);
  }

  return (
    <>
      <header>
        <div><strong>Metric Root-Cause Agent</strong><span>Revenue investigation</span></div>
      </header>
      <main>
      <h1>Why did revenue change?</h1>
      <p className="lead">Choose two months. The answer comes with the figures behind it.</p>
      <div className="card">
        <label>Your question<textarea rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} /></label>
        <div className="row">
          <label>Month to explain<input type="month" value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
          <label>Compare with<input type="month" value={previous} onChange={(e) => setPrevious(e.target.value)} /></label>
          <button className="primary" onClick={() => ask()} disabled={busy}>{busy ? "Investigating..." : "Investigate"}</button>
        </div>
      </div>
      <p className="status" aria-live="polite">{message}</p>

      {report && (
        <>
          <Tiles evidence={report.evidence} />
          <section className="card">
            {report.sample && <p><strong>Sample mode:</strong> saved demo figures, not a live query.</p>}
            <h2>Finding: {monthName(report.current)} compared with {monthName(report.previous)}</h2>
            <p className="answer">{report.answer}</p>
            {report.evidence.length > 0 && (
              <span className={report.unverified.length === 0 && hasFigures(report.answer) ? "badge ok" : "badge warn"}>
                {!hasFigures(report.answer) ? "No figures to check" : report.unverified.length === 0 ? "✓ Numbers match the data, allowing rounding (meaning not checked)" : `Check these figures: ${report.unverified.join(", ")}`}
              </span>
            )}
          </section>
          <Waterfall evidence={report.evidence} />
          {report.evidence.length > 0 && (
            <div className="card scroll">
              <h2>Evidence</h2>
              <table>
                <thead><tr><th>Segment</th><th>Before</th><th>After</th><th>Change</th></tr></thead>
                <tbody>
                  {report.evidence.map((r) => (
                    <tr key={r.label} className={r === causeOf(report.evidence) ? "hit" : ""}><td>{r.label}</td><td>{fmt(r.before)}</td><td>{fmt(r.after)}</td><td className={r.change < 0 ? "neg" : "pos"}>{signed(r.change)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {findDrops(report.trend).length > 0 && (
            <section className="card">
              <h2>Other months worth investigating</h2>
              {findDrops(report.trend).map((d) => (
                <button key={d.month} disabled={busy} onClick={() => ask(d.month, d.previous)}>
                  {monthName(d.month)}: {(d.change * 100).toFixed(1)}%
                </button>
              ))}
            </section>
          )}
        </>
      )}
    </main>
    </>
  );
}





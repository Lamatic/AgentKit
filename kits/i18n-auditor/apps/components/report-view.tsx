"use client";

import { useMemo, useState } from "react";
import { Check, ClipboardCopy, Download, Info, ShieldCheck, Sparkles } from "lucide-react";
import { CHECK_LABEL, type Finding } from "@/lib/checks";
import { toMarkdown, type AuditSuccess } from "@/lib/report";
import type { AiIssue } from "@/lib/verify";
import { Highlight } from "./highlight";

type Filter = "all" | "error" | "warning" | "ai";

type Row = { key: string; findings: Finding[]; ai: AiIssue[] };

export function ReportView({ result }: { result: AuditSuccess }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const { report, ai } = result;
  const aiIssues = ai.status === "done" ? ai.issues : [];

  const rows = useMemo(() => {
    const map = new Map<string, Row>();
    const row = (key: string) => map.get(key) ?? map.set(key, { key, findings: [], ai: [] }).get(key)!;
    for (const f of report.findings) row(f.key).findings.push(f);
    for (const i of aiIssues) row(i.key).ai.push(i);
    const rank = (r: Row) =>
      r.findings.some((f) => f.severity === "error") ? 0 : r.ai.some((i) => i.severity === "major") ? 1 : 2;
    return [...map.values()].sort((a, b) => rank(a) - rank(b));
  }, [report.findings, aiIssues]);

  const visible = rows
    .filter((r) => !query || r.key.toLowerCase().includes(query.toLowerCase()))
    .map((r) => ({
      ...r,
      findings: filter === "all" ? r.findings : r.findings.filter((f) => f.severity === filter),
      ai: filter === "all" || filter === "ai" ? r.ai : [],
    }))
    .filter((r) => r.findings.length + r.ai.length > 0);

  const { stats } = report;
  const pct = stats.sourceKeys ? Math.round((stats.translated / stats.sourceKeys) * 100) : 0;
  const clean = report.findings.length === 0 && aiIssues.length === 0;

  async function copyMarkdown() {
    await navigator.clipboard.writeText(toMarkdown(result));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function downloadJson() {
    const { strings: _strings, ...rest } = result;
    const blob = new Blob([JSON.stringify(rest, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `i18n-audit-${result.sourceLocale}-${result.targetLocale}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card">
          <div className="text-xs text-muted">Translated</div>
          <div className="mt-1 text-xl font-semibold tabular-nums">
            {stats.translated}
            <span className="text-sm font-normal text-muted"> / {stats.sourceKeys}</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-border">
            <div className="h-1.5 rounded-full bg-ok" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <Stat label="Errors" value={stats.errors} tone="error" hint="Will break or lose text at runtime" />
        <Stat label="Warnings" value={stats.warnings} tone="warn" hint="Likely problems worth a look" />
        <Stat
          label="AI review"
          value={ai.status === "done" ? aiIssues.length : "–"}
          tone="primary"
          hint={
            ai.status === "done"
              ? `${ai.reviewed} of ${ai.reviewable} strings reviewed`
              : ai.status === "failed"
                ? "Review failed"
                : "Not run"
          }
        />
      </div>

      {ai.status !== "done" && (
        <Notice tone={ai.status === "failed" ? "warn" : "info"}>
          {ai.status === "failed" ? `AI review failed: ${ai.error}. Code checks below are complete.` : ai.reason}
        </Notice>
      )}
      {ai.status === "done" && ai.summary && (
        <div className="card flex gap-3 text-sm">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div>
            <p>{ai.summary}</p>
            {ai.reviewed < ai.reviewable && (
              <p className="mt-1 text-xs text-muted">
                The AI reviewed the first {ai.reviewed} of {ai.reviewable} translated strings; all strings were code-checked.
              </p>
            )}
            {ai.discarded.length > 0 && (
              <details className="mt-1 text-xs text-muted">
                <summary className="cursor-pointer">
                  {ai.discarded.length} AI claim{ai.discarded.length === 1 ? "" : "s"} discarded by verification
                </summary>
                <ul className="mt-1 list-disc pl-5">
                  {ai.discarded.map((d, i) => (
                    <li key={i}>
                      <code>{d.key}</code>: {d.reason}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </div>
      )}
      {result.parseWarnings.length > 0 && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer">{result.parseWarnings.length} parser note(s)</summary>
          <ul className="mt-1 list-disc pl-5">
            {result.parseWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-md border border-border bg-card p-0.5 text-sm" role="tablist">
          {(
            [
              ["all", "All"],
              ["error", "Errors"],
              ["warning", "Warnings"],
              ["ai", "AI review"],
            ] as const
          ).map(([f, label]) => (
            <button
              key={f}
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={`rounded px-3 py-1 ${filter === f ? "bg-primary-soft font-medium text-primary" : "text-muted hover:text-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          className="input w-48 py-1.5"
          placeholder="Filter by key"
          aria-label="Filter by key"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="ml-auto flex gap-2">
          <button className="btn" onClick={copyMarkdown}>
            {copied ? <Check className="h-4 w-4 text-ok" /> : <ClipboardCopy className="h-4 w-4" />}
            {copied ? "Copied" : "Copy as Markdown"}
          </button>
          <button className="btn" onClick={downloadJson}>
            <Download className="h-4 w-4" />
            JSON
          </button>
        </div>
      </div>

      {clean ? (
        <div className="card flex items-center gap-3 text-sm">
          <ShieldCheck className="h-5 w-5 text-ok" />
          No problems found. The translation matches the source structurally
          {ai.status === "done" ? " and the AI reviewer had no corrections." : "."}
        </div>
      ) : visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Nothing matches this filter.</p>
      ) : (
        <ul className="space-y-3">
          {visible.map((r) => (
            <KeyCard key={r.key} row={r} strings={result.strings[r.key] ?? {}} sourceLocale={result.sourceLocale} targetLocale={result.targetLocale} />
          ))}
        </ul>
      )}
    </div>
  );
}

function KeyCard({
  row,
  strings,
  sourceLocale,
  targetLocale,
}: {
  row: Row;
  strings: { source?: string; target?: string };
  sourceLocale: string;
  targetLocale: string;
}) {
  return (
    <li className="card">
      <code className="text-sm font-semibold">{row.key}</code>
      <dl className="mt-2 grid grid-cols-[3.5rem_1fr] gap-x-2 gap-y-1 text-sm">
        <dt className="font-mono text-xs leading-5 text-muted">{sourceLocale}</dt>
        <dd>{strings.source !== undefined ? <Highlight text={strings.source} /> : <span className="italic text-muted">(not in source)</span>}</dd>
        <dt className="font-mono text-xs leading-5 text-muted">{targetLocale}</dt>
        <dd>{strings.target !== undefined ? <Highlight text={strings.target} /> : <span className="italic text-muted">(missing)</span>}</dd>
      </dl>
      <ul className="mt-3 space-y-2 border-t border-border pt-3 text-sm">
        {row.findings.map((f, i) => (
          <li key={`f${i}`} className="flex gap-2">
            <Badge tone={f.severity === "error" ? "error" : "warn"}>{CHECK_LABEL[f.check]}</Badge>
            <span>{f.message}</span>
          </li>
        ))}
        {row.ai.map((issue, i) => (
          <li key={`a${i}`} className="flex gap-2">
            <Badge tone="primary">
              AI · {issue.category}
              {issue.severity === "major" ? " · major" : ""}
            </Badge>
            <div className="min-w-0">
              <p>{issue.explanation}</p>
              {issue.suggestion && <Suggestion text={issue.suggestion} />}
              {issue.suggestionRejected && (
                <p className="mt-1 flex gap-1 text-xs text-muted">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {issue.suggestionRejected}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </li>
  );
}

function Suggestion({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-1.5 flex items-start gap-2 rounded-md bg-ok-soft px-2.5 py-1.5">
      <span className="text-xs font-medium leading-5 text-ok">Fix</span>
      <span className="min-w-0 flex-1">
        <Highlight text={text} />
      </span>
      <button
        className="shrink-0 text-muted hover:text-foreground"
        aria-label="Copy suggested translation"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
      >
        {copied ? <Check className="h-4 w-4 text-ok" /> : <ClipboardCopy className="h-4 w-4" />}
      </button>
    </div>
  );
}

const TONE = {
  error: "bg-error-soft text-error",
  warn: "bg-warn-soft text-warn",
  primary: "bg-primary-soft text-primary",
  info: "bg-primary-soft text-foreground",
} as const;

function Badge({ tone, children }: { tone: keyof typeof TONE; children: React.ReactNode }) {
  return <span className={`h-fit shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${TONE[tone]}`}>{children}</span>;
}

function Stat({ label, value, tone, hint }: { label: string; value: number | string; tone: "error" | "warn" | "primary"; hint: string }) {
  const color = { error: "text-error", warn: "text-warn", primary: "text-primary" }[tone];
  return (
    <div className="card">
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-1 text-xl font-semibold tabular-nums ${value === 0 ? "text-ok" : color}`}>{value}</div>
      <div className="mt-1 text-xs text-muted">{hint}</div>
    </div>
  );
}

function Notice({ tone, children }: { tone: "warn" | "info"; children: React.ReactNode }) {
  return (
    <div className={`flex gap-2 rounded-lg px-3 py-2 text-sm ${TONE[tone]}`}>
      <Info className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{children}</p>
    </div>
  );
}

import type { ReactNode } from "react";
import { STATUS } from "@/lib/status";
import type { CheckedResult } from "@/lib/verify";

type Span = { start: number; end: number; ids: string[]; status: CheckedResult["status"] };

// collect the verified quote ranges and merge overlaps so nothing gets highlighted twice
export function evidenceSpans(results: CheckedResult[]): Span[] {
  const spans = results
    .filter((r) => (r.status === "met" || r.status === "partial") && r.match.start !== null && r.match.end !== null)
    .map((r) => ({ start: r.match.start as number, end: r.match.end as number, ids: [r.id], status: r.status }))
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const merged: Span[] = [];
  for (const s of spans) {
    const last = merged[merged.length - 1];
    if (last && s.start < last.end) {
      last.end = Math.max(last.end, s.end);
      last.ids.push(...s.ids);
      if (s.status === "met") last.status = "met";
    } else {
      merged.push({ ...s, ids: [...s.ids] });
    }
  }
  return merged;
}

export function HighlightedDraft({ draft, results }: { draft: string; results: CheckedResult[] }) {
  const spans = evidenceSpans(results);
  if (spans.length === 0) return null;

  const parts: ReactNode[] = [];
  let cursor = 0;
  spans.forEach((s, i) => {
    if (s.start > cursor) parts.push(draft.slice(cursor, s.start));
    parts.push(
      <mark
        key={i}
        className={`rounded px-0.5 underline decoration-2 underline-offset-2 ${STATUS[s.status].mark}`}
        title={`Evidence for ${s.ids.join(", ")}`}
      >
        {draft.slice(s.start, s.end)}
        <sup className="ml-0.5 text-[10px] font-semibold not-italic text-slate-500">{s.ids.join(",")}</sup>
      </mark>,
    );
    cursor = s.end;
  });
  if (cursor < draft.length) parts.push(draft.slice(cursor));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold">Your draft, with the verified evidence highlighted</h2>
      <p className="mt-1 text-sm text-slate-500">
        Only quotes that were found in your draft are highlighted. The small labels show which criterion each one
        supports.
      </p>
      <div className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-800">{parts}</div>
    </div>
  );
}

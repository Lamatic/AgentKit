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

/** The checked draft as ruled paper, with every verified quote highlighted and tagged with its criterion. */
export function HighlightedDraft({ draft, results }: { draft: string; results: CheckedResult[] }) {
  const spans = evidenceSpans(results);

  const parts: ReactNode[] = [];
  let cursor = 0;
  spans.forEach((s, i) => {
    if (s.start > cursor) parts.push(draft.slice(cursor, s.start));
    parts.push(
      <mark
        key={i}
        className={`box-decoration-clone rounded-[2px] px-0.5 ${STATUS[s.status].mark}`}
        title={`Evidence for ${s.ids.join(", ")}`}
      >
        {draft.slice(s.start, s.end)}
        <sup className="ml-1 font-sans text-[11px] font-semibold not-italic text-tag">{s.ids.join(", ")}</sup>
      </mark>,
    );
    cursor = s.end;
  });
  if (cursor < draft.length) parts.push(draft.slice(cursor));

  return <div className="ruled whitespace-pre-wrap font-serif text-[1.125rem] text-ink">{parts}</div>;
}

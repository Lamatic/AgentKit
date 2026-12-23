import { parseRubric } from "@/lib/rubric";

/** What the app understood from the pasted rubric, before a check is spent on it. Plain code, nothing is sent. */
export function RubricPreview({ rubric }: { rubric: string }) {
  if (!rubric.trim()) return null;
  const parsed = parseRubric(rubric);
  if (!parsed.ok) return <p className="text-sm text-red-pen">{parsed.error}</p>;

  const { criteria } = parsed;
  const marked = criteria.filter((c) => c.marks !== null).length;
  const total = Math.round(criteria.reduce((sum, c) => sum + (c.marks ?? 0), 0) * 100) / 100;
  const count = `${criteria.length} ${criteria.length === 1 ? "criterion" : "criteria"}`;

  return (
    <section aria-label="How your rubric was read" className="text-sm">
      <p className="font-medium">
        Read as {count}
        {marked === criteria.length && `, ${total} marks in total`}
      </p>
      <p className="text-ink-soft">
        {marked > 0 && marked < criteria.length && "Some have no marks, so they will all count the same. "}
        If this isn&apos;t right, edit the rubric above.
      </p>
      {/* a keyboard user has to be able to scroll it */}
      <ol tabIndex={0} aria-label="Criteria" className="mt-2 max-h-56 divide-y divide-line overflow-y-auto rounded-md border border-line bg-paper px-3">
        {criteria.map((c) => (
          <li key={c.id} className="flex justify-between gap-4 py-1.5">
            <span className="min-w-0 break-words">{c.criterion}</span>
            {marked > 0 && <span className="shrink-0 tabular-nums text-ink-soft">{c.marks ?? "no marks"}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

import { useRef } from "react";
import { parseRubric, rubricText, type Criterion } from "@/lib/rubric";

type Props = {
  rubric: string;
  /** rewrites the rubric box with the corrected list, so the box always holds what gets checked */
  onCorrect: (rubric: string) => void;
  /** set once the list has been corrected, to go back to the pasted text */
  onUndo: (() => void) | null;
  disabled: boolean;
};

/** What the app understood from the pasted rubric, before a check is spent on it. Plain code, nothing is sent. */
export function RubricPreview({ rubric, onCorrect, onUndo, disabled }: Props) {
  const heading = useRef<HTMLParagraphElement>(null);
  const undo = onUndo && (
    <button type="button" onClick={onUndo} disabled={disabled} className="min-h-11 font-medium underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink disabled:opacity-50">
      Go back to what I pasted
    </button>
  );
  if (!rubric.trim()) return null;
  const parsed = parseRubric(rubric);
  if (!parsed.ok) {
    return (
      <div className="text-sm">
        <p className="text-red-pen">{parsed.error}</p>
        {undo}
      </div>
    );
  }

  const { criteria } = parsed;
  const marked = criteria.filter((c) => c.marks !== null).length;
  const total = Math.round(criteria.reduce((sum, c) => sum + (c.marks ?? 0), 0) * 100) / 100;

  function remove(id: string) {
    onCorrect(rubricText(criteria.filter((c) => c.id !== id)));
    // the button that had the focus is gone now
    heading.current?.focus();
  }

  function setMarks(changed: Criterion, typed: string) {
    const n = Number(typed);
    const marks = typed.trim() !== "" && n > 0 && n < 1000 ? Math.round(n * 100) / 100 : null;
    if (marks !== changed.marks) onCorrect(rubricText(criteria.map((c) => (c.id === changed.id ? { ...c, marks } : c))));
  }

  return (
    <section aria-label="How your rubric was read" className="text-sm">
      <p ref={heading} tabIndex={-1} className="font-medium outline-none">
        Read as {criteria.length} {criteria.length === 1 ? "criterion" : "criteria"}
        {marked === criteria.length && `, ${total} marks in total`}
      </p>
      <p className="text-ink-soft">
        {marked > 0 && marked < criteria.length && "Some have no marks, so they will all count the same. "}
        Check this before you run it. Remove rows that aren&apos;t criteria and fix the marks.
      </p>
      <ol className="mt-2 max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line bg-paper pl-3">
        {criteria.map((c) => (
          <li key={`${c.id} ${c.criterion} ${c.marks}`} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 py-1.5 [overflow-wrap:anywhere]">{c.criterion}</span>
            <input
              defaultValue={c.marks ?? ""}
              onBlur={(e) => setMarks(c, e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault(); // Enter would send the form
                e.currentTarget.blur();
              }}
              inputMode="decimal"
              maxLength={6}
              disabled={disabled}
              placeholder="–"
              aria-label={`Marks for ${c.criterion}`}
              className="h-9 w-14 shrink-0 rounded border border-transparent bg-transparent text-right tabular-nums hover:border-line focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25"
            />
            <button
              type="button"
              onClick={() => remove(c.id)}
              disabled={disabled || criteria.length === 1}
              aria-label={`Remove ${c.criterion}`}
              className="grid size-11 shrink-0 place-items-center text-lg text-ink-soft hover:text-red-pen disabled:opacity-30"
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      {undo}
    </section>
  );
}

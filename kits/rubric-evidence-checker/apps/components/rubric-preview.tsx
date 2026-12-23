import { useRef, useState } from "react";
import { parseRubric, type Criterion } from "@/lib/rubric";

type Props = {
  rubric: string;
  /** changes the list and writes it back into the rubric box, so the box always holds what gets checked */
  onCorrect: (change: (rows: Criterion[]) => Criterion[]) => void;
  /** set once the list has been corrected, to go back to the pasted text */
  onUndo: (() => void) | null;
  disabled: boolean;
};

const MAX_MARKS = 999;

/** "2,5" and "10%" are fine. Null when it's empty, undefined when it can't be marks. */
function readMarks(typed: string): number | null | undefined {
  const plain = typed.trim().replace(/%$/, "").trim().replace(",", ".");
  if (plain === "") return null;
  if (!/^\d{1,3}(?:\.\d+)?$/.test(plain)) return undefined;
  const marks = Math.round(Number(plain) * 100) / 100;
  return marks > 0 ? marks : undefined;
}

type RowProps = { c: Criterion; disabled: boolean; canRemove: boolean; onMarks: (marks: number | null) => void; onRemove: () => void };

function Row({ c, disabled, canRemove, onMarks, onRemove }: RowProps) {
  // what's being typed, or null when the box shows the criterion's own marks
  const [typed, setTyped] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);

  function commit() {
    if (typed === null) return;
    const marks = readMarks(typed);
    setWrong(marks === undefined);
    setTyped(null);
    if (marks !== undefined && marks !== c.marks) onMarks(marks);
  }

  return (
    <li className="py-1">
      <div className="flex items-center gap-1">
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{c.criterion}</span>
        <input
          value={typed ?? c.marks ?? ""}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault(); // Enter would send the form
            commit();
          }}
          inputMode="decimal"
          disabled={disabled}
          placeholder="–"
          aria-label={`Marks for ${c.criterion}`}
          className="h-10 w-14 shrink-0 rounded border border-line bg-paper px-2 text-right tabular-nums focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25"
        />
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled || !canRemove}
          aria-label={`Remove ${c.criterion}`}
          className="grid size-11 shrink-0 place-items-center text-lg text-ink-soft hover:text-red-pen disabled:opacity-30"
        >
          ×
        </button>
      </div>
      <p role="status" className={wrong ? "pb-1 pr-3 text-red-pen" : "sr-only"}>
        {wrong && `Marks have to be a number from 0.01 to ${MAX_MARKS}, so they weren't changed.`}
      </p>
    </li>
  );
}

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
  const criteria = parsed.criteria;
  if (!parsed.ok && !criteria) {
    return (
      <div className="text-sm">
        <p className="text-red-pen">{parsed.error}</p>
        {undo}
      </div>
    );
  }

  if (!criteria) return null;
  const rows = criteria;
  const marked = rows.filter((c) => c.marks !== null).length;
  const total = Math.round(criteria.reduce((sum, c) => sum + (c.marks ?? 0), 0) * 100) / 100;

  // this list can be a moment behind the box, so rows are found by their text, not their position
  function remove(row: Criterion) {
    onCorrect((latest) => latest.filter((c) => c.criterion !== row.criterion));
    // the button that had the focus is gone now
    heading.current?.focus();
  }

  return (
    <section aria-label="How your rubric was read" className="text-sm">
      <p ref={heading} tabIndex={-1} className="font-medium outline-none">
        Read as {criteria.length} {criteria.length === 1 ? "criterion" : "criteria"}
        {marked === criteria.length && `, ${total} marks in total`}
      </p>
      {!parsed.ok && <p className="text-red-pen">{parsed.error}</p>}
      <p className="text-ink-soft">
        {marked > 0 && marked < criteria.length && "Some have no marks, so they will all count the same. "}
        Each row is one criterion, a point you get marks for. Remove rows that aren&apos;t, or that a draft can&apos;t show, like &quot;handed in on time&quot;. Fix the marks if they&apos;re wrong.
      </p>
      <ol className="mt-2 max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line bg-paper pl-3">
        {rows.map((c) => (
          <Row
            key={`${c.id} ${c.criterion}`}
            c={c}
            disabled={disabled}
            canRemove={rows.length > 1}
            onMarks={(marks) => onCorrect((latest) => latest.map((r) => (r.criterion === c.criterion ? { ...r, marks } : r)))}
            onRemove={() => remove(c)}
          />
        ))}
      </ol>
      {undo}
    </section>
  );
}

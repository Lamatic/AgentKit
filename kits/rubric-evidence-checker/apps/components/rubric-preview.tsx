import { useRef, useState } from "react";
import { findDoubt } from "@/lib/doubts";
import { isOutside } from "@/lib/outside";
import { parseRubric, type Criterion } from "@/lib/rubric";

type Props = {
  rubric: string;
  /** changes the list and writes it back into the rubric box, so the box always holds what gets checked */
  onCorrect: (change: (rows: Criterion[]) => Criterion[]) => void;
  /** set once the list has been corrected, to go back to the pasted text */
  onUndo: (() => void) | null;
  /** the text as it was pasted, before any correction */
  pasted: string;
  /** lets the AI read the pasted text instead. Null when that flow isn't set up */
  onRead: (() => void) | null;
  reading: boolean;
  /** set when the list came from the AI: what the student should know about it */
  readByAI: string[] | null;
  /** what went wrong, or that it's waiting to try again */
  readNote: string | null;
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
      {isOutside(c.criterion) && <p className="pb-1 pr-3 text-ink-soft">A draft can&apos;t show this, so it won&apos;t be checked or scored.</p>}
      <p role="status" className={wrong ? "pb-1 pr-3 text-red-pen" : "sr-only"}>
        {wrong && `Marks have to be a number from 0.01 to ${MAX_MARKS}, so they weren't changed.`}
      </p>
    </li>
  );
}

/** What the app understood from the pasted rubric, before a check is spent on it. Nothing is sent unless the AI is asked to read it. */
export function RubricPreview({ rubric, onCorrect, onUndo, pasted, onRead, reading, readByAI, readNote, disabled }: Props) {
  const heading = useRef<HTMLParagraphElement>(null);
  const undo = onUndo && (
    <button type="button" onClick={onUndo} disabled={disabled} className="min-h-11 font-medium underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink disabled:opacity-50">
      Go back to what I pasted
    </button>
  );
  if (!rubric.trim()) return null;
  const parsed = parseRubric(rubric);
  const doubt = parsed.criteria ? findDoubt(pasted, parsed.criteria) : null;
  const readButton = onRead && readByAI === null && (
    <div className="my-3 flex flex-wrap items-center gap-x-4 gap-y-1">
      <button
        type="button"
        onClick={onRead}
        disabled={disabled}
        className="min-h-11 rounded-md border border-ink px-4 py-2 font-medium transition-colors hover:bg-paper disabled:cursor-wait disabled:opacity-50"
      >
        {reading ? "The AI is reading it…" : "Let the AI read it"}
      </button>
      <span className="text-ink-soft">For rows that are wrong or missing. Uses one of your checks.</span>
    </div>
  );
  const status = (
    <p role="status" className={readNote ? "my-2 text-red-pen" : "sr-only"}>
      {readNote}
    </p>
  );
  const criteria = parsed.criteria;
  if (!parsed.ok && !criteria) {
    return (
      <div className="text-sm">
        <p className="text-red-pen">{parsed.error}</p>
        {readButton}
        {status}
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
      {parsed.ok && doubt && <p className="text-red-pen">{doubt} Check the list{readButton && ", or let the AI read it"}.</p>}
      {readByAI && (
        <p>
          Read by the AI. Code found these names and marks in your text, but it can't tell if a mark belongs to its row, so compare them. {readByAI.join(" ")}
        </p>
      )}
      <p className="text-ink-soft">
        {marked > 0 && marked < criteria.length && "Some have no marks, so they will all count the same. "}
        Each row is one criterion, a point you get marks for. Remove rows that aren&apos;t, and fix the marks if they&apos;re wrong.
      </p>
      {readButton}
      {status}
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

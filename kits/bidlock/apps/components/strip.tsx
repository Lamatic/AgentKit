"use client";

import type { Assessment, Requirement, Status } from "@/lib/types";
import { displayStatus } from "@/lib/scoring";

export const STATUS_LABEL: Record<Status, string> = { met: "Met", partial: "Partial", conflict: "Conflict", missing: "Missing", verify: "Check by hand" };
const ORDER: Status[] = ["met", "partial", "conflict", "missing", "verify"];

/** One cell per requirement, in RFP order. Taller cells are mandatory. */
export default function Strip(props: {
  requirements: Requirement[];
  matrix: Assessment[];
  counts: Record<Status, number>;
  onPick: (id: string) => void;
}) {
  const byId = new Map(props.matrix.map((m) => [m.id, m]));
  return (
    <figure className="strip">
      <div className="strip-cells" role="list" aria-label="Requirements in RFP order, colored by status">
        {props.requirements.map((r) => {
          const status = displayStatus(r, byId.get(r.id)) ?? "missing";
          const label = `${r.clause_ref ? `Clause ${r.clause_ref}` : r.id}, ${r.obligation}, ${status === "note" ? "Note" : STATUS_LABEL[status]}: ${r.requirement}`;
          return (
            <span key={r.id} role="listitem" className="cell-slot">
              <button
                type="button"
                className={`cell cell-${status} cell-${r.obligation}`}
                title={label}
                aria-label={label}
                onClick={() => props.onPick(r.id)}
              />
            </span>
          );
        })}
      </div>
      <figcaption className="strip-legend">
        {ORDER.map((s) => (
          <span key={s} className={`legend legend-${s}`}>
            <i aria-hidden /> {STATUS_LABEL[s]} {props.counts[s]}
          </span>
        ))}
        <span className="legend-note">Tall cells are mandatory, short ones desirable, dots are notes. Select a cell to open it.</span>
      </figcaption>
    </figure>
  );
}

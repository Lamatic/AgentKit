const HANDED_IN = "(?:submitted|handed in|turned in|uploaded)";
const DEADLINE = "(?:on time|late|(?:by|before) the (?:deadline|due date))";
const OUTSIDE = new RegExp(
  "^(?:(?:the |your )?(?:work|assignment|essay|report|paper|draft|project|it) (?:is|was) )?" +
    `(?:${HANDED_IN} ${DEADLINE}|(?:on[- ]time|timely|punctual|late) (?:submission|hand-?in)|submission on time|timeliness|punctuality|` +
    "(?:meets?|meeting) (?:the |all )?deadlines?|(?:class )?attendance|(?:class )?participation|eye contact|body language)" +
    "(?<more>\\s*[:(].*)?[.]?$",
  "i",
);
// what can follow a colon or bracket without asking for anything in the draft: "Eye contact: looks at the audience"
const SAME_THING = new Set(
  ("a all always and assignment at attends audience before by class classes contact date deadline discussion discussions due " +
    "essay every handed in is it keeps lectures lessons looks maintains makes no on or participates report seminars sessions " +
    "student students submitted takes part the time to turned was with work").split(" "),
);

/**
 * "Submitted on time" can earn marks, but no draft can show it. These points are left out of the check and the
 * score, and listed for the student instead. Only when that is all the criterion asks for: a real point that's
 * skipped by mistake makes the score too high, so any other word means it's checked.
 */
export function isOutside(criterion: string): boolean {
  const found = OUTSIDE.exec(criterion.trim());
  return found !== null && (found.groups?.more?.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).every((w) => SAME_THING.has(w));
}

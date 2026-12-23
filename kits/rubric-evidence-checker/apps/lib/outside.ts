const HANDED_IN = "(?:submitted|handed in|turned in|uploaded)";
const DEADLINE = "(?:on time|late|(?:by|before) the (?:deadline|due date))";
const OUTSIDE = new RegExp(
  "^(?:(?:the |your )?(?:work|assignment|essay|report|paper|draft|project|it) (?:is|was) )?" +
    `(?:${HANDED_IN} ${DEADLINE}|(?:on[- ]time|timely|punctual|late) (?:submission|hand-?in)|submission on time|timeliness|punctuality|` +
    "(?:meets?|meeting) (?:the |all )?deadlines?|(?:class )?attendance|(?:class )?participation|eye contact|body language)" +
    "(?:\\s*[:(].*)?[.]?$",
  "i",
);

/**
 * "Submitted on time" can earn marks, but no draft can show it. These points are left out of the check and the
 * score, and listed for the student instead. Only when that is all the criterion asks for.
 */
export const isOutside = (criterion: string) => OUTSIDE.test(criterion.trim());

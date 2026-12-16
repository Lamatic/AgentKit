// Code: Compute Verdict
// Flow: tor-fit-scorer
//
// "The LLM proposes, code decides."
// 1. Verifies every evidence quote the scoring model returned actually appears in the
//    applicant's profile text (whitespace/case/quote-mark insensitive). Unverifiable
//    quotes are dropped.
// 2. Caps any criterion score above 40 that has no verified evidence, and downgrades a
//    "met" mandatory requirement with no verified evidence to "unclear".
// 3. Normalises the ToR weights to 100 and computes the weighted score deterministically.
// 4. Applies a fixed verdict rule:
//      any mandatory "not_met"                         -> "no-go"
//      score >= 70 and every mandatory "met"           -> "go"
//      score >= 55                                     -> "go-with-fixes"
//      otherwise                                       -> "no-go"

const profileText = {{triggerNode_1.output.profile_text}};
const frame = {{InstructorLLMNode_208.output}};
const scoring = {{InstructorLLMNode_833.output}};

const UNVERIFIED_SCORE_CAP = 40;
const GO_THRESHOLD = 70;
const FIX_THRESHOLD = 55;

function normalise(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/^[\s"'.,;:-]+|[\s"'.,;:-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const haystack = normalise(profileText);
let quotesChecked = 0;
let quotesVerified = 0;

function verifyQuotes(quotes) {
  const verified = [];
  const rejected = [];
  for (const quote of Array.isArray(quotes) ? quotes : []) {
    const needle = normalise(quote);
    if (!needle) continue;
    quotesChecked += 1;
    if (needle.length >= 8 && haystack.includes(needle)) {
      quotesVerified += 1;
      verified.push(String(quote).trim());
    } else {
      rejected.push(String(quote).trim());
    }
  }
  return { verified, rejected };
}

function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

const frameCriteria = Array.isArray(frame && frame.evaluation_criteria) ? frame.evaluation_criteria : [];
const frameMandatory = Array.isArray(frame && frame.mandatory_requirements) ? frame.mandatory_requirements : [];
const scoreById = {};
for (const s of Array.isArray(scoring && scoring.criteria_scores) ? scoring.criteria_scores : []) {
  scoreById[String(s.criterion_id)] = s;
}
const checkById = {};
for (const c of Array.isArray(scoring && scoring.mandatory_checks) ? scoring.mandatory_checks : []) {
  checkById[String(c.requirement_id)] = c;
}

// --- Weights ---
const rawWeights = frameCriteria.map((c) => clamp(c.weight, 0, 1000));
const weightSum = rawWeights.reduce((a, b) => a + b, 0);
const weights = rawWeights.map((w) =>
  weightSum > 0 ? (w / weightSum) * 100 : frameCriteria.length ? 100 / frameCriteria.length : 0
);

// --- Criteria ---
const criteria = frameCriteria.map((c, i) => {
  const s = scoreById[String(c.id)] || {};
  const { verified, rejected } = verifyQuotes(s.evidence);
  const modelScore = clamp(s.score, 0, 100);
  const capped = verified.length === 0 && modelScore > UNVERIFIED_SCORE_CAP;
  const score = capped ? UNVERIFIED_SCORE_CAP : modelScore;
  const flags = [];
  if (!s.criterion_id) flags.push("Not scored by the model; treated as 0.");
  if (capped) flags.push(`Score capped at ${UNVERIFIED_SCORE_CAP}: no evidence quote could be verified in the profile.`);
  if (rejected.length) flags.push(`${rejected.length} quote(s) not found in the profile and removed.`);
  return {
    id: String(c.id),
    criterion: c.criterion,
    weight: Math.round(weights[i] * 10) / 10,
    weight_stated: Boolean(c.weight_stated),
    what_evaluators_look_for: c.what_evaluators_look_for || "",
    model_score: modelScore,
    score,
    weighted_points: Math.round(((score * weights[i]) / 100) * 10) / 10,
    rationale: s.rationale || "",
    evidence: verified,
    gaps: Array.isArray(s.gaps) ? s.gaps : [],
    flags,
  };
});

// --- Mandatory requirements ---
const mandatory = frameMandatory.map((m) => {
  const c = checkById[String(m.id)] || {};
  const { verified, rejected } = verifyQuotes(c.evidence);
  let status = ["met", "not_met", "unclear"].includes(c.status) ? c.status : "unclear";
  const flags = [];
  if (status === "met" && verified.length === 0) {
    status = "unclear";
    flags.push("Downgraded from met: no evidence quote could be verified in the profile.");
  }
  if (rejected.length) flags.push(`${rejected.length} quote(s) not found in the profile and removed.`);
  return {
    id: String(m.id),
    requirement: m.requirement,
    status,
    evidence: verified,
    note: c.note || "",
    flags,
  };
});

// --- Verdict ---
const weightedScore = Math.round(criteria.reduce((sum, c) => sum + (c.score * c.weight) / 100, 0));
const notMet = mandatory.filter((m) => m.status === "not_met");
const unclear = mandatory.filter((m) => m.status === "unclear");

let verdict;
let verdictReason;
if (criteria.length === 0) {
  verdict = "no-go";
  verdictReason =
    "No evaluation criteria could be extracted from the ToR. Paste the full ToR, including its qualifications and evaluation sections.";
} else if (notMet.length > 0) {
  verdict = "no-go";
  verdictReason = `Fails ${notMet.length} mandatory requirement(s): ${notMet.map((m) => m.id).join(", ")}.`;
} else if (weightedScore >= GO_THRESHOLD && unclear.length === 0) {
  verdict = "go";
  verdictReason = `All mandatory requirements evidenced and weighted score ${weightedScore}/100 is at or above ${GO_THRESHOLD}.`;
} else if (weightedScore >= FIX_THRESHOLD) {
  verdict = "go-with-fixes";
  verdictReason =
    unclear.length > 0
      ? `Weighted score ${weightedScore}/100, but ${unclear.length} mandatory requirement(s) are not evidenced in the profile (${unclear
          .map((m) => m.id)
          .join(", ")}). Make them explicit before submitting.`
      : `Weighted score ${weightedScore}/100 is competitive but below ${GO_THRESHOLD}; strengthen the weakest criteria before submitting.`;
} else {
  verdict = "no-go";
  verdictReason = `Weighted score ${weightedScore}/100 is below ${FIX_THRESHOLD}; the profile is unlikely to be shortlisted for this ToR.`;
}

output = {
  assignment: {
    title: (frame && frame.assignment_title) || "",
    contracting_entity: (frame && frame.contracting_entity) || "",
    funding_source: (frame && frame.funding_source) || "",
    selection_method: (frame && frame.selection_method) || "",
    submission_deadline: (frame && frame.submission_deadline) || "",
  },
  verdict,
  verdict_reason: verdictReason,
  weighted_score: weightedScore,
  weights_stated_in_tor: frameCriteria.length > 0 && frameCriteria.every((c) => Boolean(c.weight_stated)),
  criteria,
  mandatory,
  submission_checklist: Array.isArray(frame && frame.submission_checklist) ? frame.submission_checklist : [],
  suggested_improvements: Array.isArray(scoring && scoring.suggested_improvements) ? scoring.suggested_improvements : [],
  integrity: {
    quotes_checked: quotesChecked,
    quotes_verified: quotesVerified,
    quotes_removed: quotesChecked - quotesVerified,
  },
};

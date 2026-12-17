// Code: Compute Verdict
// Flow: tor-fit-scorer
//
// "The LLM proposes, code decides."
// 1. Verifies every evidence quote the scoring model returned actually appears in the
//    applicant's profile text (whitespace/case/quote-mark insensitive). Unverifiable
//    quotes are dropped. Short quotes (under 8 characters, e.g. "TOGAF") must match a
//    whole word or phrase, not part of a longer word.
// 2. Caps any criterion score above 40 that has no verified evidence, and downgrades a
//    "met" mandatory requirement with no verified evidence to "unclear". When a quote is
//    rejected, the model's narrative (rationale / note) is withheld too, so an unsupported
//    claim cannot survive in prose.
// 3. Normalises the ToR weights to 100 and computes the weighted score at full precision;
//    only the final score is rounded.
// 4. Policy check: anything that may refer to a protected characteristic (a criterion, a
//    mandatory requirement, or a qualification-gate sentence in the ToR) is never decided
//    automatically in either direction. It is kept out of the weighted score, listed under
//    `excluded` for the applicant to review, and blocks a "go" verdict. Keyword matching can
//    flag professional items too (e.g. "experience processing visas"); blocking "go" keeps
//    such a false positive from silently dropping a real gate.
// 5. A "not_met" mandatory status needs a verified quote too; otherwise it becomes
//    "unclear", so the scoring model cannot veto a bid without evidence.
// 6. Flags a possibly incomplete extraction when the ToR has more qualification-gate
//    sentences (common mandatory phrasing plus a qualification term such as a degree,
//    years of experience or a certification) than mandatory requirements were extracted,
//    and never returns "go" in that case. Sentences about protected characteristics and
//    submission formalities are ignored. This is a heuristic safety net, not a guarantee
//    that every requirement was found.
// 7. Applies a fixed verdict rule:
//      no criteria extracted                                   -> "no-go"
//      any mandatory "not_met"                                 -> "no-go"
//      score >= 70, every mandatory "met", extraction complete -> "go"
//      score >= 55                                             -> "go-with-fixes"
//      otherwise                                               -> "no-go"
// 8. Builds `eoi_input`, the only data passed to the Draft EOI node: criterion names,
//    weights and verified quotes, plus requirement names and statuses. No model
//    rationale, gaps or notes.

const torText = {{triggerNode_1.output.tor_text}};
const profileText = {{triggerNode_1.output.profile_text}};
const frame = {{InstructorLLMNode_208.output}};
const scoring = {{InstructorLLMNode_833.output}};

const UNVERIFIED_SCORE_CAP = 40;
const GO_THRESHOLD = 70;
const FIX_THRESHOLD = 55;
const MIN_QUOTE_CHARS = 3;
const SHORT_QUOTE_CHARS = 8;
const MANDATORY_CUES =
  /\b(must|shall|minimum|mandatory|required|requirement|at least|essential|disqualif\w*|ineligible|not be considered|will be rejected|only candidates|only applicants)\b/i;
const QUALIFICATION_TERMS =
  /\b(degree|master'?s|bachelor'?s|phd|doctorate|diploma|years?|experience|certif\w*|qualification\w*|licen[cs]\w*|fluen\w*|proficien\w*)\b/i;
const PROTECTED_TERMS =
  /\b(citizen|citizens|citizenship|nationality|nationalities|national of|nationals of|resident|residents|residency|residence|immigration|visa|visas|work permit|age|aged|gender|sex|religion|religious|ethnic|ethnicity|marital|disability|disabilities)\b/i;
const WITHHELD = "Withheld: the model's supporting quote(s) could not be verified in the profile.";

const TRIM_CHARS = " \t\n\r\f\v\"'.,;:-";

// Linear-time trim of whitespace and boundary punctuation (no backtracking regex).
function trimBoundary(text) {
  let start = 0;
  let end = text.length;
  while (start < end && TRIM_CHARS.indexOf(text[start]) !== -1) start += 1;
  while (end > start && TRIM_CHARS.indexOf(text[end - 1]) !== -1) end -= 1;
  return text.slice(start, end);
}

function normalise(text) {
  const folded = String(text || "")
    .toLowerCase()
    .replace(/[\u2018\u2019\u201a\u201b]/g, "'")
    .replace(/[\u201c\u201d\u201e\u201f]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ");
  return trimBoundary(folded);
}

function isWordChar(ch) {
  return Boolean(ch) && /[a-z0-9]/.test(ch);
}

// For short quotes, require the match to start and end on word boundaries.
function containsWhole(haystackText, needle) {
  let from = 0;
  for (;;) {
    const at = haystackText.indexOf(needle, from);
    if (at === -1) return false;
    const before = haystackText[at - 1];
    const after = haystackText[at + needle.length];
    if (!isWordChar(before) && !isWordChar(after)) return true;
    from = at + 1;
  }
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
    const ok =
      needle.length >= MIN_QUOTE_CHARS &&
      (needle.length >= SHORT_QUOTE_CHARS ? haystack.includes(needle) : containsWhole(haystack, needle));
    if (ok) {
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

// --- Policy check: protected characteristics never enter scoring or the verdict ---
function mentionsProtected(...texts) {
  return texts.some((t) => PROTECTED_TERMS.test(String(t || "")));
}

const excluded = [];
const rawCriteria = Array.isArray(frame && frame.evaluation_criteria) ? frame.evaluation_criteria : [];
const rawMandatory = Array.isArray(frame && frame.mandatory_requirements) ? frame.mandatory_requirements : [];
const frameCriteria = rawCriteria.filter((c) => {
  if (mentionsProtected(c.criterion, c.what_evaluators_look_for)) {
    excluded.push({ id: String(c.id), kind: "criterion", text: String(c.criterion || "") });
    return false;
  }
  return true;
});
const frameMandatory = rawMandatory.filter((m) => {
  if (mentionsProtected(m.requirement)) {
    excluded.push({ id: String(m.id), kind: "mandatory", text: String(m.requirement || "") });
    return false;
  }
  return true;
});
const scoreById = {};
for (const s of Array.isArray(scoring && scoring.criteria_scores) ? scoring.criteria_scores : []) {
  scoreById[String(s.criterion_id)] = s;
}
const checkById = {};
for (const c of Array.isArray(scoring && scoring.mandatory_checks) ? scoring.mandatory_checks : []) {
  checkById[String(c.requirement_id)] = c;
}

// --- Weights (full precision; rounded only for display) ---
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
    rationale: rejected.length || capped ? WITHHELD : s.rationale || "",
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
  let downgraded = false;
  if ((status === "met" || status === "not_met") && verified.length === 0) {
    flags.push(
      `Downgraded from ${status === "met" ? "met" : "not met"}: no evidence quote could be verified in the profile.`
    );
    status = "unclear";
    downgraded = true;
  }
  if (!c.requirement_id) flags.push("Not checked by the model; treated as not evidenced.");
  if (rejected.length) flags.push(`${rejected.length} quote(s) not found in the profile and removed.`);
  return {
    id: String(m.id),
    requirement: m.requirement,
    status,
    evidence: verified,
    note: rejected.length || downgraded ? WITHHELD : c.note || "",
    flags,
  };
});

// --- Extraction completeness ---
// A sentence counts as a qualification gate when it uses mandatory phrasing and names a
// qualification, and is not about a protected characteristic.
// Gate sentences that mention a protected term are not counted against the extraction (the
// prompts move such eligibility rules to the checklist) but are listed for manual review.
let gateSentences = 0;
for (const sentence of String(torText || "").split(/[.;\n]+/)) {
  if (!MANDATORY_CUES.test(sentence) || !QUALIFICATION_TERMS.test(sentence)) continue;
  if (PROTECTED_TERMS.test(sentence)) {
    const text = sentence.trim().slice(0, 200);
    if (!excluded.some((e) => e.text === text)) excluded.push({ id: "ToR", kind: "tor_sentence", text });
  } else {
    gateSentences += 1;
  }
}
let mandatoryExtraction = "complete";
if (gateSentences > frameMandatory.length) {
  mandatoryExtraction = "possibly_incomplete";
} else if (frameMandatory.length === 0) {
  mandatoryExtraction = "none_found";
}

// --- Verdict ---
const rawScore = criteria.reduce((sum, c, i) => sum + (c.score * weights[i]) / 100, 0);
const weightedScore = Math.round(clamp(rawScore, 0, 100));
const notMet = mandatory.filter((m) => m.status === "not_met");
const unclear = mandatory.filter((m) => m.status === "unclear");
const extractionOk = mandatoryExtraction !== "possibly_incomplete";
const reviewOk = excluded.length === 0;

let verdict;
let verdictReason;
if (criteria.length === 0) {
  verdict = "no-go";
  verdictReason =
    "No evaluation criteria could be extracted from the ToR. Paste the full ToR, including its qualifications and evaluation sections.";
} else if (notMet.length > 0) {
  verdict = "no-go";
  verdictReason = `Fails ${notMet.length} mandatory requirement(s): ${notMet
    .map((m) => `${m.id} (judged from: "${m.evidence[0]}")`)
    .join("; ")}. This is the model's reading of a verified quote; confirm it against the ToR before deciding.`;
} else if (weightedScore >= GO_THRESHOLD && unclear.length === 0 && extractionOk && reviewOk) {
  verdict = "go";
  verdictReason =
    mandatory.length > 0
      ? `All ${mandatory.length} extracted mandatory requirement(s) are evidenced and the weighted score ${weightedScore}/100 is at or above ${GO_THRESHOLD}.`
      : `No mandatory requirements were found in the ToR and the weighted score ${weightedScore}/100 is at or above ${GO_THRESHOLD}. Confirm eligibility rules manually.`;
} else if (weightedScore >= FIX_THRESHOLD) {
  verdict = "go-with-fixes";
  if (!reviewOk) {
    verdictReason = `Weighted score ${weightedScore}/100, but ${excluded.length} item(s) may concern a protected characteristic (e.g. nationality or residency) and were not assessed automatically. Review them yourself before bidding.`;
  } else if (!extractionOk) {
    verdictReason = `Weighted score ${weightedScore}/100, but the ToR appears to state more minimum qualifications (${gateSentences}) than were extracted (${frameMandatory.length}). Check the ToR's minimum requirements manually before bidding.`;
  } else if (unclear.length > 0) {
    verdictReason = `Weighted score ${weightedScore}/100, but ${unclear.length} mandatory requirement(s) are not evidenced in the profile (${unclear
      .map((m) => m.id)
      .join(", ")}). Make them explicit before submitting.`;
  } else {
    verdictReason = `Weighted score ${weightedScore}/100 is competitive but below ${GO_THRESHOLD}; strengthen the weakest criteria before submitting.`;
  }
} else {
  verdict = "no-go";
  verdictReason = `Weighted score ${weightedScore}/100 is below ${FIX_THRESHOLD}; the profile is unlikely to be shortlisted for this ToR.`;
}

// --- Sanitised input for the Draft EOI node: verified facts only ---
const eoiInput = {
  criteria: criteria
    .slice()
    .sort((a, b) => b.weight - a.weight)
    .map((c) => ({ criterion: c.criterion, weight: c.weight, verified_evidence: c.evidence })),
  mandatory: mandatory.map((m) => ({ requirement: m.requirement, status: m.status, verified_evidence: m.evidence })),
};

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
  mandatory_extraction: mandatoryExtraction,
  excluded,
  criteria,
  mandatory,
  submission_checklist: Array.isArray(frame && frame.submission_checklist) ? frame.submission_checklist : [],
  suggested_improvements: Array.isArray(scoring && scoring.suggested_improvements) ? scoring.suggested_improvements : [],
  integrity: {
    quotes_checked: quotesChecked,
    quotes_verified: quotesVerified,
    quotes_removed: quotesChecked - quotesVerified,
  },
  eoi_input: eoiInput,
};

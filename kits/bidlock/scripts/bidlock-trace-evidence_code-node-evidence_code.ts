// Code: Evidence Lock
// Flow: bidlock-trace-evidence
//
// Deterministic guard (no AI). The LLM may only call a requirement "met",
// "partial" or "conflict" if it cites text that really exists in the proposal.
// Every cited quote is located in the proposal; quotes that cannot be found
// are rejected and the verdict is downgraded. Verified quotes come back with character
// offsets so the UI can highlight the exact evidence.

// -- Evidence Lock core (deterministic, no AI) --------------------------
// Verifies that a quote really occurs in a source document, verbatim modulo
// typography (case, whitespace, curly quotes, dashes, line-break hyphenation,
// bullets/markdown marks). Returns character offsets in the ORIGINAL text.
const LOCK_MIN_WORDS = 4;
const LOCK_GAP_WINDOW = 800; // max chars between "..."-separated segments
// ">" is skipped only as Markdown blockquote markup at the start of a line;
// elsewhere it is a comparison ("response time > 4 hours") and is kept.
const SKIP_CHARS = new Set(["*", "_", "#", "\u2022", "\u25AA", "\u25E6", "\u25CF", "\u00B7", "|", "\x60", "\u200B", "\u200C", "\u200D", "\uFEFF", "\u00AD"]);
const FOLD = {
  "\u2018": "'", "\u2019": "'", "\u201A": "'", "\u201B": "'", "\u2032": "'", "\x60": "'",
  "\u201C": '"', "\u201D": '"', "\u201E": '"', "\u201F": '"', "\u2033": '"',
  "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-", "\u2014": "-", "\u2015": "-", "\u2212": "-",
  "\u00A0": " ", "\u2007": " ", "\u202F": " ", "\t": " ", "\r": " ", "\n": " ", "\f": " ", "\v": " "
};
const STOP = new Set("the and for with that this shall must will should from into have has are was were been being their they them which such each other any all may can its our your his her not but also upon within without between under over than then there these those where when what who whom whose how per via etc including include includes provide provided providing bidder bidders vendor vendors contractor proposal offeror tender rfp".split(" "));

function lockNormalize(text) {
  const src = typeof text === "string" ? text : String(text == null ? "" : text);
  let norm = "";
  const map = [];
  let lastSpace = true;
  let lineStart = true;
  for (let i = 0; i < src.length; i++) {
    let ch = src[i];
    if (ch === "\n") lineStart = true;
    if (ch === ">" && lineStart) continue;
    // Line-break hyphenation: "compli-\n  ance" -> "compliance"
    if (ch === "-" || ch === "\u00AD") {
      let j = i + 1;
      while (j < src.length && (src[j] === " " || src[j] === "\t" || src[j] === "\r")) j++;
      if (src[j] === "\n") {
        let k = j + 1;
        while (k < src.length && /\s/.test(src[k])) k++;
        if (k < src.length && /[a-z]/.test(src[k])) { i = k - 1; continue; }
      }
    }
    if (SKIP_CHARS.has(ch)) continue;
    if (!/\s/.test(ch)) lineStart = false;
    if (ch === "\u2026") { // ellipsis character -> "..."
      for (let r = 0; r < 3; r++) { norm += "."; map.push(i); }
      lastSpace = false;
      continue;
    }
    if (FOLD[ch] !== undefined) ch = FOLD[ch];
    if (ch === " " || /\s/.test(ch)) {
      if (lastSpace) continue;
      norm += " "; map.push(i); lastSpace = true;
      continue;
    }
    // Some characters lowercase to more than one UTF-16 unit (e.g. "\u0130").
    // Record the source offset once per emitted unit so map stays aligned.
    const lower = ch.toLowerCase();
    for (let u = 0; u < lower.length; u++) { norm += lower[u]; map.push(i); }
    lastSpace = false;
  }
  if (norm.endsWith(" ")) { norm = norm.slice(0, -1); map.pop(); }
  return { norm, map, src };
}

function lockCleanQuote(quote) {
  let q = lockNormalize(quote).norm;
  q = q.replace(/^["'\s.]+/, "").replace(/["'\s]+$/, "");
  q = q.replace(/[.,;:!?]+$/, "").trim();
  return q;
}

function lockWords(s) { return s.split(" ").filter((w) => /[a-z0-9]/.test(w)); }

function lockFindAll(hay, needle, from) {
  const out = [];
  if (!needle) return out;
  let idx = hay.indexOf(needle, from || 0);
  while (idx !== -1) { out.push(idx); idx = hay.indexOf(needle, idx + 1); }
  return out;
}

// Returns { verified, reason, start, end, matchedText }
function lockVerify(doc, quote) {
  const q = lockCleanQuote(quote);
  if (!q) return { verified: false, reason: "empty_quote" };
  const segments = q.split(/\s*\.{3,}\s*/).map((s) => s.trim()).filter(Boolean);
  const totalWords = segments.reduce((n, s) => n + lockWords(s).length, 0);
  if (totalWords < LOCK_MIN_WORDS) return { verified: false, reason: "too_short" };
  const first = segments[0];
  const candidates = lockFindAll(doc.norm, first, 0);
  for (const c of candidates) {
    let cursor = c + first.length;
    let ok = true;
    for (let s = 1; s < segments.length; s++) {
      // Search only the permitted gap (plus room for the segment itself).
      const rel = doc.norm.slice(cursor, cursor + LOCK_GAP_WINDOW + segments[s].length).indexOf(segments[s]);
      if (rel === -1) { ok = false; break; }
      const nxt = cursor + rel;
      cursor = nxt + segments[s].length;
    }
    if (!ok) continue;
    const start = doc.map[c];
    const end = doc.map[cursor - 1] + 1;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > doc.src.length || end <= start) {
      return { verified: false, reason: "invalid_span" };
    }
    return { verified: true, reason: segments.length > 1 ? "verified_with_ellipsis" : "verified", start, end, matchedText: doc.src.slice(start, end), occurrences: candidates.length };
  }
  return { verified: false, reason: candidates.length ? "segments_not_contiguous" : "not_found_in_source" };
}

function lockKeywords(text) {
  const words = lockNormalize(text).norm.replace(/[^a-z0-9 ]/g, " ").split(/\s+/);
  const out = [];
  for (const w of words) {
    if (w.length < 4 || STOP.has(w) || /^\d+$/.test(w)) continue;
    const stem = w.replace(/(ing|ions|ion|ed|es|s)$/, "");
    if (stem.length >= 4 && !out.includes(stem)) out.push(stem);
  }
  return out;
}

// Share of requirement keywords that appear near the evidence span (0..1)
function lockRelevance(doc, start, end, requirementText) {
  const keys = lockKeywords(requirementText);
  if (!keys.length) return 1;
  const window = lockNormalize(doc.src.slice(Math.max(0, start - 300), Math.min(doc.src.length, end + 300))).norm;
  let hit = 0;
  for (const k of keys) if (window.includes(k)) hit++;
  return Math.round((hit / keys.length) * 100) / 100;
}

function lockParse(value) {
  if (value == null) return null;
  if (typeof value === "string") {
    const t = value.trim().replace(/^\x60\x60\x60(?:json)?/i, "").replace(/\x60\x60\x60$/, "").trim();
    try { return JSON.parse(t); } catch (e) { return null; }
  }
  return value;
}

// A model provider can fail inside a flow (e.g. "503 high demand") and the
// node then outputs { error } instead of data. Surface it so the caller can
// retry a real failure rather than treat it as a valid empty result.
function lockUpstreamError(llm) {
  if (llm && typeof llm === "object" && typeof llm.error === "string" && llm.error) return llm.error.slice(0, 300);
  return null;
}

function lockText(value) {
  if (value == null) return "";
  if (typeof value === "string") return value === "[object Object]" ? "" : value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

const STATUSES = ["met", "partial", "conflict", "missing", "verify"];
const NEEDS_EVIDENCE = ["met", "partial", "conflict"];
const MAX_QUOTES = 4;
const WEAK_RELEVANCE = 0.15;

const trigger = lockParse({{triggerNode_1.output}}) || {};
const llm = lockParse({{InstructorLLMNode_trace.output}}) || {};
let requirements = lockParse(trigger.requirements);
if (!Array.isArray(requirements)) requirements = [];
const proposal = lockNormalize(lockText(trigger.proposal_text));
const assessments = Array.isArray(llm.assessments) ? llm.assessments : [];
const byId = new Map();
for (const a of assessments) if (a && a.id) byId.set(String(a.id).trim(), a);

const lock = { quotes_claimed: 0, quotes_verified: 0, quotes_rejected: 0, verdicts_downgraded: 0, not_assessed: 0, upstream_error: lockUpstreamError(llm) };
const matrix = [];

for (const req of requirements) {
  if (!req || !req.id) continue;
  const a = byId.get(String(req.id));
  const flags = [];
  let claimed = a && STATUSES.includes(a.status) ? a.status : "missing";
  if (!a) { flags.push("not_assessed"); lock.not_assessed++; }

  const evidence = [];
  const rejectedEvidence = [];
  const cited = a && Array.isArray(a.evidence) ? a.evidence.slice(0, MAX_QUOTES) : [];
  if (NEEDS_EVIDENCE.includes(claimed)) {
    for (const e of cited) {
      const quote = lockText(e && typeof e === "object" ? e.quote : e);
      if (!quote) continue;
      lock.quotes_claimed++;
      const v = lockVerify(proposal, quote);
      if (v.verified) {
        lock.quotes_verified++;
        if (evidence.some((x) => x.start === v.start)) continue; // same passage cited twice
        evidence.push({ quote: v.matchedText, start: v.start, end: v.end, relevance: lockRelevance(proposal, v.start, v.end, req.requirement) });
      } else {
        lock.quotes_rejected++;
        rejectedEvidence.push({ quote, reason: v.reason });
      }
    }
  }

  let status = claimed;
  if (NEEDS_EVIDENCE.includes(claimed) && evidence.length === 0) {
    status = "missing";
    flags.push(rejectedEvidence.length ? "evidence_rejected" : "no_evidence_cited");
  } else if (claimed === "met" && evidence.every((e) => e.relevance < WEAK_RELEVANCE)) {
    status = "partial";
    flags.push("weak_evidence");
  }
  if (rejectedEvidence.length && status !== "missing") flags.push("some_quotes_rejected");
  if (status !== claimed) lock.verdicts_downgraded++;

  evidence.sort((x, y) => x.start - y.start);
  matrix.push({
    id: req.id,
    status,
    claimed_status: claimed,
    evidence,
    rejected_evidence: rejectedEvidence,
    reasoning: lockText(a && a.reasoning),
    gap: status === "met" ? "" : lockText(a && a.gap),
    flags
  });
}

output = { matrix, lock };

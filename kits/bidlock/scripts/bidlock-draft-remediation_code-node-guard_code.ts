// Code: Guard Commitments
// Flow: bidlock-draft-remediation
//
// Deterministic guard (no AI). Drafted fix text must not invent commitments.
// Any concrete specific in a draft (numbers, percentages, money, durations,
// certifications, standards) that appears neither in the proposal nor in the
// requirement being fixed is wrapped as [CONFIRM: ...] so a human must
// confirm it before it goes into a bid. Fixes for missing or conflicting
// requirements must carry at least one confirmation (owner sign-off).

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

// A whole number: "1,000" or "12.5", never the "000" tail of "1,000".
const NUM = "(?<![\\d.,])(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?";
const NUM2 = "(?<![\\d.,])(?:\\d{1,3}(?:,\\d{3})+|\\d{2,})(?:\\.\\d+)?";
const SPECIFIC_PATTERNS = [
  /(?:[$\u20AC\u00A3\u20B9]|USD|INR|EUR|GBP)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|bn|million|billion|lakh|crore))?/gi,
  new RegExp(NUM + "\\s?%", "g"),
  new RegExp(NUM + "(?:\\s|-)?(?:hours?|hrs?|days?|business days|weeks?|months?|years?|minutes?|mins?|seconds?|ms|gb|tb|users?|seats?|engineers?|fte)\\b", "gi"),
  /\b(?:ISO\/IEC|ISO)\s?\d{4,5}(?:[-:]\d+)?\b/gi,
  /\b(?:SOC\s?[123](?:\s?Type\s?(?:I{1,2}|[12]))?|PCI[- ]DSS|HIPAA|HITRUST|FedRAMP(?:\s(?:Low|Moderate|High))?|GDPR|CMMI(?:\s?(?:Level|ML)\s?\d)?|STQC|CERT-In|MeitY|NIST\s?(?:SP\s?)?800-\d+)\b/gi,
  new RegExp(NUM + "(?:\\s|-)?(?:x|times|sites?|locations?|offices?|data cent(?:er|re)s?|regions?|zones?|replicas?|copies|backups?|nodes?|servers?|instances?|languages?|shifts?|staff|people|persons?|analysts?|consultants?|developers?|members?|tiers?|levels?|visits?|reviews?|audits?|tests?|drills?|releases?|reports?)\\b", "gi"),
  /\b(?:19|20)\d{2}\b/g,
  new RegExp(NUM2 + "\\b", "g")
];

const trigger = lockParse({{triggerNode_1.output}}) || {};
const llm = lockParse({{InstructorLLMNode_fix.output}}) || {};
let gaps = lockParse(trigger.gaps);
if (!Array.isArray(gaps)) gaps = [];
const proposalNorm = lockNormalize(lockText(trigger.proposal_text)).norm;
const fixes = Array.isArray(llm.fixes) ? llm.fixes : [];
const gapById = new Map(gaps.map((g) => [String(g.id), g]));

const PLACEHOLDER = /\[CONFIRM:[^\]\[]*\]/g;

function placeholderRanges(text) {
  const ranges = [];
  let m;
  PLACEHOLDER.lastIndex = 0;
  while ((m = PLACEHOLDER.exec(text))) ranges.push([m.index, m.index + m[0].length]);
  return ranges;
}

function insideRanges(ranges, index) {
  return ranges.some((r) => index >= r[0] && index < r[1]);
}

// Whole-token match on normalized text: "24 hours" must not be accepted just
// because "124 hours" appears somewhere.
function containsToken(haystack, token) {
  if (!token) return false;
  const esc = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(^|[^a-z0-9])" + esc + "($|[^a-z0-9])").test(haystack);
}

let totalFlagged = 0;
const guarded = [];
for (const f of fixes) {
  if (!f || !f.id || !gapById.has(String(f.id))) continue;
  const gap = gapById.get(String(f.id));
  const allowed = proposalNorm + " " + lockNormalize(lockText(gap.requirement) + " " + lockText(gap.source_quote)).norm;
  let text = lockText(f.fix_text);
  // An empty draft is no fix: leave the gap in missing_ids so the caller retries it.
  if (!text.trim()) continue;
  const confirmations = [];
  for (const re of SPECIFIC_PATTERNS) {
    // Collect every unwrapped, unsupported occurrence, then wrap from the end
    // so earlier offsets stay valid. Diagnostics list each token once.
    const ranges = placeholderRanges(text);
    const hits = [];
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const token = m[0].trim();
      if (!token) continue;
      const at = m.index + m[0].indexOf(token);
      if (insideRanges(ranges, at)) continue;
      if (containsToken(allowed, lockNormalize(token).norm)) continue;
      if (hits.some((h) => at < h.at + h.token.length && h.at < at + token.length)) continue;
      hits.push({ at, token });
    }
    hits.sort((a, b) => b.at - a.at);
    for (const h of hits) {
      text = text.slice(0, h.at) + "[CONFIRM: " + h.token + "]" + text.slice(h.at + h.token.length);
      if (!confirmations.includes(h.token)) confirmations.push(h.token);
    }
  }
  // A fix for a "missing" or "conflict" requirement adds or changes a
  // commitment by definition (a new capability, a tighter SLA, a moved data
  // centre). If the model marked nothing for confirmation, require sign-off.
  let signoff = false;
  if ((gap.status === "missing" || gap.status === "conflict") && placeholderRanges(text).length === 0) {
    // Brackets in the owner would break the placeholder, e.g. "Support [EMEA]".
    const owner = lockText(f.owner).replace(/[\[\]]/g, "").replace(/\s+/g, " ").trim() || "bid owner";
    text = text.replace(/\s+$/, "") + " [CONFIRM: " + owner + " sign-off on this commitment]";
    signoff = true;
  }
  const placeholders = placeholderRanges(text).length;
  totalFlagged += confirmations.length + (signoff ? 1 : 0);
  guarded.push({
    id: String(f.id),
    fix_text: text,
    placement: lockText(f.placement),
    owner: lockText(f.owner),
    effort: ["quick", "moderate", "significant"].includes(f.effort) ? f.effort : "moderate",
    guard_flagged: confirmations,
    signoff_required: signoff,
    placeholders
  });
}

const s = llm.summary && typeof llm.summary === "object" ? llm.summary : {};
output = {
  fixes: guarded,
  summary: {
    headline: lockText(s.headline),
    top_risks: Array.isArray(s.top_risks) ? s.top_risks.map(lockText).filter(Boolean).slice(0, 5) : [],
    win_themes: Array.isArray(s.win_themes) ? s.win_themes.map(lockText).filter(Boolean).slice(0, 4) : []
  },
  guard: {
    fixes_checked: guarded.length,
    specifics_flagged: totalFlagged,
    // Gaps the model returned no fix for, so the caller can retry them.
    missing_ids: gaps.map((g) => String(g.id)).filter((id) => !guarded.some((x) => x.id === id)),
    upstream_error: lockUpstreamError(llm)
  }
};

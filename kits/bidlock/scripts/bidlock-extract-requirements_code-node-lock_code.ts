// Code: Lock Requirements
// Flow: bidlock-extract-requirements
//
// Deterministic guard (no AI). Every requirement the LLM extracted must carry a
// source_quote that really exists in the RFP. Untraceable requirements are
// rejected, obligations are cross-checked against the modal verbs in the
// source text, duplicates are merged, and survivors are ordered by position.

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

const OBLIGATIONS = ["mandatory", "desirable", "informational"];
const CATEGORIES = ["technical", "security", "legal", "commercial", "delivery", "staffing", "support", "submission"];
// Only binding modal verbs count. Words like "mandatory" also appear in meta
// statements ("failure to meet any mandatory requirement...") that are not
// obligations themselves, so they must not trigger an upgrade.
const MANDATORY_SIGNAL = /\b(shall|must)\b/i;
// "is required to" binds; "is not required to" or "no longer required" does not.
function hasBindingVerb(text) {
  if (MANDATORY_SIGNAL.test(text)) return true;
  const re = /\b(?:(?:is|are)\s+required|required\s+to)\b/gi;
  let m;
  while ((m = re.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 16), m.index);
    if (/\b(?:not|never|no longer)\s+$/i.test(before) || /\bnot\s+required/i.test(m[0])) continue;
    return true;
  }
  return false;
}
const DESIRABLE_SIGNAL = /\b(should|preferred|preferably|desirable|desired|optional|nice to have|advantageous|bonus)\b/i;
// "may" is optional language, but "May" is also a month ("by 15 May 2027",
// "due May 2027", "in MAY"). Any case counts unless the word reads as a date:
// a number right before or after it, or a date preposition before it.
const DATE_PREP = /\b(?:by|in|on|until|till|before|after|from|since|of|during|through|thru|due|early|mid|late|end|beginning|start)\s+$/i;
function hasOptionalMay(text) {
  const re = /\bmay\b/gi;
  let m;
  while ((m = re.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 20), m.index);
    const after = text.slice(m.index + 3, m.index + 8);
    if (/\d[\s,.\-\/]*$/.test(before) || /^[\s,.\-\/]*\d/.test(after) || DATE_PREP.test(before)) continue;
    return true;
  }
  return false;
}

const trigger = lockParse({{triggerNode_1.output}}) || {};
const llm = lockParse({{InstructorLLMNode_shred.output}}) || {};
const rfpText = lockText(trigger.rfp_text);
const doc = lockNormalize(rfpText);
const raw = Array.isArray(llm.requirements) ? llm.requirements : [];
const upstreamError = lockUpstreamError(llm);

const kept = [];
const rejected = [];
const seen = new Map();
let corrected = 0;

for (const item of raw) {
  if (!item || typeof item !== "object") continue;
  const requirement = lockText(item.requirement).trim();
  if (!requirement) continue;
  const quote = lockText(item.source_quote) || requirement;
  const v = lockVerify(doc, quote);
  if (!v.verified) {
    rejected.push({ requirement, source_quote: quote, reason: v.reason });
    continue;
  }
  let obligation = OBLIGATIONS.includes(item.obligation) ? item.obligation : "informational";
  const claimed = obligation;
  const src = v.matchedText;
  // Correct the model's label only when the source text is unambiguous: it
  // contains binding verbs (shall, must, is required) or optional ones
  // (should, may, preferred), not both. A shared sentence such as "shall X
  // and should Y" holds two obligations, so the model's per-item label stands.
  const binding = hasBindingVerb(src);
  const optional = DESIRABLE_SIGNAL.test(src) || hasOptionalMay(src);
  if (binding && !optional && obligation !== "mandatory") obligation = "mandatory";
  else if (optional && !binding && obligation === "mandatory") obligation = "desirable";
  if (obligation !== claimed) corrected++;

  // Deduplicate on the complete normalized requirement, so requirements that
  // share a prefix (or a source sentence) stay distinct.
  // Punctuation between digits is kept, so "1.5 hours" and "15 hours" differ.
  const key = lockNormalize(requirement).norm.replace(/[^a-z0-9 ]/g, (ch, at, str) => {
    const after = str[at + 1] || "";
    if (/\d/.test(str[at - 1] || "") && /\d/.test(after)) return ch; // "1.5" vs "15"
    if (/[$\u20AC\u00A3\u20B9]/.test(ch) && /\d/.test(after)) return ch; // "$500" vs "\u20AC500"
    return "";
  }).trim();
  if (seen.has(key)) continue;
  seen.set(key, true);

  kept.push({
    clause_ref: lockText(item.clause_ref).trim() || null,
    requirement,
    obligation,
    obligation_corrected: obligation !== claimed,
    category: CATEGORIES.includes(item.category) ? item.category : "technical",
    source: { quote: src, start: v.start, end: v.end }
  });
}

kept.sort((a, b) => a.source.start - b.source.start);
kept.forEach((r, i) => { r.id = "R" + String(i + 1).padStart(3, "0"); });

output = {
  requirements: kept,
  rejected,
  stats: {
    extracted: raw.length,
    traced: kept.length,
    rejected: rejected.length,
    obligations_corrected: corrected,
    mandatory: kept.filter((r) => r.obligation === "mandatory").length,
    desirable: kept.filter((r) => r.obligation === "desirable").length,
    informational: kept.filter((r) => r.obligation === "informational").length,
    upstream_error: upstreamError
  }
};

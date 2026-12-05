/**
 * Verifies the AI reviewer's output before the user sees it.
 * The model is asked nicely in the prompt; this file makes sure anyway.
 */

import type { ReviewEntry } from "./checks.ts";
import { extract, structuralDiff } from "./tokens.ts";

export const AI_CATEGORIES = ["meaning", "omission", "addition", "terminology", "tone", "grammar", "fluency"] as const;
export type AiCategory = (typeof AI_CATEGORIES)[number];

export type AiIssue = {
  key: string;
  category: AiCategory;
  severity: "major" | "minor";
  explanation: string;
  /** Present only when it keeps every placeholder and tag of the source. */
  suggestion?: string;
  /** Why a suggestion from the model was not shown. */
  suggestionRejected?: string;
};

export type Discarded = { key: string; reason: string };

export type VerifiedReview = { issues: AiIssue[]; discarded: Discarded[] };

// Code already owns these; the model is not trusted to judge them.
const CODE_OWNED = /placeholder|variable|markup|tag|syntax|format|plural|length|whitespace|missing.?key/i;
const MAX_PER_KEY = 3;
const MAX_TEXT = 600;

export function verifyAiIssues(raw: unknown, batch: ReviewEntry[]): VerifiedReview {
  const byKey = new Map(batch.map((e) => [e.key, e]));
  const issues: AiIssue[] = [];
  const discarded: Discarded[] = [];
  const seen = new Set<string>();
  const perKey = new Map<string, number>();

  for (const item of Array.isArray(raw) ? raw : []) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    const key = typeof r.key === "string" ? r.key.trim() : "";
    const entry = byKey.get(key);
    if (!entry) {
      discarded.push({ key: key || "(none)", reason: "Refers to a key that was not part of the review batch." });
      continue;
    }

    const rawCategory = typeof r.category === "string" ? r.category.trim().toLowerCase() : "";
    if (CODE_OWNED.test(rawCategory)) {
      discarded.push({ key, reason: `"${rawCategory}" is checked deterministically by code, not by the AI.` });
      continue;
    }
    const category = (AI_CATEGORIES as readonly string[]).includes(rawCategory) ? (rawCategory as AiCategory) : null;
    if (!category) {
      discarded.push({ key, reason: `Unknown category "${rawCategory || "(empty)"}".` });
      continue;
    }

    const explanation = clip(typeof r.explanation === "string" ? r.explanation.trim() : "");
    if (!explanation) {
      discarded.push({ key, reason: "No explanation given." });
      continue;
    }

    const dedupe = `${key}\u0000${category}`;
    if (seen.has(dedupe)) continue;
    const count = perKey.get(key) ?? 0;
    if (count >= MAX_PER_KEY) continue;
    seen.add(dedupe);
    perKey.set(key, count + 1);

    const severity = r.severity === "major" ? "major" : "minor";
    const issue: AiIssue = { key, category, severity, explanation };

    const suggestion = typeof r.suggestion === "string" ? r.suggestion : "";
    if (suggestion.trim() && suggestion.trim() !== entry.target.trim()) {
      const problems = structuralDiff(extract(entry.source), extract(suggestion));
      if (problems.length) issue.suggestionRejected = `The AI's rewrite was dropped because it would break the string: ${problems.join("; ")}.`;
      else issue.suggestion = suggestion.length > MAX_TEXT * 2 ? suggestion.slice(0, MAX_TEXT * 2) : suggestion;
    }
    issues.push(issue);
  }

  issues.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "major" ? -1 : 1));
  return { issues, discarded };
}

function clip(s: string) {
  return s.length > MAX_TEXT ? `${s.slice(0, MAX_TEXT - 1)}…` : s;
}

/** Picks the entries sent to the AI: bounded by count and size so one run stays fast and cheap. */
export function selectBatch(reviewable: ReviewEntry[], maxEntries = 60, maxChars = 24_000) {
  const batch: ReviewEntry[] = [];
  let chars = 0;
  for (const e of reviewable) {
    const size = e.key.length + e.source.length + e.target.length;
    if (size > 1_500) continue; // long prose blocks are better reviewed by a human translator
    if (batch.length >= maxEntries || chars + size > maxChars) break;
    batch.push(e);
    chars += size;
  }
  return batch;
}

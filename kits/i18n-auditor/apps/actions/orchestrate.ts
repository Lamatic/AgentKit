"use server";

import { auditCatalogs, parseGlossary } from "@/lib/checks.ts";
import { executeFlow, unwrap } from "@/lib/lamatic-client.ts";
import { parseCatalog } from "@/lib/parse.ts";
import type { AiReview, AuditResult } from "@/lib/report.ts";
import { selectBatch, verifyAiIssues } from "@/lib/verify.ts";

export type AuditInput = {
  sourceText: string;
  targetText: string;
  sourceLocale: string;
  targetLocale: string;
  context: string;
  glossary: string;
  maxLengthRatio: number;
  aiReview: boolean;
};

// Two files of this size stay well under Next.js's 1 MB server-action body limit.
const MAX_FILE_CHARS = 300_000;
const MAX_FIELD_CHARS = 4_000;

function canonicalLocale(raw: string): string | null {
  try {
    const [locale] = Intl.getCanonicalLocales(raw.trim().replace(/_/g, "-"));
    return locale ?? null;
  } catch {
    return null;
  }
}

export async function runAudit(input: AuditInput): Promise<AuditResult> {
  const sourceLocale = canonicalLocale(input.sourceLocale ?? "");
  const targetLocale = canonicalLocale(input.targetLocale ?? "");
  if (!sourceLocale) return { ok: false, error: "Source locale is not a valid language code (e.g. en, pt-BR)." };
  if (!targetLocale) return { ok: false, error: "Target locale is not a valid language code (e.g. de, pt-BR)." };
  if ((input.sourceText ?? "").length > MAX_FILE_CHARS || (input.targetText ?? "").length > MAX_FILE_CHARS) {
    return { ok: false, error: `Each file must be under ${MAX_FILE_CHARS.toLocaleString("en")} characters. Split large catalogs by namespace.` };
  }
  const context = (input.context ?? "").slice(0, MAX_FIELD_CHARS).trim();
  const glossaryText = (input.glossary ?? "").slice(0, MAX_FIELD_CHARS);
  const ratio = Number.isFinite(input.maxLengthRatio) ? Math.min(Math.max(input.maxLengthRatio, 0), 10) : 2;

  const src = parseCatalog(input.sourceText ?? "");
  if (!src.ok) return { ok: false, error: `Source file: ${src.error}` };
  const tgt = parseCatalog(input.targetText ?? "");
  if (!tgt.ok) return { ok: false, error: `Translation file: ${tgt.error}` };

  const glossary = parseGlossary(glossaryText);
  // 1. Deterministic checks (no AI involved).
  const report = auditCatalogs(src.catalog, tgt.catalog, { sourceLocale, targetLocale, maxLengthRatio: ratio, glossary });

  const strings: Record<string, { source?: string; target?: string }> = {};
  for (const [k, v] of src.catalog) strings[k] = { source: v };
  for (const [k, v] of tgt.catalog) strings[k] = { ...strings[k], target: v };

  const base = {
    ok: true as const,
    sourceLocale,
    targetLocale,
    format: { source: src.format, target: tgt.format },
    parseWarnings: [...src.warnings.map((w) => `Source: ${w}`), ...tgt.warnings.map((w) => `Translation: ${w}`)],
    report,
    strings,
  };

  // 2. AI review of meaning, terminology and tone, then 3. verification of its output.
  return { ...base, ai: await review(report.reviewable, { sourceLocale, targetLocale, context, glossaryText, enabled: input.aiReview }) };
}

async function review(
  reviewable: Parameters<typeof selectBatch>[0],
  o: { sourceLocale: string; targetLocale: string; context: string; glossaryText: string; enabled: boolean },
): Promise<AiReview> {
  if (!o.enabled) return { status: "skipped", reason: "AI review turned off — code checks only." };
  if (reviewable.length === 0) return { status: "skipped", reason: "Nothing to review: no translated strings differ from the source." };
  const flowId = process.env.TRANSLATION_REVIEW_FLOW_ID;
  if (!flowId) return { status: "skipped", reason: "TRANSLATION_REVIEW_FLOW_ID is not set — code checks only." };

  const batch = selectBatch(reviewable);
  if (batch.length === 0) return { status: "skipped", reason: "All reviewable strings are too long for automated review." };
  try {
    const glossaryLines = o.glossaryText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    const raw = await executeFlow(flowId, {
      source_locale: o.sourceLocale,
      target_locale: o.targetLocale,
      product_context: o.context || "not provided",
      glossary: glossaryLines.length ? glossaryLines.join("\n") : "none",
      entries: JSON.stringify(batch),
    });
    const summary = unwrap<unknown>(raw.summary);
    const { issues, discarded } = verifyAiIssues(unwrap<unknown>(raw.issues), batch);
    return {
      status: "done",
      summary: typeof summary === "string" ? summary.slice(0, 1_000) : "",
      issues,
      discarded,
      reviewed: batch.length,
      reviewable: reviewable.length,
    };
  } catch (err) {
    // Code checks are still useful when the AI step fails.
    return { status: "failed", error: err instanceof Error ? err.message : "Unknown error", reviewed: 0, reviewable: reviewable.length };
  }
}

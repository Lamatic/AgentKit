"use server";

import { ConfigError, field, runFlow } from "@/lib/lamatic-client";
import { prioritizeGaps } from "@/lib/scoring";
import { chunkDocument, mapLimit, normalizeKey } from "@/lib/text";
import type {
  ActionResult,
  Assessment,
  ExtractResult,
  ExtractStats,
  Fix,
  LockStats,
  RejectedRequirement,
  RemediationResult,
  RemediationSummary,
  Requirement,
  TraceResult,
} from "@/lib/types";

const MAX_DOC_CHARS = 150_000;
const TRACE_BATCH = 8;
const FIX_BATCH = 5;
const MAX_FIXES = 15;
const CONCURRENCY = 3;

function fail(error: unknown): { ok: false; error: string } {
  if (error instanceof ConfigError) return { ok: false, error: error.message };
  const message = error instanceof Error ? error.message : String(error);
  if (/fetch failed|ENOTFOUND|ECONNREFUSED/i.test(message)) {
    return { ok: false, error: "Could not reach Lamatic. Check LAMATIC_API_URL and your network connection." };
  }
  return { ok: false, error: message };
}

function checkLength(label: string, text: string) {
  if (!text.trim()) throw new Error(`The ${label} is empty. Paste its text or upload a PDF, DOCX or TXT file.`);
  if (text.length > MAX_DOC_CHARS) {
    throw new Error(`The ${label} is ${text.length.toLocaleString()} characters; BidLock accepts up to ${MAX_DOC_CHARS.toLocaleString()}.`);
  }
}

/** Stage 1: shred the RFP into traceable requirements (chunked, in parallel). */
export async function extractRequirements(rfpText: string, rfpTitle: string): Promise<ActionResult<ExtractResult>> {
  try {
    checkLength("RFP", rfpText);
    const chunks = chunkDocument(rfpText);
    const parts = await mapLimit(chunks, CONCURRENCY, async (chunk) => {
      const result = await runFlow(
        "bidlock-extract-requirements",
        { rfp_text: chunk.text, rfp_title: rfpTitle || "Untitled RFP" },
        // Retry only a real provider failure. A chunk with no requirements in it
        // (background text) is a valid empty result.
        (r) => Boolean(field<{ upstream_error?: string | null }>(r, "stats", {}).upstream_error),
      );
      return {
        offset: chunk.offset,
        fresh: chunk.fresh,
        requirements: field<Requirement[]>(result, "requirements", []),
        rejected: field<RejectedRequirement[]>(result, "rejected", []),
        stats: field<Partial<ExtractStats>>(result, "stats", {}),
      };
    });

    const seen = new Set<string>();
    const requirements: Requirement[] = [];
    const rejected: RejectedRequirement[] = [];
    let extracted = 0;
    let corrected = 0;
    for (const part of parts) {
      extracted += part.stats.extracted ?? part.requirements.length + part.rejected.length;
      rejected.push(...part.rejected);
      for (const r of part.requirements) {
        // A requirement that ends inside the overlap was already seen whole by the previous chunk.
        if (part.offset > 0 && r.source.end + part.offset <= part.fresh) continue;
        const key = normalizeKey(r.requirement);
        if (seen.has(key)) continue;
        seen.add(key);
        if (r.obligation_corrected) corrected++;
        requirements.push({
          ...r,
          source: { ...r.source, start: r.source.start + part.offset, end: r.source.end + part.offset },
        });
      }
    }
    requirements.sort((a, b) => a.source.start - b.source.start);
    requirements.forEach((r, i) => (r.id = `R${String(i + 1).padStart(3, "0")}`));

    if (!requirements.length) {
      throw new Error("No traceable requirements were found. Check that the RFP text contains its obligations (shall, must, should…).");
    }
    const count = (o: Requirement["obligation"]) => requirements.filter((r) => r.obligation === o).length;
    return {
      ok: true,
      data: {
        requirements,
        rejected,
        chunks: chunks.length,
        stats: {
          extracted,
          traced: requirements.length,
          rejected: rejected.length,
          obligations_corrected: corrected,
          mandatory: count("mandatory"),
          desirable: count("desirable"),
          informational: count("informational"),
        },
      },
    };
  } catch (error) {
    return fail(error);
  }
}

/** Stages 2–3: trace each requirement to proposal evidence; the flow's Evidence Lock verifies every quote. */
export async function traceEvidence(requirements: Requirement[], proposalText: string): Promise<ActionResult<TraceResult>> {
  try {
    checkLength("proposal", proposalText);
    const batches: Requirement[][] = [];
    for (let i = 0; i < requirements.length; i += TRACE_BATCH) batches.push(requirements.slice(i, i + TRACE_BATCH));

    const parts = await mapLimit(batches, CONCURRENCY, async (batch) => {
      const slim = batch.map((r) => ({
        id: r.id,
        clause_ref: r.clause_ref,
        requirement: r.requirement,
        obligation: r.obligation,
        rfp_text: r.source.quote,
      }));
      // Every requirement coming back "not_assessed" means the model produced nothing.
      const trace = async (items: typeof slim) => {
        const result = await runFlow(
          "bidlock-trace-evidence",
          { requirements: JSON.stringify(items), proposal_text: proposalText },
          (r) => {
            const lock = field<Partial<LockStats> & { upstream_error?: string | null }>(r, "lock", {});
            return Boolean(lock.upstream_error) || (lock.not_assessed ?? 0) >= items.length;
          },
        );
        return { matrix: field<Assessment[]>(result, "matrix", []), lock: field<Partial<LockStats>>(result, "lock", {}) };
      };
      const part = await trace(slim);
      // A partial answer: ask once more for just the requirements the model skipped.
      const skippedIds = new Set(part.matrix.filter((m) => m.flags.includes("not_assessed")).map((m) => m.id));
      if (skippedIds.size) {
        try {
          const retry = await trace(slim.filter((s) => skippedIds.has(s.id)));
          for (const m of retry.matrix) {
            if (m.flags.includes("not_assessed")) continue;
            part.matrix = part.matrix.map((x) => (x.id === m.id ? m : x));
            part.lock.not_assessed = (part.lock.not_assessed ?? 0) - 1;
          }
          for (const key of ["quotes_claimed", "quotes_verified", "quotes_rejected", "verdicts_downgraded"] as const) {
            part.lock[key] = (part.lock[key] ?? 0) + (retry.lock[key] ?? 0);
          }
        } catch {
          // Keep the first answer; the skipped requirements stay flagged "not_assessed".
        }
      }
      return part;
    });

    const lock: LockStats = { quotes_claimed: 0, quotes_verified: 0, quotes_rejected: 0, verdicts_downgraded: 0, not_assessed: 0 };
    const matrix: Assessment[] = [];
    for (const part of parts) {
      matrix.push(...part.matrix);
      for (const key of Object.keys(lock) as (keyof LockStats)[]) lock[key] += part.lock[key] ?? 0;
    }
    return { ok: true, data: { matrix, lock, batches: batches.length } };
  } catch (error) {
    return fail(error);
  }
}

/** Stage 4: draft guarded fixes for the highest-priority gaps. */
export async function draftRemediation(
  requirements: Requirement[],
  matrix: Assessment[],
  proposalText: string,
  rfpTitle: string,
  snapshot: string,
): Promise<ActionResult<RemediationResult>> {
  try {
    const byId = new Map(requirements.map((r) => [r.id, r]));
    const ordered = prioritizeGaps(requirements, matrix);
    const selected = ordered.slice(0, MAX_FIXES);
    if (!selected.length) {
      return {
        ok: true,
        data: { fixes: [], summary: { headline: "", top_risks: [], win_themes: [] }, guard: { fixes_checked: 0, specifics_flagged: 0 }, skipped: 0 },
      };
    }

    const batches: Assessment[][] = [];
    for (let i = 0; i < selected.length; i += FIX_BATCH) batches.push(selected.slice(i, i + FIX_BATCH));

    type Guard = { fixes_checked?: number; specifics_flagged?: number; missing_ids?: string[]; upstream_error?: string | null };
    const draft = async (batch: Assessment[]) => {
      const gaps = batch.map((m) => {
        const r = byId.get(m.id)!;
        return { id: m.id, requirement: r.requirement, source_quote: r.source.quote, obligation: r.obligation, status: m.status, gap: m.gap };
      });
      const result = await runFlow(
        "bidlock-draft-remediation",
        { gaps: JSON.stringify(gaps), proposal_text: proposalText, rfp_title: rfpTitle || "Untitled RFP", snapshot },
        (r) => Boolean(field<Guard>(r, "guard", {}).upstream_error) || field<Fix[]>(r, "fixes", []).length === 0,
      );
      return {
        fixes: field<Fix[]>(result, "fixes", []),
        summary: field<RemediationSummary>(result, "summary", { headline: "", top_risks: [], win_themes: [] }),
        guard: field<Guard>(result, "guard", {}),
      };
    };

    const parts = await mapLimit(batches, CONCURRENCY, async (batch) => {
      const part = await draft(batch);
      // If the model skipped some gaps, ask once more for just those.
      const missing = new Set(part.guard.missing_ids ?? []);
      if (missing.size) {
        try {
          const retry = await draft(batch.filter((m) => missing.has(m.id)));
          part.fixes.push(...retry.fixes.filter((f) => missing.has(f.id)));
        } catch {
          // Keep the fixes we have; the remaining gaps stay listed without a draft.
        }
      }
      return part;
    });

    // The first batch holds the most severe gaps, so its summary leads.
    const summary = parts[0].summary;
    // One fix per requirement: a retry or a model repeat must not double-count.
    const fixes: Fix[] = [];
    const seenIds = new Set<string>();
    for (const f of parts.flatMap((p) => p.fixes)) {
      if (seenIds.has(f.id)) continue;
      seenIds.add(f.id);
      fixes.push(f);
    }
    return {
      ok: true,
      data: {
        fixes,
        summary,
        guard: {
          // Counted from the fixes returned, so discarded duplicates never inflate them.
          fixes_checked: fixes.length,
          specifics_flagged: fixes.reduce((n, f) => n + (f.guard_flagged?.length ?? 0) + (f.signoff_required ? 1 : 0), 0),
        },
        skipped: ordered.length - fixes.length,
      },
    };
  } catch (error) {
    return fail(error);
  }
}

/** Reads text out of an uploaded PDF, DOCX, TXT or Markdown file. */
export async function readDocument(formData: FormData): Promise<ActionResult<{ name: string; text: string }>> {
  try {
    const file = formData.get("file");
    if (!(file instanceof File)) throw new Error("No file was received.");
    if (file.size > 10 * 1024 * 1024) throw new Error("Files up to 10 MB are supported.");
    const name = file.name;
    const lower = name.toLowerCase();
    const buffer = Buffer.from(await file.arrayBuffer());
    let text: string;
    if (lower.endsWith(".pdf")) {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const out = await extractText(pdf, { mergePages: false });
      text = (Array.isArray(out.text) ? out.text : [out.text]).join("\n\n");
    } else if (lower.endsWith(".docx")) {
      const mammoth = await import("mammoth");
      text = (await mammoth.extractRawText({ buffer })).value;
    } else if (/\.(txt|md|markdown|text)$/.test(lower)) {
      text = buffer.toString("utf8");
    } else {
      throw new Error("Upload a PDF, DOCX, TXT or Markdown file.");
    }
    text = text.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
    if (!text) throw new Error(`No text could be read from ${name}. If it is a scanned PDF, run OCR first.`);
    return { ok: true, data: { name, text } };
  } catch (error) {
    return fail(error);
  }
}

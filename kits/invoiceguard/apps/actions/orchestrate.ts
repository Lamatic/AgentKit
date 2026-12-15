"use server";

import { getLamaticClient, isLamaticConfigured } from "../lib/lamatic-client";
import { getDemoResult, getSample, type SampleId } from "../lib/samples";
import type { Audit, AuditInput, AuditResult, Explanation } from "../lib/types";

const MAX_CHARS = 20000; // per document; keeps model cost predictable
const TIMEOUT_MS = 110000;

type Response = { success: true; data: AuditResult } | { success: false; error: string };

/** Values from a GraphQL output mapping can arrive as objects or as JSON strings. */
function parse<T>(v: unknown): T | null {
  if (v == null || v === "") return null;
  if (typeof v === "object") return v as T;
  let s = String(v).trim();
  if (s.startsWith("```")) s = s.replace(/^```[a-zA-Z]*\s*/, "").replace(/```\s*$/, "").trim();
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
}

export async function loadSample(id: SampleId): Promise<AuditInput> {
  return getSample(id);
}

export async function runAudit(input: AuditInput): Promise<Response> {
  const docs = {
    po_text: (input.po_text || "").trim(),
    invoice_text: (input.invoice_text || "").trim(),
    grn_text: (input.grn_text || "").trim(),
  };
  if (!docs.invoice_text) return { success: false, error: "Paste the vendor invoice first." };
  if (!docs.po_text) return { success: false, error: "Paste the purchase order too, the audit needs something to compare against." };
  for (const [k, v] of Object.entries(docs)) {
    if (v.length > MAX_CHARS) return { success: false, error: `${k.replace("_text", "").toUpperCase()} is too long. Keep each document under ${MAX_CHARS.toLocaleString()} characters.` };
  }

  if (!isLamaticConfigured()) {
    // Demo mode: pick the saved sample that matches what was pasted.
    const id: SampleId = docs.invoice_text.includes("SOI/1442") ? "clean" : "mismatch";
    return { success: true, data: { ...getDemoResult(id), demo: true } };
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const call = getLamaticClient().executeFlow(process.env.INVOICE_AUDIT_FLOW_ID as string, docs);
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("The model is taking too long right now. Please try again in a minute.")), TIMEOUT_MS);
    });
    const res = await Promise.race([call, timeout]);
    const out = (res as { result?: Record<string, unknown> })?.result;
    const audit = parse<Audit>(out?.audit);
    if (!audit) throw new Error("The flow did not return an audit result.");
    const explanation = parse<Explanation>(out?.explanation);
    return { success: true, data: { audit, explanation, demo: false } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Something went wrong.";
    return { success: false, error: msg.includes("fetch failed") ? "Couldn't reach Lamatic. Check your internet and keys." : msg };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

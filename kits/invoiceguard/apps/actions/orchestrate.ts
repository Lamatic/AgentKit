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

const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** The checker output must at least have a known verdict and the arrays the page renders. */
function validAudit(a: Audit | null): a is Audit {
  return (
    !!a &&
    ["HOLD", "REVIEW", "APPROVE"].includes(a.verdict) &&
    Array.isArray(a.findings) &&
    Array.isArray(a.lines) &&
    typeof a.money === "object" &&
    a.money !== null
  );
}

/** A model can return valid JSON with the wrong shape. Treat that like no explanation. */
function validExplanation(e: Explanation | null): Explanation | null {
  if (!e || typeof e.headline !== "string" || !isStrArr(e.explanation) || !isStrArr(e.next_steps)) return null;
  const mail = e.vendor_email;
  const okMail = mail && typeof mail.subject === "string" && typeof mail.body === "string";
  return { ...e, vendor_email: okMail ? mail : { subject: "", body: "" } };
}

const same = (a: string, b: string) => a.replace(/\r\n/g, "\n").trim() === b.replace(/\r\n/g, "\n").trim();

/** Demo mode only has saved results for the two samples, so all three documents must match one exactly. */
function matchSample(docs: AuditInput): SampleId | null {
  for (const id of ["mismatch", "clean"] as SampleId[]) {
    const s = getSample(id);
    if (same(docs.po_text, s.po_text) && same(docs.invoice_text, s.invoice_text) && same(docs.grn_text, s.grn_text)) return id;
  }
  return null;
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
    // Demo mode: saved results exist only for the unedited samples.
    const id = matchSample(docs);
    if (!id) {
      return {
        success: false,
        error: "Demo mode can only check the two sample sets as they are. Add your Lamatic keys in .env.local to check your own documents.",
      };
    }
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
    if (!validAudit(audit)) throw new Error("The flow did not return a valid audit result.");
    const explanation = validExplanation(parse<Explanation>(out?.explanation));
    return { success: true, data: { audit, explanation, demo: false } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Something went wrong.";
    return { success: false, error: msg.includes("fetch failed") ? "Couldn't reach Lamatic. Check your internet and keys." : msg };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

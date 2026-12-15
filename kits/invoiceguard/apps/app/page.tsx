"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, Copy, FileText, Loader2, ShieldAlert, Upload } from "lucide-react";
import { loadSample, runAudit } from "../actions/orchestrate";
import type { AuditInput, AuditResult, Finding, Verdict } from "../lib/types";

const DOCS: { key: keyof AuditInput; title: string; hint: string }[] = [
  { key: "po_text", title: "Purchase order", hint: "What you agreed to buy" },
  { key: "invoice_text", title: "Vendor invoice", hint: "What the vendor is charging" },
  { key: "grn_text", title: "Goods receipt", hint: "What actually arrived" },
];

const VERDICT: Record<Verdict, { label: string; color: string; bg: string; Icon: typeof ShieldAlert }> = {
  HOLD: { label: "Hold payment", color: "var(--hold)", bg: "var(--hold-bg)", Icon: ShieldAlert },
  REVIEW: { label: "Needs a look", color: "var(--review)", bg: "var(--review-bg)", Icon: AlertTriangle },
  APPROVE: { label: "OK to pay", color: "var(--ok)", bg: "var(--ok-bg)", Icon: CheckCircle2 },
};

function inr(n?: number | null) {
  if (n == null) return "-";
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function sevStyle(f: Finding) {
  if (f.severity === "hold") return { color: "var(--hold)", bg: "var(--hold-bg)" };
  if (f.severity === "review") return { color: "var(--review)", bg: "var(--review-bg)" };
  return { color: "var(--muted)", bg: "transparent" };
}

export default function Home() {
  const [docs, setDocs] = useState<AuditInput>({ po_text: "", invoice_text: "", grn_text: "" });
  const [result, setResult] = useState<AuditResult | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  // Any change to a document makes the old verdict stale, so clear it.
  const set = (k: keyof AuditInput, v: string) => {
    setDocs((d) => ({ ...d, [k]: v }));
    setResult(null);
  };

  async function readFile(k: keyof AuditInput, file?: File) {
    if (!file) return;
    if (!/text|csv|json/.test(file.type) && !/\.(txt|csv|md)$/i.test(file.name)) {
      setError("Only text files for now. For a PDF, copy the text out of it and paste it here.");
      return;
    }
    set(k, await file.text());
  }

  function pickSample(id: "mismatch" | "clean") {
    setResult(null);
    setError("");
    start(async () => setDocs(await loadSample(id)));
  }

  function audit() {
    setError("");
    setResult(null);
    start(async () => {
      const r = await runAudit(docs);
      if (r.success) setResult(r.data);
      else setError(r.error);
    });
  }

  const a = result?.audit;
  const ex = result?.explanation;
  const v = a ? VERDICT[a.verdict] : null;
  const email = ex?.vendor_email?.body ? `Subject: ${ex.vendor_email.subject}\n\n${ex.vendor_email.body}` : "";

  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <header className="mb-8">
        <p className="text-sm font-medium" style={{ color: "var(--accent)" }}>InvoiceGuard</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Check a vendor invoice before you pay it</h1>
        <p className="mt-2 max-w-2xl" style={{ color: "var(--muted)" }}>
          Paste the purchase order, the invoice and the goods receipt. It matches them line by line, checks the GST, and tells you what to pay and what to question.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <button onClick={() => pickSample("mismatch")} className="card px-3 py-1.5 hover:opacity-80">Try a problem invoice</button>
          <button onClick={() => pickSample("clean")} className="card px-3 py-1.5 hover:opacity-80">Try a clean invoice</button>
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {DOCS.map((d) => (
          <div key={d.key} className="card flex flex-col p-4">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <h2 className="flex items-center gap-2 font-medium"><FileText size={16} />{d.title}</h2>
                <p className="text-xs" style={{ color: "var(--muted)" }}>{d.hint}</p>
              </div>
              <label className="cursor-pointer rounded text-xs underline focus-within:outline focus-within:outline-2" style={{ color: "var(--accent)" }}>
                <Upload size={12} className="mr-1 inline" />.txt
                <input
                  type="file"
                  accept=".txt,.csv,.md,text/plain"
                  className="sr-only"
                  aria-label={`Upload ${d.title.toLowerCase()} as a text file`}
                  disabled={pending}
                  onChange={(e) => {
                    readFile(d.key, e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <textarea
              value={docs[d.key]}
              onChange={(e) => set(d.key, e.target.value)}
              readOnly={pending}
              placeholder={`Paste the ${d.title.toLowerCase()} text`}
              className="h-56 w-full resize-y rounded-lg border bg-transparent p-2 text-xs leading-relaxed outline-none"
              style={{ borderColor: "var(--line)" }}
              aria-label={d.title}
            />
          </div>
        ))}
      </section>

      <div className="mt-5 flex items-center gap-3">
        <button
          onClick={audit}
          disabled={pending}
          className="rounded-lg px-5 py-2.5 font-medium text-white disabled:opacity-60"
          style={{ background: "var(--accent)" }}
        >
          {pending ? <><Loader2 size={16} className="mr-2 inline animate-spin" />Checking</> : "Check invoice"}
        </button>
        {error && <p className="text-sm" style={{ color: "var(--hold)" }}>{error}</p>}
      </div>

      {a && v && (
        <section className="mt-8 space-y-5">
          {result?.demo && (
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Demo mode: no Lamatic keys set, so this is the saved result for the sample. The checks shown are the real checker output.
            </p>
          )}

          <div className="card flex flex-wrap items-center gap-4 p-5" style={{ background: v.bg, borderColor: v.color }}>
            <v.Icon size={32} style={{ color: v.color }} />
            <div className="flex-1">
              <p className="text-sm font-semibold uppercase tracking-wide" style={{ color: v.color }}>{v.label}</p>
              <p className="text-lg font-medium">{ex?.headline || `${a.summary.holds} problems need fixing before payment.`}</p>
            </div>
            {!!a.money.amount_to_hold && (
              <div className="text-right">
                <p className="text-xs" style={{ color: "var(--muted)" }}>Amount in question (incl. GST)</p>
                <p className="text-2xl font-semibold" style={{ color: v.color }}>{inr(a.money.amount_to_hold)}</p>
              </div>
            )}
          </div>

          <div className="grid gap-5 md:grid-cols-5">
            <div className="card p-5 md:col-span-3">
              <h3 className="mb-3 font-medium">What the checker found</h3>
              {a.findings.length === 0 ? (
                <p style={{ color: "var(--ok)" }}>Everything matches. No issues found.</p>
              ) : (
                <ul className="space-y-2">
                  {a.findings.map((f, i) => {
                    const s = sevStyle(f);
                    return (
                      <li key={i} className="rounded-lg p-3 text-sm" style={{ background: s.bg }}>
                        <span className="mr-2 text-xs font-semibold uppercase" style={{ color: s.color }}>{f.severity}</span>
                        {f.line != null && f.line !== "total" && <span className="mr-1" style={{ color: "var(--muted)" }}>Line {f.line}:</span>}
                        {f.message}
                      </li>
                    );
                  })}
                </ul>
              )}

              <h3 className="mb-2 mt-6 font-medium">Line by line</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead style={{ color: "var(--muted)" }}>
                    <tr className="text-left">
                      <th className="py-1 pr-2">Item</th><th className="pr-2">Ordered</th><th className="pr-2">Received</th>
                      <th className="pr-2">Billed</th><th className="pr-2">PO rate</th><th className="pr-2">Billed rate</th><th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.lines.map((l) => {
                      const bad = l.status !== "ok";
                      return (
                        <tr key={l.line} className="border-t" style={{ borderColor: "var(--line)" }}>
                          <td className="py-1.5 pr-2">{l.description}</td>
                          <td className="pr-2">{l.po_qty ?? "-"}</td>
                          <td className="pr-2" style={{ color: l.received_qty != null && l.invoice_qty != null && l.received_qty < l.invoice_qty ? "var(--hold)" : undefined }}>{l.received_qty ?? "-"}</td>
                          <td className="pr-2">{l.invoice_qty ?? "-"}</td>
                          <td className="pr-2">{inr(l.po_rate)}</td>
                          <td className="pr-2" style={{ color: l.po_rate != null && l.invoice_rate != null && l.invoice_rate > l.po_rate ? "var(--hold)" : undefined }}>{inr(l.invoice_rate)}</td>
                          <td style={{ color: bad ? "var(--hold)" : "var(--ok)" }}>{l.status}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <Stat label="Invoice total" value={inr(a.money.invoice_total)} />
                <Stat label="Overbilled (before GST)" value={inr(a.money.overbilled_taxable)} />
                <Stat label="Not on PO" value={inr(a.money.not_on_po_taxable)} />
                <Stat label="Supply type" value={a.gst.supply || "-"} />
              </div>
            </div>

            <div className="space-y-5 md:col-span-2">
              {ex && (
                <div className="card p-5">
                  <h3 className="mb-2 font-medium">In plain words</h3>
                  <ul className="list-disc space-y-1 pl-5 text-sm">{ex.explanation.map((t, i) => <li key={i}>{t}</li>)}</ul>
                  {ex.next_steps.length > 0 && (
                    <>
                      <h3 className="mb-2 mt-4 font-medium">Next steps</h3>
                      <ol className="list-decimal space-y-1 pl-5 text-sm">{ex.next_steps.map((t, i) => <li key={i}>{t}</li>)}</ol>
                    </>
                  )}
                </div>
              )}
              {email && (
                <div className="card p-5">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="font-medium">Draft email to the vendor</h3>
                    <button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(email);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1500);
                        } catch {
                          setError("Couldn't copy to the clipboard. Select the email text and copy it by hand.");
                        }
                      }}
                      className="text-xs" style={{ color: "var(--accent)" }}
                    >
                      <Copy size={12} className="mr-1 inline" />{copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap text-sm leading-relaxed" style={{ fontFamily: "inherit" }}>{email}</pre>
                  <p className="mt-3 text-xs" style={{ color: "var(--muted)" }}>Nothing is sent automatically. Check it, edit it, then send it yourself.</p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <footer className="mt-12 text-xs" style={{ color: "var(--muted)" }}>
        Built on Lamatic. The AI only reads the documents and explains the result. Every number is checked by code. For tax questions, ask your CA.
      </footer>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border p-2" style={{ borderColor: "var(--line)" }}>
      <p className="text-xs" style={{ color: "var(--muted)" }}>{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}

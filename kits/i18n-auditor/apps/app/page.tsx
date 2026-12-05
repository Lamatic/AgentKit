"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Languages } from "lucide-react";
import { runAudit, type AuditInput } from "@/actions/orchestrate";
import { AuditForm } from "@/components/audit-form";
import { ReportView } from "@/components/report-view";
import type { AuditResult } from "@/lib/report";
import { SAMPLE_CONTEXT, SAMPLE_GLOSSARY, SAMPLE_SOURCE, SAMPLE_TARGET } from "@/lib/sample";

const EMPTY: AuditInput = {
  sourceText: "",
  targetText: "",
  sourceLocale: "en",
  targetLocale: "",
  context: "",
  glossary: "",
  maxLengthRatio: 2,
  aiReview: true,
};

export default function Home() {
  const [input, setInput] = useState<AuditInput>(EMPTY);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      try {
        setResult(await runAudit(input));
      } catch (err) {
        setResult({ ok: false, error: err instanceof Error ? err.message : "The audit could not be run." });
      }
    });
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <header className="mb-6">
        <div className="flex items-center gap-2 text-primary">
          <Languages className="h-5 w-5" />
          <span className="text-sm font-medium">Lamatic AgentKit</span>
        </div>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">i18n Auditor</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Check a translated locale file before it ships. Code catches what breaks at runtime: missing keys, renamed
          placeholders, broken tags and the plural forms your target language needs. An AI reviewer flags wrong meaning,
          dropped words, glossary misses and tone, and its fixes are verified before you see them.
        </p>
      </header>

      <AuditForm
        value={input}
        onChange={setInput}
        onSubmit={submit}
        loading={pending}
        onLoadSample={() => {
          setInput({
            ...input,
            sourceText: SAMPLE_SOURCE,
            targetText: SAMPLE_TARGET,
            sourceLocale: "en",
            targetLocale: "pl",
            context: SAMPLE_CONTEXT,
            glossary: SAMPLE_GLOSSARY,
          });
          setResult(null);
        }}
      />

      <section className="mt-8" aria-live="polite">
        {pending && <div className="card animate-pulse text-sm text-muted">Checking keys, placeholders and plural forms, then asking the reviewer…</div>}
        {!pending && result && !result.ok && (
          <div className="flex gap-3 rounded-lg bg-error-soft px-4 py-3 text-sm text-error">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <p>{result.error}</p>
          </div>
        )}
        {!pending && result && result.ok && <ReportView result={result} />}
      </section>
    </main>
  );
}

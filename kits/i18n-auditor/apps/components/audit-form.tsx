"use client";

import { useRef } from "react";
import { FileUp, Loader2 } from "lucide-react";
import type { AuditInput } from "@/actions/orchestrate";

const ACCEPT = ".json,.strings,.properties,.txt";
const MAX_BYTES = 300_000;

type Props = {
  value: AuditInput;
  onChange: (v: AuditInput) => void;
  onSubmit: () => void;
  onLoadSample: () => void;
  loading: boolean;
};

export function AuditForm({ value, onChange, onSubmit, onLoadSample, loading }: Props) {
  const set = <K extends keyof AuditInput>(k: K, v: AuditInput[K]) => onChange({ ...value, [k]: v });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <FilePane
          title="Source file"
          locale={value.sourceLocale}
          onLocale={(v) => set("sourceLocale", v)}
          text={value.sourceText}
          onText={(v) => set("sourceText", v)}
          placeholder={'{\n  "greeting": "Welcome back, {name}!"\n}'}
        />
        <FilePane
          title="Translation"
          locale={value.targetLocale}
          onLocale={(v) => set("targetLocale", v)}
          text={value.targetText}
          onText={(v) => set("targetText", v)}
          placeholder={'{\n  "greeting": "Witaj ponownie, {name}!"\n}'}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="label" htmlFor="context">
            Product context <span className="font-normal text-muted">(optional)</span>
          </label>
          <textarea
            id="context"
            className="input h-24 resize-y"
            placeholder="Audience, tone and formality rules, UI limits. E.g. informal 'du', short button labels."
            value={value.context}
            onChange={(e) => set("context", e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="glossary">
            Glossary <span className="font-normal text-muted">(optional, one per line)</span>
          </label>
          <textarea
            id="glossary"
            className="input h-24 resize-y font-mono text-xs"
            placeholder={"workspace => Arbeitsbereich\nAcme   (bare term = do not translate)"}
            value={value.glossary}
            onChange={(e) => set("glossary", e.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <label className="label" htmlFor="ratio">
            Length limit
          </label>
          <div className="flex items-center gap-2 text-sm">
            <input
              id="ratio"
              type="number"
              min={0}
              max={10}
              step={0.1}
              className="input w-20"
              value={value.maxLengthRatio}
              onChange={(e) => set("maxLengthRatio", Number(e.target.value))}
            />
            <span className="text-muted">× source (0 = off)</span>
          </div>
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={value.aiReview} onChange={(e) => set("aiReview", e.target.checked)} />
          AI review of meaning, terminology and tone
        </label>
        <div className="ml-auto flex gap-2">
          <button type="button" className="btn" onClick={onLoadSample} disabled={loading}>
            Load sample (en → pl)
          </button>
          <button
            type="submit"
            disabled={loading || !value.sourceText.trim() || !value.targetText.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 dark:text-background"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? "Auditing…" : "Run audit"}
          </button>
        </div>
      </div>
    </form>
  );
}

function FilePane(props: {
  title: string;
  locale: string;
  onLocale: (v: string) => void;
  text: string;
  onText: (v: string) => void;
  placeholder: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const id = props.title.toLowerCase().replace(/\s+/g, "-");

  async function load(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      alert(`${file.name} is larger than 300 KB. Split the catalog by namespace and audit each part.`);
      return;
    }
    props.onText(await file.text());
    // Guess the locale from names like de.json, pt-BR.json or de/messages.json.
    const guess = /(?:^|[\\/._-])([a-z]{2,3}(?:[-_][A-Za-z]{2,4})?)(?:\.[a-z]+)$/.exec(file.name)?.[1];
    if (guess && !props.locale) props.onLocale(guess.replace("_", "-"));
  }

  return (
    <div className="card">
      <div className="mb-2 flex items-center gap-2">
        <label htmlFor={id} className="text-sm font-semibold">
          {props.title}
        </label>
        <input
          aria-label={`${props.title} locale`}
          className="input w-24 py-1 font-mono text-xs"
          placeholder="locale"
          value={props.locale}
          onChange={(e) => props.onLocale(e.target.value)}
        />
        <button type="button" className="btn ml-auto py-1 text-xs" onClick={() => fileRef.current?.click()}>
          <FileUp className="h-3.5 w-3.5" />
          Upload
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            void load(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      <textarea
        id={id}
        spellCheck={false}
        className="input h-56 resize-y font-mono text-xs leading-relaxed"
        placeholder={props.placeholder}
        value={props.text}
        onChange={(e) => props.onText(e.target.value)}
      />
      <p className="mt-1 text-xs text-muted">JSON (nested or flat), Apple .strings or .properties</p>
    </div>
  );
}

/**
 * Deterministic checks that run before any AI is involved.
 * Everything here is reproducible and unit-tested (see checks.test.ts).
 */

import type { Catalog } from "./parse.ts";
import { extract, sequentialPrintfTypes, structuralDiff, visibleText, type Extracted } from "./tokens.ts";

export type Severity = "error" | "warning";

export type CheckId =
  | "missing_key"
  | "extra_key"
  | "empty"
  | "untranslated"
  | "placeholder"
  | "printf_order"
  | "syntax"
  | "plural_categories"
  | "length"
  | "whitespace"
  | "glossary";

export const CHECK_LABEL: Record<CheckId, string> = {
  missing_key: "Missing key",
  extra_key: "Stale key",
  empty: "Empty translation",
  untranslated: "Not translated",
  placeholder: "Placeholder / markup",
  printf_order: "Argument order",
  syntax: "ICU syntax",
  plural_categories: "Plural forms",
  length: "Too long",
  whitespace: "Whitespace",
  glossary: "Glossary",
};

export type Finding = { key: string; check: CheckId; severity: Severity; message: string };

export type GlossaryEntry = { source: string; target: string; doNotTranslate: boolean };

export type AuditOptions = {
  sourceLocale: string;
  targetLocale: string;
  /** Warn when the visible target text is this many times longer than the source. 0 disables the check. */
  maxLengthRatio: number;
  glossary: GlossaryEntry[];
};

export type ReviewEntry = { key: string; source: string; target: string };

export type AuditReport = {
  findings: Finding[];
  stats: {
    sourceKeys: number;
    targetKeys: number;
    translated: number;
    errors: number;
    warnings: number;
  };
  /** Pairs worth sending to the AI reviewer (present, non-empty, actually translated). */
  reviewable: ReviewEntry[];
};

/** Parses "term => translation" lines; a bare "term" means do-not-translate. */
export function parseGlossary(text: string): GlossaryEntry[] {
  const out: GlossaryEntry[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(.+?)\s*(?:=>|->|→|=|\t)\s*(.+)$/.exec(line);
    if (m) {
      const source = m[1].trim();
      const target = m[2].trim();
      if (source && target) out.push({ source, target, doNotTranslate: source === target });
    } else {
      out.push({ source: line, target: line, doNotTranslate: true });
    }
  }
  return out;
}

export function pluralCategories(locale: string, type: "cardinal" | "ordinal"): string[] {
  try {
    return new Intl.PluralRules(locale, { type }).resolvedOptions().pluralCategories as string[];
  } catch {
    return ["other"];
  }
}

function baseLanguage(locale: string) {
  return locale.toLowerCase().split(/[-_]/)[0];
}

function termRegex(term: string, flags: string) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Letter boundaries instead of \b so accented and non-Latin terms work.
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, flags);
}

function containsTerm(haystack: string, term: string, caseSensitive: boolean) {
  return termRegex(term, caseSensitive ? "u" : "iu").test(haystack);
}

function removeTerm(text: string, term: string) {
  return text.replace(termRegex(term, "giu"), " ");
}

/**
 * Inflection-tolerant match: every word of `term` must start some word of `text`,
 * comparing only a stem (the word minus up to two trailing letters, at least 4 letters kept).
 * "przestrzeń robocza" matches "przestrzeni roboczej"; "note" matches "notes".
 */
export function containsInflected(text: string, term: string) {
  const words = (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) as string[];
  const stems = (term.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((w) => (w.length > 4 ? w.slice(0, Math.max(4, w.length - 2)) : w));
  return stems.length > 0 && stems.every((stem) => words.some((w) => w.startsWith(stem)));
}

export function auditCatalogs(source: Catalog, target: Catalog, opts: AuditOptions): AuditReport {
  const findings: Finding[] = [];
  const reviewable: ReviewEntry[] = [];
  const add = (key: string, check: CheckId, severity: Severity, message: string) =>
    findings.push({ key, check, severity, message });
  const sameLanguage = baseLanguage(opts.sourceLocale) === baseLanguage(opts.targetLocale);
  const dntTerms = opts.glossary.filter((g) => g.doNotTranslate).map((g) => g.source);
  let translated = 0;

  for (const [key, src] of source) {
    if (!target.has(key)) {
      add(key, "missing_key", "error", "Key exists in the source file but not in the translation.");
      continue;
    }
    const tgt = target.get(key) ?? "";
    if (src.trim() !== "" && tgt.trim() === "") {
      add(key, "empty", "error", "Translation is empty.");
      continue;
    }
    translated++;

    const s = extract(src);
    const t = extract(tgt);
    checkStructure(key, s, t, add);
    checkPlurals(key, s, t, opts.targetLocale, add);

    // Untranslated: identical multi-word text, unless the languages match or it is a protected term.
    const visible = visibleText(src);
    const isProtected = dntTerms.some((term) => visible.trim().toLowerCase() === term.toLowerCase());
    const identical = src === tgt;
    if (identical && !sameLanguage && !isProtected && (visible.match(/\p{L}+/gu) ?? []).length >= 2) {
      add(key, "untranslated", "warning", "Translation is identical to the source text.");
    }

    if (opts.maxLengthRatio > 0) {
      const a = [...visibleText(src)].length;
      const b = [...visibleText(tgt)].length;
      if (a >= 8 && b > a * opts.maxLengthRatio) {
        add(
          key,
          "length",
          "warning",
          `Translation is ${(b / a).toFixed(1)}× the source length (${b} vs ${a} characters; limit ${opts.maxLengthRatio}×). It may overflow buttons or labels.`,
        );
      }
    }

    const lead = (x: string) => /^\s/.test(x);
    const trail = (x: string) => /\s$/.test(x);
    if (lead(src) !== lead(tgt) || trail(src) !== trail(tgt)) {
      add(key, "whitespace", "warning", "Leading or trailing whitespace differs from the source; concatenated UI text may run together.");
    }

    // Approved-term checks ignore text inside protected names ("note" must not match "Acme Notes").
    const srcOutsideDnt = dntTerms.reduce((text, term) => removeTerm(text, term), visibleText(src));
    const tgtOutsideDnt = dntTerms.reduce((text, term) => removeTerm(text, term), tgt);
    for (const g of opts.glossary) {
      if (g.doNotTranslate) {
        if (!containsTerm(visibleText(src), g.source, false)) continue;
        if (!containsTerm(tgt, g.source, true)) add(key, "glossary", "warning", `"${g.source}" must stay as-is (do not translate) but is missing from the translation.`);
      } else if (containsInflected(srcOutsideDnt, g.source) && !containsInflected(tgtOutsideDnt, g.target)) {
        add(key, "glossary", "warning", `Source uses "${g.source}"; the glossary term "${g.target}" does not appear in the translation.`);
      }
    }

    if (!identical) reviewable.push({ key, source: src, target: tgt });
  }

  for (const key of target.keys()) {
    if (!source.has(key)) add(key, "extra_key", "warning", "Key exists only in the translation (renamed or deleted in the source?).");
  }

  return {
    findings,
    stats: {
      sourceKeys: source.size,
      targetKeys: target.size,
      translated,
      errors: findings.filter((f) => f.severity === "error").length,
      warnings: findings.filter((f) => f.severity === "warning").length,
    },
    reviewable,
  };
}

type Add = (key: string, check: CheckId, severity: Severity, message: string) => void;

function checkStructure(key: string, s: Extracted, t: Extracted, add: Add) {
  if (s.syntaxError) {
    add(key, "syntax", "warning", `Source string is not valid ICU (${s.syntaxError}); placeholder checks may be incomplete.`);
  } else if (t.syntaxError) {
    add(key, "syntax", "error", `Translation is not valid ICU and will fail to render (${t.syntaxError}).`);
  }

  const problems = structuralDiff(s, t).filter((p) => !p.startsWith("broken ICU syntax"));
  if (problems.length) add(key, "placeholder", "error", capitalise(problems.join("; ")) + ".");

  const a = sequentialPrintfTypes(s.printf);
  const b = sequentialPrintfTypes(t.printf);
  if (a.length >= 2 && a.length === b.length && a.join() !== b.join() && [...a].sort().join() === [...b].sort().join()) {
    add(
      key,
      "printf_order",
      "error",
      `Non-positional arguments were reordered (${a.join(", ")} → ${b.join(", ")}); values will be inserted in the wrong place. Use positional specifiers such as %1$s.`,
    );
  }
}

function checkPlurals(key: string, s: Extracted, t: Extracted, locale: string, add: Add) {
  for (const sb of s.plurals) {
    const tb = t.plurals.find((b) => b.arg === sb.arg && b.type === sb.type);
    if (!tb) {
      if (!t.syntaxError) add(key, "plural_categories", "error", `The ${sb.type} block for {${sb.arg}} is missing in the translation.`);
      continue;
    }
    const present = new Set(tb.selectors);
    if (sb.type === "select") {
      const missing = sb.selectors.filter((x) => !present.has(x));
      if (missing.length) add(key, "plural_categories", "error", `select {${sb.arg}} is missing the case(s): ${missing.join(", ")}.`);
      continue;
    }
    const required = pluralCategories(locale, sb.type === "selectordinal" ? "ordinal" : "cardinal");
    const missing = required.filter((c) => !present.has(c));
    if (missing.length) {
      add(
        key,
        "plural_categories",
        "error",
        `${locale} needs the plural forms ${required.join(", ")} for {${sb.arg}}; missing: ${missing.join(", ")}.`,
      );
    }
    const unused = tb.selectors.filter((x) => !x.startsWith("=") && !required.includes(x));
    if (unused.length) {
      add(key, "plural_categories", "warning", `Plural form(s) ${unused.join(", ")} are never selected in ${locale} and can be removed.`);
    }
  }
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

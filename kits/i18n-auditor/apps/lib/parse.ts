/**
 * Parses a locale file into a flat, ordered key → string catalog.
 *
 * Supported formats (auto-detected):
 * - JSON, nested or flat (i18next, react-intl / FormatJS, next-intl, vue-i18n, Chrome `messages.json`)
 * - Apple `.strings`: "key" = "value";
 * - Java `.properties` / dotenv-style: key=value or key: value
 */

export type Catalog = Map<string, string>;

export type ParseResult =
  | { ok: true; format: "json" | "strings" | "properties"; catalog: Catalog; warnings: string[] }
  | { ok: false; error: string };

export function parseCatalog(text: string): ParseResult {
  const trimmed = text.replace(/^﻿/, "").trim();
  if (!trimmed) return { ok: false, error: "The file is empty." };
  if (trimmed.startsWith("{")) return parseJson(trimmed);
  if (/^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*"(?:[^"\\]|\\.)*"\s*=/.test(trimmed)) return parseStrings(trimmed);
  return parseProperties(trimmed);
}

function parseJson(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, error: "JSON locale files must have an object at the top level." };
  }
  const catalog: Catalog = new Map();
  const warnings: string[] = [];

  const walk = (value: unknown, path: string) => {
    if (typeof value === "string") {
      catalog.set(path, value);
      return;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;
      // Chrome extension messages.json: { "key": { "message": "…", "description": "…" } }
      if (typeof obj.message === "string" && Object.keys(obj).every((k) => ["message", "description", "placeholders"].includes(k))) {
        catalog.set(path, obj.message);
        return;
      }
      for (const [k, v] of Object.entries(obj)) walk(v, path ? `${path}.${k}` : k);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((v, idx) => walk(v, `${path}[${idx}]`));
      return;
    }
    warnings.push(`Skipped "${path}": value is ${value === null ? "null" : typeof value}, not a string.`);
  };
  walk(data, "");
  return { ok: true, format: "json", catalog, warnings };
}

function parseStrings(text: string): ParseResult {
  const catalog: Catalog = new Map();
  const warnings: string[] = [];
  const body = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const entry = /"((?:[^"\\]|\\.)*)"\s*=\s*"((?:[^"\\]|\\.)*)"\s*;/g;
  for (const m of body.matchAll(entry)) {
    const key = unescapeC(m[1]);
    if (catalog.has(key)) warnings.push(`Duplicate key "${key}": the last value wins.`);
    catalog.set(key, unescapeC(m[2]));
  }
  if (catalog.size === 0) return { ok: false, error: 'No "key" = "value"; entries found.' };
  return { ok: true, format: "strings", catalog, warnings };
}

function parseProperties(text: string): ParseResult {
  const catalog: Catalog = new Map();
  const warnings: string[] = [];
  // Join continuation lines ending with an odd number of backslashes.
  const lines = text.split(/\r?\n/);
  const logical: { line: string; no: number }[] = [];
  for (let n = 0; n < lines.length; n++) {
    let line = lines[n];
    const start = n;
    while (/(?:^|[^\\])(?:\\\\)*\\$/.test(line) && n + 1 < lines.length) {
      line = line.slice(0, -1) + lines[++n].replace(/^\s+/, "");
    }
    logical.push({ line, no: start + 1 });
  }
  for (const { line, no } of logical) {
    const l = line.trim();
    if (!l || l.startsWith("#") || l.startsWith("!")) continue;
    const m = /^((?:[^=:\s\\]|\\.)+)\s*[=:]\s?(.*)$/.exec(l);
    if (!m) {
      warnings.push(`Line ${no} is not a key=value pair and was skipped.`);
      continue;
    }
    const key = unescapeProperties(m[1]);
    if (catalog.has(key)) warnings.push(`Duplicate key "${key}" on line ${no}: the last value wins.`);
    catalog.set(key, unescapeProperties(stripQuotes(m[2])));
  }
  if (catalog.size === 0) return { ok: false, error: "No key=value entries found. Supported formats: JSON, .strings, .properties." };
  return { ok: true, format: "properties", catalog, warnings };
}

function stripQuotes(v: string) {
  const t = v.trim();
  return t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) ? t.slice(1, -1) : v;
}

function unescapeC(s: string) {
  return s.replace(/\\(u[0-9a-fA-F]{4}|U[0-9a-fA-F]{4}|.)/g, (_m, c: string) => {
    if (c.length === 5) return String.fromCharCode(parseInt(c.slice(1), 16));
    return ({ n: "\n", t: "\t", r: "\r" } as Record<string, string>)[c] ?? c;
  });
}

function unescapeProperties(s: string) {
  return s.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_m, c: string) => {
    if (c.length === 5) return String.fromCharCode(parseInt(c.slice(1), 16));
    return ({ n: "\n", t: "\t", r: "\r", f: "\f" } as Record<string, string>)[c] ?? c;
  });
}

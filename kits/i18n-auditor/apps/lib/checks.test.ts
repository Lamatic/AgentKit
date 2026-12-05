import { test } from "node:test";
import assert from "node:assert/strict";
import { auditCatalogs, containsInflected, parseGlossary, type AuditOptions } from "./checks.ts";
import { parseCatalog, type Catalog } from "./parse.ts";
import { SAMPLE_GLOSSARY, SAMPLE_SOURCE, SAMPLE_TARGET } from "./sample.ts";

const opts = (o: Partial<AuditOptions> = {}): AuditOptions => ({
  sourceLocale: "en",
  targetLocale: "de",
  maxLengthRatio: 2,
  glossary: [],
  ...o,
});
const cat = (o: Record<string, string>): Catalog => new Map(Object.entries(o));
const checks = (src: Record<string, string>, tgt: Record<string, string>, o?: Partial<AuditOptions>) =>
  auditCatalogs(cat(src), cat(tgt), opts(o)).findings.map((f) => `${f.key}:${f.check}:${f.severity}`);

test("missing, empty and stale keys", () => {
  assert.deepEqual(checks({ a: "Hello", b: "Bye" }, { b: "", c: "Extra" }), [
    "a:missing_key:error",
    "b:empty:error",
    "c:extra_key:warning",
  ]);
});

test("placeholder rename is an error", () => {
  assert.deepEqual(checks({ g: "Hi {name}" }, { g: "Hallo {Name}" }), ["g:placeholder:error"]);
});

test("printf reordering without positions is an error, with positions it is fine", () => {
  assert.deepEqual(checks({ r: "Renews on %s for %d credits" }, { r: "Für %d Credits am %s" }), ["r:printf_order:error"]);
  assert.deepEqual(checks({ r: "Renews on %1$s for %2$d credits" }, { r: "Für %2$d Credits am %1$s" }), []);
});

test("broken ICU in the translation is an error", () => {
  assert.deepEqual(checks({ x: "{n, plural, one {# file} other {# files}}" }, { x: "{n, plural, one {# Datei} other {# Dateien}" }), [
    "x:syntax:error",
  ]);
});

test("plural categories follow the target locale's CLDR rules", () => {
  const src = { u: "{n, plural, one {# message} other {# messages}}" };
  // German needs exactly one + other.
  assert.deepEqual(checks(src, { u: "{n, plural, one {# Nachricht} other {# Nachrichten}}" }), []);
  // Polish also needs few + many.
  const pl = auditCatalogs(cat(src), cat({ u: "{n, plural, one {# wiadomość} other {# wiadomości}}" }), opts({ targetLocale: "pl" }));
  assert.equal(pl.findings.length, 1);
  assert.match(pl.findings[0].message, /missing: few, many/);
  // Japanese has only "other": an extra "one" is harmless but flagged as a warning.
  assert.deepEqual(checks(src, { u: "{n, plural, one {#件} other {#件}}" }, { targetLocale: "ja" }), ["u:plural_categories:warning"]);
  // Dropping the plural block entirely is an error.
  assert.deepEqual(checks(src, { u: "{n} Nachrichten" }), ["u:plural_categories:error"]);
});

test("select blocks must keep every case", () => {
  assert.deepEqual(
    checks({ s: "{g, select, male {He} female {She} other {They}}" }, { s: "{g, select, male {Er} other {Sie}}" }),
    ["s:plural_categories:error"],
  );
});

test("untranslated text is flagged only when it makes sense", () => {
  assert.deepEqual(checks({ t: "Email notifications" }, { t: "Email notifications" }), ["t:untranslated:warning"]);
  assert.deepEqual(checks({ t: "Email" }, { t: "Email" }), [], "single words are often identical");
  assert.deepEqual(checks({ t: "Sign out" }, { t: "Sign out" }, { targetLocale: "en-GB" }), [], "same language");
  assert.deepEqual(
    checks({ t: "Acme Notes" }, { t: "Acme Notes" }, { glossary: parseGlossary("Acme Notes") }),
    [],
    "protected brand name",
  );
});

test("length ratio warning and opt-out", () => {
  assert.deepEqual(checks({ b: "Upgrade now" }, { b: "Jetzt auf einen höheren Tarif upgraden" }), ["b:length:warning"]);
  assert.deepEqual(checks({ b: "Upgrade now" }, { b: "Jetzt auf einen höheren Tarif upgraden" }, { maxLengthRatio: 0 }), []);
  assert.deepEqual(checks({ b: "OK" }, { b: "Einverstanden" }), [], "very short sources are skipped");
});

test("leading/trailing whitespace must match", () => {
  assert.deepEqual(checks({ l: "Name: " }, { l: "Name:" }), ["l:whitespace:warning"]);
});

test("glossary: approved terms tolerate inflection, do-not-translate terms are exact", () => {
  const glossary = parseGlossary("workspace => przestrzeń robocza\nAcme");
  assert.deepEqual(checks({ w: "Leave this workspace" }, { w: "Opuść tę przestrzeń roboczą" }, { targetLocale: "pl", glossary }), []);
  assert.deepEqual(checks({ w: "Leave this workspace" }, { w: "Opuść ten obszar roboczy" }, { targetLocale: "pl", glossary }), [
    "w:glossary:warning",
  ]);
  assert.deepEqual(checks({ a: "Welcome to Acme" }, { a: "Witamy w ACME" }, { targetLocale: "pl", glossary }), ["a:glossary:warning"]);
});

test("parseGlossary accepts several separators and comments", () => {
  assert.deepEqual(parseGlossary("# c\nfile => Datei\nfolder -> Ordner\nGitHub\n"), [
    { source: "file", target: "Datei", doNotTranslate: false },
    { source: "folder", target: "Ordner", doNotTranslate: false },
    { source: "GitHub", target: "GitHub", doNotTranslate: true },
  ]);
});

test("containsInflected", () => {
  assert.ok(containsInflected("Zaproś do przestrzeni roboczej", "przestrzeń robocza"));
  assert.ok(containsInflected("Export your notes", "note"));
  assert.ok(!containsInflected("obszar roboczy", "przestrzeń robocza"));
});

test("sample catalog triggers one finding per deliberate bug", () => {
  const s = parseCatalog(SAMPLE_SOURCE);
  const t = parseCatalog(SAMPLE_TARGET);
  assert.ok(s.ok && t.ok);
  const report = auditCatalogs(s.catalog, t.catalog, {
    sourceLocale: "en",
    targetLocale: "pl",
    maxLengthRatio: 2,
    glossary: parseGlossary(SAMPLE_GLOSSARY),
  });
  assert.deepEqual(report.findings.map((f) => `${f.key}:${f.check}`).sort(), [
    "app.greeting:placeholder",
    "billing.renewal:printf_order",
    "form.nameLabel:whitespace",
    "inbox.deleteConfirm:placeholder",
    "inbox.unread:plural_categories",
    "nav.upgradeNow:length",
    "onboarding.step1:empty",
    "settings.deleteAccount:missing_key",
    "settings.invite:glossary",
    "settings.notifications:untranslated",
    "settings.oldBeta:extra_key",
  ]);
  assert.equal(report.stats.sourceKeys, 18);
  // Identical strings are not sent to the AI; everything else that is present is.
  assert.ok(!report.reviewable.some((r) => r.key === "app.title" || r.key === "settings.notifications"));
  assert.ok(report.reviewable.some((r) => r.key === "settings.signOut"));
});

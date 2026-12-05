import { test } from "node:test";
import assert from "node:assert/strict";
import { extract, structuralDiff, visibleText } from "./tokens.ts";

test("extracts ICU arguments, including those nested in plural branches", () => {
  const e = extract("{count, plural, one {# file by {user}} other {# files by {user}}}");
  assert.deepEqual(e.icuArgs.sort(), ["{count}", "{user}"]);
  assert.deepEqual(e.plurals, [{ arg: "count", type: "plural", selectors: ["one", "other"] }]);
  assert.equal(e.syntaxError, null);
});

test("does not treat plural branch text as placeholders", () => {
  const e = extract("{n, plural, one {item} other {items}}");
  assert.deepEqual(e.icuArgs, ["{n}"]);
});

test("handles exact selectors, offset and selectordinal", () => {
  const e = extract("{n, plural, offset:1 =0 {nobody} one {you} other {you and # others}} {pos, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}");
  assert.deepEqual(e.plurals[0].selectors, ["=0", "one", "other"]);
  assert.equal(e.plurals[1].type, "selectordinal");
  assert.deepEqual(e.plurals[1].selectors, ["one", "two", "few", "other"]);
});

test("skips number/date styles and ICU quoted braces", () => {
  const e = extract("Total: {amount, number, ::currency/EUR} on {d, date, short} '{literal}'");
  assert.deepEqual(e.icuArgs.sort(), ["{amount}", "{d}"]);
  assert.equal(e.syntaxError, null);
});

test("reports unbalanced braces", () => {
  assert.match(extract("Hello {name").syntaxError ?? "", /Missing '}'/);
  assert.match(extract("Hello name}").syntaxError ?? "", /Unexpected '}'/);
  assert.match(extract("{n, plural, one {x} other {y}").syntaxError ?? "", /Missing '}'/);
});

test("extracts i18next interpolation and nesting without confusing the ICU parser", () => {
  const e = extract("Hi {{name}}, you have {{count, number}} items. $t(common.ok)");
  assert.deepEqual(e.i18next, ["{{name}}", "{{count}}", "$t(common.ok)"]);
  assert.deepEqual(e.icuArgs, []);
  assert.equal(e.syntaxError, null);
});

test("extracts printf specs but not literal percentages", () => {
  assert.deepEqual(extract("%s has %d items (%.2f%%) %1$s %(name)s %@").printf, ["%s", "%d", "%.2f", "%1$s", "%(name)s", "%@"]);
  assert.deepEqual(extract("Save 20% off today, 100% free").printf, []);
});

test("normalises tags, including numbered React/i18next tags", () => {
  assert.deepEqual(extract('Read <a href="/x">the <b>docs</b></a><br /> <0>ok</0>').tags, [
    "<a>",
    "<b>",
    "</b>",
    "</a>",
    "<br/>",
    "<0>",
    "</0>",
  ]);
  assert.deepEqual(extract("a < b and c > d").tags, []);
});

test("structuralDiff finds renamed, dropped and duplicated tokens", () => {
  const src = extract("Hi {name}, <b>%s</b> and %s");
  assert.deepEqual(structuralDiff(src, extract("Hej {name}, <b>%s</b> i %s")), []);
  assert.deepEqual(structuralDiff(src, extract("Hej {imie}, <b>%s</b>")), [
    "missing placeholder {name}",
    "unexpected placeholder {imie}",
    "missing printf placeholder %s",
  ]);
  assert.deepEqual(structuralDiff(src, extract("Hej {name}, <b>%s i %s")), ["missing tag </b>"]);
});

test("plural branches may repeat arguments a different number of times", () => {
  const src = extract("{n, plural, one {{n} file} other {{n} files}}");
  const pl = extract("{n, plural, one {{n} plik} few {{n} pliki} many {{n} plików} other {{n} pliku}}");
  assert.deepEqual(structuralDiff(src, pl), []);
});

test("visibleText strips placeholders and tags", () => {
  assert.equal(visibleText("Delete <b>{title}</b> now, %s {{x}}"), "Delete now,");
});

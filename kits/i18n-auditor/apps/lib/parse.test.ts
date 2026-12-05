import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCatalog } from "./parse.ts";

const entries = (text: string) => {
  const r = parseCatalog(text);
  assert.ok(r.ok, r.ok ? "" : r.error);
  return Object.fromEntries(r.catalog);
};

test("flattens nested JSON with dotted keys and keeps order", () => {
  assert.deepEqual(entries('{"a":{"b":"x","c":{"d":"y"}},"e":"z"}'), { "a.b": "x", "a.c.d": "y", e: "z" });
});

test("reads Chrome extension messages.json", () => {
  assert.deepEqual(entries('{"appName":{"message":"Notes","description":"Name"}}'), { appName: "Notes" });
});

test("warns about non-string JSON values", () => {
  const r = parseCatalog('{"a":"x","n":3,"z":null}');
  assert.ok(r.ok);
  assert.equal(r.catalog.size, 1);
  assert.equal(r.warnings.length, 2);
});

test("reads Apple .strings with comments and escapes", () => {
  assert.deepEqual(entries('/* Title */\n"title" = "Notes";\n// x\n"quote" = "Say \\"hi\\"\\n";'), {
    title: "Notes",
    quote: 'Say "hi"\n',
  });
});

test("reads .properties with continuations, unicode escapes and comments", () => {
  assert.deepEqual(entries("# comment\ngreeting=Hello {0}\nlong = one \\\n    two\ncafe=Caf\\u00e9\ncolon: yes"), {
    greeting: "Hello {0}",
    long: "one two",
    cafe: "Café",
    colon: "yes",
  });
});

test("rejects empty or invalid input", () => {
  assert.equal(parseCatalog("   ").ok, false);
  assert.equal(parseCatalog('{"a": }').ok, false);
  assert.equal(parseCatalog("[1,2]").ok, false);
  assert.equal(parseCatalog("just some text").ok, false);
});

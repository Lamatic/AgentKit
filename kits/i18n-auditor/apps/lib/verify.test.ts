import { test } from "node:test";
import assert from "node:assert/strict";
import { selectBatch, verifyAiIssues } from "./verify.ts";

const batch = [
  { key: "settings.signOut", source: "Sign out", target: "Zarejestruj się" },
  { key: "app.greeting", source: "Welcome back, {name}!", target: "Witaj, {name}!" },
];

test("keeps a valid issue and its suggestion", () => {
  const { issues, discarded } = verifyAiIssues(
    [{ key: "settings.signOut", category: "meaning", severity: "major", explanation: "Means 'sign up'.", suggestion: "Wyloguj się" }],
    batch,
  );
  assert.equal(discarded.length, 0);
  assert.deepEqual(issues, [
    { key: "settings.signOut", category: "meaning", severity: "major", explanation: "Means 'sign up'.", suggestion: "Wyloguj się" },
  ]);
});

test("discards issues for keys that were never sent (hallucinated keys)", () => {
  const { issues, discarded } = verifyAiIssues([{ key: "settings.logout", category: "meaning", explanation: "x" }], batch);
  assert.equal(issues.length, 0);
  assert.equal(discarded[0].key, "settings.logout");
});

test("discards categories that code owns and unknown categories", () => {
  const { issues, discarded } = verifyAiIssues(
    [
      { key: "app.greeting", category: "placeholder", explanation: "x" },
      { key: "app.greeting", category: "vibes", explanation: "x" },
      { key: "app.greeting", category: "omission", explanation: "" },
    ],
    batch,
  );
  assert.equal(issues.length, 0);
  assert.equal(discarded.length, 3);
});

test("drops a suggestion that would break a placeholder but keeps the issue", () => {
  const { issues } = verifyAiIssues(
    [{ key: "app.greeting", category: "omission", severity: "minor", explanation: "'back' is missing.", suggestion: "Witaj ponownie, {imię}!" }],
    batch,
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].suggestion, undefined);
  assert.match(issues[0].suggestionRejected ?? "", /missing placeholder \{name\}/);
});

test("ignores a suggestion identical to the current translation", () => {
  const { issues } = verifyAiIssues([{ key: "app.greeting", category: "fluency", explanation: "ok", suggestion: "Witaj, {name}!" }], batch);
  assert.equal(issues[0].suggestion, undefined);
  assert.equal(issues[0].suggestionRejected, undefined);
});

test("dedupes, caps per key, defaults severity and sorts major first", () => {
  const { issues } = verifyAiIssues(
    [
      { key: "app.greeting", category: "tone", explanation: "a" },
      { key: "app.greeting", category: "tone", explanation: "dup" },
      { key: "app.greeting", category: "grammar", severity: "loud", explanation: "b" },
      { key: "app.greeting", category: "fluency", explanation: "c" },
      { key: "app.greeting", category: "omission", explanation: "4th" },
      { key: "settings.signOut", category: "meaning", severity: "major", explanation: "d" },
    ],
    batch,
  );
  assert.deepEqual(
    issues.map((i) => `${i.key}:${i.category}:${i.severity}`),
    ["settings.signOut:meaning:major", "app.greeting:tone:minor", "app.greeting:grammar:minor", "app.greeting:fluency:minor"],
  );
});

test("non-array input yields nothing", () => {
  assert.deepEqual(verifyAiIssues("oops", batch), { issues: [], discarded: [] });
});

test("selectBatch respects entry and size limits and skips very long strings", () => {
  const many = Array.from({ length: 100 }, (_, i) => ({ key: `k${i}`, source: "Hello", target: "Hallo" }));
  assert.equal(selectBatch(many).length, 60);
  assert.equal(selectBatch(many, 10).length, 10);
  const long = [{ key: "essay", source: "x".repeat(2000), target: "y".repeat(2000) }, ...many.slice(0, 2)];
  assert.deepEqual(selectBatch(long).map((e) => e.key), ["k0", "k1"]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { checkResults, computeCoverage, findQuote, normalizeWithMap, toModelStatus } from "./verify.ts";
import type { Criterion } from "./rubric.ts";

const draft = `Last semester four of us built a library app for our DBMS course. I handled the database schema while two teammates built the interface.

The schema work went well because we agreed on the tables in the first week. Our deadlines slipped because nobody “owned” testing — a gap we noticed too late.

I learned that I should speak up earlier when I see a gap.`;

const criteria: Criterion[] = [
  { id: "C1", criterion: "Describes the situation", marks: 10 },
  { id: "C2", criterion: "Analyses what went well and badly", marks: 20 },
  { id: "C3", criterion: "Action plan for next time", marks: 10 },
];

test("finds an exact quote and reports its paragraph and position", () => {
  const q = "The schema work went well because we agreed on the tables";
  const m = findQuote(draft, q);
  assert.equal(m.found, true);
  assert.equal(m.paragraph, 2);
  assert.equal(draft.slice(m.start!, m.end!), q);
});

test("matching ignores case, curly quotes, dash styles, extra spaces and wrapping quotes", () => {
  const m = findQuote(draft, `"nobody "owned" testing - a gap we   noticed too late."`);
  assert.equal(m.found, true);
  assert.equal(m.paragraph, 2);
  assert.equal(draft.slice(m.start!, m.end!), "nobody “owned” testing — a gap we noticed too late.");
});

test("a quote that adds a full stop the draft doesn't have still matches", () => {
  const m = findQuote(draft, "I handled the database schema.");
  assert.equal(m.found, true);
  assert.equal(draft.slice(m.start!, m.end!), "I handled the database schema");
});

test("a paraphrased or stitched quote is not found", () => {
  assert.equal(findQuote(draft, "The schema work was successful because we agreed on tables").found, false);
  assert.equal(findQuote(draft, "built a library app ... nobody owned testing").found, false);
  assert.equal(findQuote(draft, "").found, false);
  assert.equal(findQuote(draft, '""').found, false);
});

test("normalizeWithMap keeps a map back to the original text", () => {
  const { norm, map } = normalizeWithMap("  A  “B”​—C ");
  assert.equal(norm, "a 'b'-c");
  assert.equal(map.length, norm.length);
});

test("status words are normalised", () => {
  assert.equal(toModelStatus("MET"), "met");
  assert.equal(toModelStatus("partially_met"), "partial");
  assert.equal(toModelStatus("Not met"), "missing");
  assert.equal(toModelStatus("great"), null);
  // seen in a real run on a Hindi draft
  assert.equal(toModelStatus("met},{criterion_id:"), "met");
  assert.equal(toModelStatus("missing}],summary:"), "missing");
  assert.equal(toModelStatus("met, but only partly"), null);
  assert.equal(toModelStatus("{met"), null);
  assert.equal(toModelStatus(3), null);
});

test("a verified quote keeps the model's status; a missing one is never counted", () => {
  const report = checkResults(
    criteria,
    [
      { criterion_id: "C1", status: "met", evidence_quote: "four of us built a library app for our DBMS course", reasoning: "r", next_step: "n" },
      { criterion_id: "c2", status: "partial", evidence_quote: "Our deadlines slipped because nobody", reasoning: "r", next_step: "n" },
      { criterion_id: "C3", status: "missing", evidence_quote: "should be ignored", reasoning: "r", next_step: "n" },
    ],
    draft,
  );
  assert.deepEqual(report.results.map((r) => r.status), ["met", "partial", "missing"]);
  assert.equal(report.results[2].quote, "");
  // (10*1 + 20*0.5 + 10*0) / 40
  assert.equal(report.coverage.percent, 50);
  assert.equal(report.coverage.weighted, true);
  assert.deepEqual(report.issues, []);
});

test("a hallucinated quote downgrades met to unverified and earns nothing", () => {
  const report = checkResults(
    criteria,
    [
      { criterion_id: "C1", status: "met", evidence_quote: "I created a detailed action plan for the next project", reasoning: "", next_step: "" },
      { criterion_id: "C2", status: "met", evidence_quote: "", reasoning: "", next_step: "" },
      { criterion_id: "C3", status: "met", evidence_quote: "speak up earlier", reasoning: "", next_step: "" },
    ],
    draft,
  );
  assert.deepEqual(report.results.map((r) => r.status), ["unverified", "unverified", "unverified"]);
  assert.ok(report.results.every((r) => r.note));
  assert.equal(report.results[2].match.found, true, "short quote exists but is too short to count");
  assert.equal(report.coverage.percent, 0);
});

test("skipped, duplicate, unknown and malformed results are handled", () => {
  const report = checkResults(
    criteria,
    [
      null,
      "junk",
      { criterion_id: "C9", status: "met", evidence_quote: "x" },
      { criterion_id: "C1", status: "great", evidence_quote: "" },
      { criterion_id: "C2", status: "missing" },
      { criterion_id: "C2", status: "met", evidence_quote: "The schema work went well because we agreed" },
    ],
    draft,
  );
  // C2 came back twice with different answers, so neither one counts
  assert.deepEqual(report.results.map((r) => r.status), ["not_assessed", "not_assessed", "not_assessed"]);
  assert.match(report.results[1].note ?? "", /more than one answer/);
  assert.equal(report.issues.length, 2);
  assert.equal(checkResults(criteria, "not an array", draft).results.every((r) => r.status === "not_assessed"), true);
});

test("coverage is unweighted when any criterion has no marks", () => {
  const mixed: Criterion[] = [
    { id: "C1", criterion: "a", marks: 30 },
    { id: "C2", criterion: "b", marks: null },
  ];
  const report = checkResults(
    mixed,
    [
      { criterion_id: "C1", status: "missing" },
      { criterion_id: "C2", status: "met", evidence_quote: "I learned that I should speak up earlier" },
    ],
    draft,
  );
  assert.equal(report.coverage.weighted, false);
  assert.equal(report.coverage.percent, 50);
  assert.equal(computeCoverage([]).percent, null);
});

test("emoji before a quote don't shift the highlight", () => {
  const text = "😀 " + "word ".repeat(26) + "alpha beta gamma delta";
  const m = findQuote(text, "alpha beta gamma delta");
  assert.equal(m.found, true);
  assert.equal(text.slice(m.start!, m.end!), "alpha beta gamma delta");
  const { norm, map } = normalizeWithMap("a😀b");
  assert.equal(map.length, norm.length);
});

test("a quote that cuts a word in half doesn't count", () => {
  const text = "In the end we decided to use Google for the shared calendar.";
  assert.equal(findQuote(text, "we decided to use Go").found, false);
  assert.equal(findQuote(text, "we decided to use Google").found, true);
  // a cut-off first hit shouldn't hide a whole one later on
  const twice = "We tested Golang first. Later we decided to use Go for the backend.";
  const m = findQuote(twice, "decided to use Go");
  assert.equal(m.found, true);
  assert.equal(twice.slice(m.start!, m.end!), "decided to use Go");
  // punctuation right after the quote is fine
  assert.equal(findQuote("We met every Friday, which helped.", "We met every Friday").found, true);
});

test("the minimum length is checked on the quote without its wrapping quote marks", () => {
  const text = "Our team met every Friday to plan the week ahead and check progress.";
  const report = checkResults(
    [{ id: "C1", criterion: "Describes the team routine", marks: null }],
    [{ criterion_id: "C1", status: "met", evidence_quote: '" every Friday "' }],
    text,
  );
  assert.equal(report.results[0].status, "unverified");
});

test("letters outside the basic plane still count as part of a word", () => {
  // 𐐷 (Deseret) is one letter stored as two UTF-16 units, so "word" is cut off inside "word𐐷"
  const text = "This is the end of a long word𐐷 that keeps going for a while.";
  assert.equal(findQuote(text, "the end of a long word").found, false);
  assert.equal(findQuote(text, "the end of a long word𐐷").found, true);
});

test("a quote can't stop before an accent or vowel sign that belongs to the letter", () => {
  // "café" with a separate combining accent, and Hindi "कि" (क + vowel sign ि)
  const french = "We met at the café near the library every Friday.";
  assert.equal(findQuote(french, "We met at the cafe").found, false);
  const hindi = "मुझे लगता है कि टीम ने अच्छा काम किया।";
  assert.equal(findQuote(hindi, "मुझे लगता है क").found, false);
  assert.equal(findQuote(hindi, "मुझे लगता है कि").found, true);
});

test("the minimum length is counted on what matched, not on the model's punctuation", () => {
  const text = "Our team met every Friday to plan the week ahead.";
  const report = checkResults(
    [{ id: "C1", criterion: "Describes the team routine", marks: null }],
    [{ criterion_id: "C1", status: "met", evidence_quote: "met every Friday ..." }],
    text,
  );
  assert.equal(report.results[0].status, "unverified");
});

test("an accented letter matches whether it was typed as one character or two", () => {
  const one = "We met at the caf\u00e9 near the library every Friday.";
  const two = "We met at the cafe\u0301 near the library every Friday.";
  for (const [text, quote] of [[one, two], [two, one]]) {
    const m = findQuote(text, quote);
    assert.equal(m.found, true);
    assert.equal(text.slice(m.start!, m.end!), text);
  }
  // the highlight covers the whole letter when the quote ends on it
  const m = findQuote(two, "met at the caf\u00e9");
  assert.equal(two.slice(m.start!, m.end!), "met at the cafe\u0301");
});

test("criteria that use the same sentence are flagged, and keep their marks", () => {
  const report = checkResults(
    criteria,
    [
      { criterion_id: "C1", status: "met", evidence_quote: "The schema work went well because" },
      { criterion_id: "C2", status: "partial", evidence_quote: "we agreed on the tables in the first week" },
      { criterion_id: "C3", status: "met", evidence_quote: "I learned that I should speak up earlier" },
    ],
    draft,
  );
  // 10 for C1, half of 20 for C2
  assert.deepEqual(report.shared, [{ ids: ["C1", "C2"], marks: 20 }]);
  assert.equal(report.coverage.percent, 75);
});

test("neighbouring sentences and rejected quotes aren't flagged as shared", () => {
  const report = checkResults(
    criteria,
    [
      { criterion_id: "C1", status: "met", evidence_quote: "Last semester four of us built a library app" },
      { criterion_id: "C2", status: "met", evidence_quote: "I handled the database schema while two teammates" },
      { criterion_id: "C3", status: "met", evidence_quote: "I handled the" },
    ],
    draft,
  );
  assert.deepEqual(report.shared, []);
});

test("what a paste adds doesn't hide a real sentence", () => {
  const found = (text: string, quote: string) => {
    const m = findQuote(text, quote);
    return m.found ? text.slice(m.start!, m.end!) : null;
  };
  // a word split by a PDF, with and without a hyphen of its own
  assert.equal(found("We docu-\nmented every single test.", "We documented every single test"), "We docu-\nmented every single test");
  assert.equal(found("It was a well-\nknown problem for us.", "a well-known problem for us"), "a well-\nknown problem for us");
  assert.equal(found("We tested **every single build** on _two phones_.", "We tested every single build on two phones"), "We tested **every single build** on _two phones");
  assert.equal(found("We did this:\n- wrote the tests first\n- ran them every day", "wrote the tests first ran them every day"), "wrote the tests first\n- ran them every day");
});

test("reading past paste marks never changes the words", () => {
  assert.equal(findQuote("We docu-\nmented every single test.", "We documented every test").found, false);
  assert.equal(findQuote("The area is 2*3 metres in total.", "The area is 23 metres in total").found, false);
  assert.equal(findQuote("We met pre-\nviously, not today.", "We met pre viously").found, false);
  assert.equal(findQuote("It rose by\n12. Then it fell again.", "It rose by Then it fell").found, false);
  // bullets and split words don't count towards the minimum length
  const report = checkResults(
    [{ id: "C1", criterion: "c", marks: null }],
    [{ criterion_id: "C1", status: "met", evidence_quote: "docu-\nmented\n- tests\n- daily" }],
    "We docu-\nmented\n- tests\n- daily\n",
  );
  assert.equal(report.results[0].status, "unverified");
});

test("a missing criterion shows the closest line, only if it's real, and still earns nothing", () => {
  const check = (evidence_quote?: unknown) =>
    checkResults([criteria[0]], [{ criterion_id: "C1", status: "missing", evidence_quote }], draft);
  const real = check("I learned that I should speak up earlier");
  assert.deepEqual(real.results[0].closest, { quote: "I learned that I should speak up earlier", paragraph: 3 });
  assert.equal(real.results[0].status, "missing");
  assert.equal(real.coverage.percent, 0);
  for (const bad of ["I wrote a full plan for next time", "speak up earlier", "", undefined, 7]) {
    assert.equal(check(bad).results[0].closest, undefined);
  }
});

test("a quote can't be cut inside a word or number, because that can flip what it says", () => {
  const cuts: [string, string][] = [
    ["We think the team can't finish the work on time.", "We think the team can"],
    ["We think the team can’t finish the work on time.", "We think the team can"],
    ["Only non-smokers were included in the study.", "smokers were included in the study"],
    ["Only non-smokers were included in the study.", "-smokers were included in the study"],
    ["Only non-\nsmokers were included in the study.", "smokers were included in the study"],
    ["The graph gave 9.6 metres per second squared.", "6 metres per second squared"],
    ["The survey reached a total of 1,500 people.", "The survey reached a total of 1"],
    ["The survey reached a total of 1,500 people.", "The survey reached a total of 1,"],
    ["The sample was cooled to -5 degrees at the start.", "5 degrees at the start"],
    ["The sample was cooled to −5 degrees at the start.", "5 degrees at the start"],
    ["Our sales went up by 20% in one year.", "Our sales went up by 20"],
    ["About 3/4 of students said they agree.", "4 of students said they agree"],
    ["It took between 5–10 minutes for each person.", "10 minutes for each person"],
  ];
  for (const [text, quote] of cuts) assert.equal(findQuote(text, quote).found, false, `${quote} | ${text}`);
});

test("whole quotes next to dashes, quote marks and numbers still match", () => {
  const fine: [string, string][] = [
    ["We think the team can't finish the work on time.", "the team can’t finish the work"],
    ["Only non-smokers were included in the study.", "non-smokers were included"],
    ["It took 5-10 minutes for each person.", "took 5–10 minutes for each"],
    ["The result was clear—five of us agreed on it.", "five of us agreed on it"],
    ["The result was clear – five of us agreed on it.", "five of us agreed on it"],
    ["She said 'we planned it early' and left.", "we planned it early"],
    ["The students' work was marked twice.", "work was marked twice"],
    ["The gradient was 9.6. Then we stopped the clock.", "The gradient was 9.6"],
    ["The gradient was 9.6. Then we stopped the clock.", "Then we stopped the clock"],
    ["Our sales went up by 20% in one year.", "sales went up by 20%"],
    ["It fell to -5 degrees at the start.", "fell to -5 degrees at"],
    ["1. We planned the tables first.\n2.We tested every build.", "We tested every build"],
    ["- 5 people joined the first call.", "5 people joined the first call"],
  ];
  for (const [text, quote] of fine) assert.equal(findQuote(text, quote).found, true, `${quote} | ${text}`);
});

test("a raised digit isn't the same number written flat", () => {
  assert.equal(findQuote("There were 10⁵ cells per dish.", "There were 105 cells per dish").found, false);
  assert.equal(findQuote("There were 10⁵ cells per dish.", "There were 10⁵ cells per dish").found, true);
  assert.equal(findQuote("We measured the CO₂ level each day.", "measured the CO2 level each day").found, true);
});

test("dashes alone aren't words, so they can't be evidence", () => {
  const [r] = checkResults(
    [{ id: "C1", criterion: "Explains the method", marks: 10 }],
    [{ criterion_id: "C1", status: "met", evidence_quote: "— — — —" }],
    "We planned it well. — — — — Then we tested it.",
  ).results;
  assert.equal(r.status, "unverified");
});

test("a broken answer gives no score instead of 0%", () => {
  const criteria = [
    { id: "C1", criterion: "Explains the method", marks: 10 },
    { id: "C2", criterion: "Names the tools", marks: 10 },
  ];
  assert.equal(checkResults(criteria, "not json", "We planned it well.").coverage.percent, null);
  const half = checkResults(criteria, [{ criterion_id: "C1", status: "met", evidence_quote: "We planned it all well" }], "We planned it all well.");
  assert.equal(half.coverage.percent, 50);
  assert.equal(half.coverage.counts.not_assessed, 1);
});

test("a quote can't leave out the word that turns it around, or cut a number", () => {
  const cut: [string, string][] = [
    ["We think the team can not finish the work.", "We think the team can"],
    ["We think the team can´t finish the work.", "We think the team can"],
    ["We never used a control group in the trial.", "used a control group in the trial"],
    ["The survey reached a total of 1 500 people.", "The survey reached a total of 1"],
    ["There were about 10^5 cells in each dish.", "There were about 10"],
    ["Our sales went up by 20\u00a0% in one year.", "Our sales went up by 20"],
    ["The backend was written in C++ by two of us.", "The backend was written in C"],
    ["The cache size is 2**10 entries in this build.", "The cache size is 210 entries"],
  ];
  for (const [text, quote] of cut) assert.equal(findQuote(text, quote).found, false, `${text} <= ${quote}`);
});

test("honest quotes with different spacing, quote marks or line breaks are found", () => {
  const same: [string, string][] = [
    ["We agreed on the tables in the first week.", "“We agreed on the tables in the first week.”"],
    ["We agreed on the tables in the first week.", "…agreed on the tables in the first…"],
    ["Deadlines slipped because nobody “owned” testing.", "Deadlines slipped because nobody 'owned' testing"],
    ["Sales rose by 20 % in one year.", "Sales rose by 20% in one year"],
    ["The result was clear—we all agreed on it.", "The result was clear -- we all agreed on it."],
    ["Phones reduce our sleep quality [1], which harms grades.", "Phones reduce our sleep quality, which harms grades"],
    ["The Covid-\n19 pandemic changed how we worked.", "The Covid-19 pandemic changed how we worked"],
  ];
  for (const [text, quote] of same) assert.equal(findQuote(text, quote).found, true, `${text} <= ${quote}`);
});

test("passages joined with an ellipsis count only when every piece is in the draft, in order", () => {
  const text = "We asked ten students in May. It rained a lot. We changed the login page after that.";
  const check = (evidence_quote: string) =>
    checkResults([{ id: "C1", criterion: "c", marks: 10 }], [{ criterion_id: "C1", status: "met", evidence_quote }], text).results[0];
  const joined = check("We asked ten students in May ... We changed the login page after that.");
  assert.equal(joined.status, "met");
  assert.equal(joined.quote, "We changed the login page after that.");
  assert.match(joined.note!, /joined several passages/);
  for (const bad of [
    "We changed the login page after that ... We asked ten students in May",
    "We asked ten students in May ... We changed nothing at all after that",
    "We asked ten students in May ... after that",
  ]) assert.equal(check(bad).status, "unverified", bad);
});

test("long runs of spaces and dashes don't slow the search down", () => {
  const start = performance.now();
  for (const piece of [" ", " -", "- ", "[1 ", "20 "]) findQuote(`We started. ${piece.repeat(Math.floor(50_000 / piece.length))} We ended.`, "a line that nobody wrote");
  assert.ok(performance.now() - start < 1500);
});

test("a short title counts only for a title criterion, on its own line near the top", () => {
  const essay = "Food as Change\n\nFood brings people together. My family cooks every Sunday, and Food as Change is what we call it.\n\nResults\n\nWe ate well.";
  const status = (criterion: string, quote: string, draft = essay) =>
    checkResults([{ id: "C1", criterion, marks: 5 }], [{ criterion_id: "C1", status: "met", evidence_quote: quote }], draft).results[0].status;
  assert.equal(status("Has a creative title", "Food as Change"), "met");
  assert.equal(status("Has a creative title", "Food as Change", "# " + essay), "met");
  assert.equal(status("Has a creative title", "Food as Change", "Sam Lee\nTitle: " + essay), "met");
  assert.equal(status("Has a clear conclusion", "Food as Change"), "unverified");
  assert.equal(status("Has a creative title", "Food brings people"), "unverified", "part of a sentence isn't a title");
  assert.equal(status("Has a creative title", "Food as", essay), "unverified", "half a title isn't one");
  assert.equal(status("Has a creative title", "Results", "x ".repeat(200) + "\n" + essay), "unverified", "too far down");
  assert.equal(status("Has a creative title", "Food for Change"), "unverified", "not in the draft");
});

test("a long run of spaces doesn't slow the matcher down", () => {
  const started = performance.now();
  for (const run of [" ", "\n", "'", "."]) findQuote("Some words that are really in this draft.", `x${run.repeat(50_000)}x`);
  assert.ok(performance.now() - started < 2_000);
  assert.equal(findQuote("We shipped it on Friday.", `  "We shipped it"${" ".repeat(9)}`).found, true);
});

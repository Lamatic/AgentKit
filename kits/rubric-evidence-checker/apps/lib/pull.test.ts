import { test } from "node:test";
import assert from "node:assert/strict";
import { judgePull, onOriginal, removeLine, wasPulled } from "./pull.ts";
import { sentenceRanges } from "./sentences.ts";
import { checkResults, type CheckedResult } from "./verify.ts";

const draft = `We built a library app. I wrote the schema with Dr. Rao, and it went well. Testing went badly.

Next time I will book a test day in week two.`;

const lines = (text: string) => sentenceRanges(text).map((r) => text.slice(r.start, r.end));

const result = (status: CheckedResult["status"], quote = ""): CheckedResult => {
  const [r] = onOriginal(
    checkResults([{ id: "C1", criterion: "c", marks: 10 }], [{ criterion_id: "C1", status, evidence_quote: quote }], draft).results,
    draft,
  );
  return r;
};

test("sentences are split without breaking on abbreviations, initials or wrapped lines", () => {
  assert.deepEqual(lines(draft), [
    "We built a library app.",
    "I wrote the schema with Dr. Rao, and it went well.",
    "Testing went badly.",
    "Next time I will book a test day in week two.",
  ]);
  assert.deepEqual(lines("J. Smith agreed. We used tools, e.g. Trello."), ["J. Smith agreed.", "We used tools, e.g. Trello."]);
  assert.deepEqual(lines("This sentence was\nwrapped by a PDF. Next one."), ["This sentence was\nwrapped by a PDF.", "Next one."]);
  assert.deepEqual(lines("A heading\n\nthen a paragraph."), ["A heading", "then a paragraph."]);
  assert.equal(lines("Sleep gets shorter when phones are used in bed, says a study by\nSmith that followed 900 students.").length, 1);
  assert.deepEqual(lines("What we did\nWe tested it."), ["What we did", "We tested it."]);
});

test("pulling a quote removes its whole sentence and nothing else", () => {
  const p = removeLine(draft, "the schema with Dr. Rao")!;
  assert.equal(p.draft, draft.replace("I wrote the schema with Dr. Rao, and it went well. ", ""));
  assert.equal(draft.slice(p.removed[0].start, p.removed[0].end), "I wrote the schema with Dr. Rao, and it went well.");
});

test("a sentence that appears twice is removed both times", () => {
  const p = removeLine("We met every Friday. It helped. We met every Friday.", "We met every Friday")!;
  assert.equal(p.removed.length, 2);
  assert.equal(p.draft.trim(), "It helped.");
});

test("a quote that isn't in the draft can't be pulled", () => {
  assert.equal(removeLine(draft, "We used Tuckman's model"), null);
  assert.equal(removeLine(draft, ""), null);
});

test("the verdict compares the check before and after", () => {
  const other = "Next time I will book a test day";
  assert.equal(judgePull("met", result("missing")), "rests");
  assert.equal(judgePull("partial", result("missing")), "rests");
  assert.equal(judgePull("met", result("partial", other)), "weaker");
  assert.equal(judgePull("met", result("met", other)), "holds");
  assert.equal(judgePull("partial", result("met", other)), "holds");
});

test("a made-up or missing answer in the second check is unclear, never a pass", () => {
  assert.equal(judgePull("met", result("met", "a sentence that was never written")), "unclear");
  assert.equal(judgePull("met", undefined), "unclear");
  // real in the shortened draft, but only because two sentences now touch
  const pulled = removeLine(draft, "I wrote the schema")!.draft;
  const joined = checkResults(
    [{ id: "C1", criterion: "c", marks: 10 }],
    [{ criterion_id: "C1", status: "met", evidence_quote: "We built a library app. Testing went badly." }],
    pulled,
  ).results;
  assert.equal(joined[0].status, "met");
  assert.equal(judgePull("met", onOriginal(joined, draft)[0]), "unclear");
});

test("a pull only speaks for criteria whose evidence was all inside the removed line", () => {
  const { removed } = removeLine(draft, "We built a library app")!;
  assert.equal(wasPulled(result("met", "We built a library app"), removed), true);
  assert.equal(wasPulled(result("met", "We built a library app. I wrote the schema"), removed), false);
  assert.equal(wasPulled(result("met", "Testing went badly. Next time I will"), removed), false);
  assert.equal(wasPulled(result("missing"), removed), false);
});

test("pulling one bullet leaves the others, however long they are", () => {
  const list = `What we did:
- We agreed on the database tables with the whole team in week one
- We tested every build on two phones before the final demo day
- We asked ten students from another class for written feedback`;
  const pulled = removeLine(list, "tested every build on two phones")!;
  assert.equal(pulled.removed.length, 1);
  assert.match(pulled.draft, /agreed on the database tables/);
  assert.match(pulled.draft, /asked ten students/);
  assert.deepEqual(lines("1. We planned it first\n2. We tested it daily"), ["1. We planned it first", "2. We tested it daily"]);
});

test("a full stop after etc., no. or a letter can end a sentence", () => {
  assert.equal(lines("We used Slack, etc. The team met every Friday.").length, 2);
  assert.equal(lines("The answer was no. We changed the plan.").length, 2);
  assert.equal(lines("We solved for x. The answer matched.").length, 2);
  assert.equal(lines("We used Slack, etc. and met on Fridays. See fig. 3 for it.").length, 2);
});

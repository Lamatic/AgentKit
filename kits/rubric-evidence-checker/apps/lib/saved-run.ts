/**
 * Real answers from the flow for the built-in example, saved so the demo still works when the AI
 * service is down, the daily limit is used up, or the keys aren't set up yet. They're only used for
 * the exact example text, they're always labelled in the app, and they go through the same quote
 * check as a live answer. Reasons are left out of the pull answers because the app doesn't show them.
 */

import { removeLine } from "./pull.ts";
import { parseRubric } from "./rubric.ts";
import { SAMPLE_BRIEF, SAMPLE_DRAFT, SAMPLE_RUBRIC } from "./sample.ts";

export const SAVED_ON = "23 December 2026";

type Raw = { summary?: string; results: Array<Record<string, string>>; top_priorities?: string[] };

const opening =
  "This semester four of us built a library management app for our database course. I was responsible for the database schema and the SQL queries, while two teammates built the Tkinter interface and one handled testing and the report.";
const feelings =
  "At the start I felt confident, because I enjoy database design. Halfway through, when our first demo crashed in front of the lab instructor, I felt embarrassed and a bit frustrated with the team.";
const evaluation =
  "Looking back, the schema work went well because we agreed on the tables in the first week and never had to change them. What went badly was communication. Our deadlines slipped because nobody checked that the interface and the queries used the same column names, so small mismatches kept breaking the app.";
const lesson = "The project taught me that agreeing early on shared details saves a lot of time later.";
const plan = "Next time I want our team to work better together.";
const topic = "This semester four of us built a library management app for our database course.";
const role =
  "I was responsible for the database schema and the SQL queries, while two teammates built the Tkinter interface and one handled testing and the report.";
const confident = "At the start I felt confident, because I enjoy database design.";
const crash =
  "Halfway through, when our first demo crashed in front of the lab instructor, I felt embarrassed and a bit frustrated with the team.";
const wentWell = "Looking back, the schema work went well because we agreed on the tables in the first week and never had to change them.";

const FULL: Raw = {
  summary:
    "The draft covers description, feelings, evaluation, and structure well, but it completely misses any link to course readings and keeps the action plan too vague. The student should integrate a course concept and detail specific steps for future teamwork.",
  results: [
    { criterion_id: "C1", status: "met", evidence_quote: opening, reasoning: "The draft clearly describes the situation, who was involved, and the student's specific role.", next_step: "None needed." },
    { criterion_id: "C2", status: "met", evidence_quote: feelings, reasoning: "The draft explicitly explains the student's feelings and thoughts during the project.", next_step: "None needed." },
    { criterion_id: "C3", status: "met", evidence_quote: evaluation, reasoning: "The draft evaluates what went well and what went badly and provides clear reasons for both.", next_step: "None needed." },
    { criterion_id: "C4", status: "missing", evidence_quote: plan, reasoning: "The draft discusses teamwork and communication, but it does not link the experience to any course reading or academic concept.", next_step: "Add a specific reference and connection to at least one theory or idea from the course reading list." },
    { criterion_id: "C5", status: "partial", evidence_quote: plan, reasoning: "The draft mentions a general desire to improve teamwork, but it lacks a specific and detailed action plan for next time.", next_step: "Expand the closing plan into concrete, specific action steps rather than a general wish to work better together." },
    { criterion_id: "C6", status: "met", evidence_quote: topic, reasoning: "The draft uses clear paragraphs with correct grammar, though it is currently quite short overall.", next_step: "Expand the draft to reach closer to the requested word count while maintaining the clear paragraph structure." },
  ],
  top_priorities: ["C4", "C5"],
};

const verdicts = (...rows: Array<[string, string]>): Raw => ({
  results: rows.map(([status, evidence_quote], i) => ({ criterion_id: `C${i + 1}`, status, evidence_quote })),
});

/** What the flow answered after each quoted passage was taken out. */
const PULLS: Array<[string, Raw]> = [
  [opening, verdicts(["partial", crash], ["partial", confident], ["met", wentWell], ["missing", lesson], ["partial", plan], ["met", wentWell])],
  [feelings, verdicts(["met", opening], ["missing", topic], ["met", evaluation], ["missing", lesson], ["partial", plan], ["met", opening])],
  [evaluation, verdicts(["met", opening], ["met", feelings], ["partial", lesson], ["missing", ""], ["partial", plan], ["met", topic])],
  [plan, verdicts(["met", opening], ["met", feelings], ["met", evaluation], ["missing", lesson], ["missing", lesson], ["partial", opening])],
  [topic, verdicts(["partial", role], ["met", feelings], ["met", evaluation], ["missing", plan], ["partial", plan], ["met", role])],
];

/** The saved answer for this exact payload, or null if it isn't the example. */
export function savedAnswer(payload: { criteria: string; brief: string; draft: string }): Record<string, unknown> | null {
  const rubric = parseRubric(SAMPLE_RUBRIC);
  if (!rubric.ok || payload.brief !== SAMPLE_BRIEF || payload.criteria !== JSON.stringify(rubric.criteria)) return null;
  if (payload.draft === SAMPLE_DRAFT) return FULL;
  return PULLS.find(([line]) => removeLine(SAMPLE_DRAFT, line)?.draft === payload.draft)?.[1] ?? null;
}

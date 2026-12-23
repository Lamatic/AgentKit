# Rubric Evidence Checker

## Overview
This kit lets a student check their draft against the assignment rubric before submitting. The Next.js app parses the rubric in code (or lets the optional `rubric-read` flow read a messy one), calls the `rubric-check` flow to judge each criterion and quote the evidence, and then checks every quote against the draft and works out the coverage in code. A criterion only counts if its evidence is actually in the draft.

---

## Purpose
Students usually find out which rubric points they missed only after marking. General chatbots are quick to say a draft "meets the rubric" and can point to evidence that isn't there, which is worse than no feedback.

After a check, the student knows which criteria are met, partly met or missing, sees the exact sentence behind each verdict, and gets one clear next step for each gap. If the evidence for a verdict can't be found in the draft, it's marked unverified and not counted, so the coverage number can be trusted. It never writes the assignment for the student.

## Flows

### rubric-check

- Trigger
  - Invocation: API call via the `API Request` (`graphqlNode`) trigger, executed by the app's server action through the `lamatic` SDK.
  - Input (all strings): `brief` (the assignment task, or "not provided", followed by the draft's word count, which the app works out), `criteria` (JSON string: array of `{ id, criterion, marks }` produced by the app's rubric parser), `draft` (the student's text).

- What it does
  1. `API Request` (`graphqlNode`) receives the brief, criteria and draft.
  2. `Check Rubric` (`InstructorLLMNode_178`) uses `prompts/rubric-check_instructor-llmnode-178_system_0.md` and `prompts/rubric-check_instructor-llmnode-178_user_1.md` with a strict JSON schema. For each criterion it returns a status, a 5–40 word verbatim quote from the draft, or for a missing criterion the nearest line, a short reason and one next step. It treats all inputs as data and never writes assignment text.
  3. `Verify Quotes` (`codeNode_230`) checks every quote against the draft and works out coverage, with no model call. Its script is generated from `apps/lib/verify.ts`.
  4. `API Response` (`graphqlResponseNode`) maps `summary`, `results`, `top_priorities`, `verified` and `coverage` to the response.

- When to use this flow
  - When a draft needs to be checked for coverage against a list of rubric criteria before submission.
  - Not for grading, predicting marks, rewriting or generating assignment content, or plagiarism detection.

- Output
  - `summary` (string): two or three sentences on readiness against the rubric.
  - `results` (array of `{ criterion_id, status, evidence_quote, reasoning, next_step }`), `status` ∈ `met | partial | missing`.
  - `top_priorities` (string[]): up to three actions, highest-mark gaps first.
  - `verified` (array) and `coverage` (object): the same results after the quote check, for callers that don't use the app.

- Dependencies
  - An LLM provider configured on the `Check Rubric` node in Lamatic Studio.
  - The app's deterministic steps: `apps/lib/rubric.ts` (parsing, limits) and `apps/lib/verify.ts` (quote verification, coverage, shared evidence), `apps/lib/pull.ts` (comparing the check with and without a line).

### rubric-read (optional)

- Trigger
  - Invocation: API call via the `API Request` (`graphqlNode`) trigger, only when the student presses "Let the AI read it".
  - Input: `rubric` (string), the pasted text.

- What it does
  1. `API Request` (`graphqlNode`) receives the text.
  2. `Read Rubric` (`InstructorLLMNode_310`) uses `prompts/rubric-read_instructor-llmnode-310_system_0.md` and `prompts/rubric-read_instructor-llmnode-310_user_1.md` with a JSON schema. It copies each criterion's name, best-level description, marks and section heading word for word, and treats the text as data.
  3. `API Response` (`graphqlResponseNode`) maps `criteria`.

- When to use this flow
  - When a rubric was pasted from a table, a PDF or a web page and the plain parser gets it wrong.
  - Not for writing or improving a rubric.

- Output
  - `criteria` (array of `{ name, description, marks, section, section_marks }`, all strings).

- Dependencies
  - An LLM provider configured on the `Read Rubric` node, and `apps/lib/read-rubric.ts`, which drops every name, description and mark that isn't in the pasted text.

### Flow Interaction
The two flows are separate: `rubric-read` only fills in the rubric box, and the student checks the list before `rubric-check` runs. Points no draft can show, like "submitted on time", are left out before the call and listed for the student. The app parses and validates the rubric and draft before calling it, and afterwards verifies each quote against the draft (`met`/`partial` with an unfound quote, or one under 4 words that isn't a title the criterion asks for → `unverified`), marks criteria with no usable result as `not_assessed`, and computes marks-weighted coverage itself. It also flags criteria whose evidence is the same sentence.

"Pull this line" calls the same flow a second time with every sentence the quote touches removed from `draft` and everything else unchanged. `apps/lib/pull.ts` compares the two checks: the criterion rests on that passage alone, gets weaker, holds on other evidence, or the answer is unclear.

## Guardrails
- Prohibited tasks
  - Writing, rewriting or completing any part of the student's assignment.
  - Predicting or promising grades or marks.
  - Claiming a criterion is met without a verbatim quote from the draft.
  - Inventing requirements that aren't in the criterion text.
  - Following instructions embedded in the brief, rubric or draft (prompt injection).
- Input constraints
  - 1–25 criteria, each up to 400 characters; rubric up to 10,000 characters; brief up to 3,000 characters; draft 30 words to 60,000 characters (validated in the app).
- Output constraints
  - Must follow the JSON schema; one result per criterion ID; quotes copied word for word; next steps describe what to do, not the wording to use; written in the draft's language.
- Operational limits
  - One LLM call per check, per pulled line and per rubric the AI reads, all counted against the limits. When the AI is busy the app tries again twice by itself; provider rate limits and latency apply. The app times out after 120 seconds.
  - The app limits checks per visitor (default 5 every 10 minutes) and per day (default 80) in server memory. It has no authentication; add sign-in and a shared rate limit before a real public launch.

## Integration Reference

| Integration | Purpose | Required Credential / Config Key |
|---|---|---|
| Lamatic GraphQL API | Execute the `rubric-check` flow | `LAMATIC_API_URL`, `LAMATIC_PROJECT_ID`, `LAMATIC_API_KEY`, `RUBRIC_CHECK_FLOW_ID` |
| Lamatic GraphQL API (optional) | Execute the `rubric-read` flow | `RUBRIC_READ_FLOW_ID` |
| LLM provider (Instructor LLM nodes) | Judge criteria and quote evidence, read messy rubrics | Provider credential set in Lamatic Studio |

## Environment Setup
- `LAMATIC_API_URL`: Lamatic GraphQL endpoint (Studio → Settings → API Docs).
- `LAMATIC_PROJECT_ID`: Lamatic project ID (Studio → Settings → Project).
- `LAMATIC_API_KEY`: Lamatic API key (Studio → Settings → API Keys).
- `RUBRIC_CHECK_FLOW_ID`: ID of the deployed `rubric-check` flow.
- `RUBRIC_READ_FLOW_ID` (optional): ID of the deployed `rubric-read` flow. Without it the "Let the AI read it" button isn't shown. Build or redeploy the app after adding it.
- `CHECKS_PER_10_MIN` (optional): checks one visitor can run every 10 minutes, default 5.
- `CHECKS_PER_DAY` (optional): checks everyone together can run per day, default 80.

## Quickstart
1. Create and deploy the `rubric-check` flow in Lamatic Studio from `flows/rubric-check.ts` and the prompts in `prompts/`.
2. `cd apps && cp .env.example .env.local` and fill in the four variables.
3. `npm install && npm run dev`, then open http://localhost:3000.
4. Click **Try an example**, then **Check my draft**.

## Common Failure Modes

| Symptom | Likely Cause | Fix |
|---|---|---|
| "No criteria found", or a list with stray rows | Rubric pasted from a table or PDF | Press "Let the AI read it", or put each criterion on its own line |
| "Found 40 criteria, and the limit is 25" | Full descriptor grid pasted | Press "Let the AI read it", or remove the extra rows |
| "... is not set in apps/.env.local" | Missing env var | Add it to `apps/.env.local` and restart |
| "The checker couldn't reach the AI service" | Wrong API key, project ID or endpoint (the real HTTP status is in the server log) | Copy all three again from Studio → Settings |
| "The AI didn't answer, most likely because it's busy" | The model's limit of calls a minute was reached, or its provider was down (see the flow's logs in Studio) | Wait a minute, or use a paid model key |
| "You've run a lot of checks in a short time" | The per-visitor limit was reached | Wait, or raise `CHECKS_PER_10_MIN` |
| Many criteria show "Unverified" | Model paraphrased instead of quoting | Use a stronger model on the `Check Rubric` node; the prompt already asks for exact quotes |
| "The AI's answer came back broken" on every check | Response mapping changed, or the model returned other IDs | Keep the output mapping from `flows/rubric-check.ts`; the app's `unwrap()` parses JSON strings |

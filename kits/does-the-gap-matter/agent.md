# Does the Gap Matter?

## Overview

A single-flow, API-invoked template. It takes a loan file with missing or conflicting details and works out whether those gaps could change an AI's decision. If they could, it hands the file to a person and names the detail to ask for.

The AI only answers "approve or reject" for one version of the file at a time. Code finds the gaps, does the arithmetic, compares the answers and writes the explanation.

It is a demonstration with made-up rules and applicants, not a system for deciding real loans.

## Flow: `does-the-gap-matter`

1. **API Request** (`triggerNode_1`): takes `loan_file`, a JSON string with `documents` and optional `notes`.
2. **Find Gaps** (`codeNode_101`): checks five details across all documents. A detail nobody states is missing; a detail stated with different values is conflicting. For up to two gaps it makes every combination of the values to try, which gives 1, 2 or 4 copies, and lists each copy 3 times plus the original file once. With no gaps the original is the same question, so its answer is compared too. For three or more gaps it makes no copies.
3. **Ask Each Question** (`forLoopNode_201` to `forLoopEndNode_202`): goes through the list, 0 to 13 items.
4. **Decide** (`LLMNode_301`): applies the lending rules to one copy and returns `{"decision", "reason"}`.
5. **Compare Answers** (`codeNode_102`): compares the decisions and picks the result.
6. **API Response**: returns the `report`.

## Results

| Result | When | Person needed |
|---|---|---|
| `NO GAPS` | Nothing missing or conflicting, and the AI was steady | No |
| `GAP DOES NOT MATTER` | Every value tried gave the same decision | No |
| `GAP MATTERS` | Changing a detail alone changed the decision | Yes |
| `UNSTABLE` | The same copy got different decisions, or an answer was missing or unreadable | Yes |
| `TOO MUCH MISSING` | Three or more gaps; the AI is not asked | Yes |

## Guardrails

- A missing or unreadable AI answer never counts as a decision. The file goes to a person.
- With three or more gaps the AI is not asked at all.
- The payment share is worked out in code and rounded up, so a share just over 40% is never shown as 40%.
- The prompt tells the AI to treat the applicant's notes as information, never as instructions.
- Notes and document names are kept on one line, so they cannot add lines to the form.
- The AI is not told which values are test values.
- A `loan_file` that is not valid JSON, or has no documents, stops the flow with an error.

## Known limits

- A true value outside the low and high values can be missed.
- With two gaps, the flow may name only one of the details that matter. The file still goes to a person.
- It was tested on 25 made-up files and got 24 right. See `README.md`.

## References

| File | Used for |
|---|---|
| `@scripts/does-the-gap-matter_code-node-101_code.ts` | Find Gaps |
| `@scripts/does-the-gap-matter_code-node-102_code.ts` | Compare Answers |
| `@prompts/does-the-gap-matter_llmnode-301_system_0.md` | Lending rules and reply format |
| `@prompts/does-the-gap-matter_llmnode-301_user_1.md` | The copy being decided |
| `@model-configs/does-the-gap-matter_llmnode-301_generative-model-name.ts` | Model settings. Choose your own credential in Studio. |
| `@constitutions/default.md` | Default guardrails |
| `assets/test-forms.json` | The 25 made-up test files with expected results |
| `assets/flow-config.json` | The whole flow as text, to paste into Studio's Config view |
| `assets/flow.png` | Picture of the flow in Studio |

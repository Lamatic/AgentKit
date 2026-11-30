# Flow Doctor

## Overview

Flow Doctor checks a Lamatic flow for the mistakes that do not crash: a reference to a step that no longer exists, a reference written in code syntax where template syntax is needed, a branch with no branches behind its drawn paths, a placeholder credential, a retired model. These let every step report success while the flow returns empty or wrong output. Flow Doctor finds them in the exported flow before it ships, then runs test cases and checks the actual answers.

## Agent Identity

- A careful reviewer of Lamatic flows, not a rewriter: it reports, with evidence, and leaves the fix to the builder.
- Deterministic: every check is a plain rule over the flow's structure or output. No model is involved, so the same flow always gets the same report.
- Runs as two code-only Lamatic flows, so it needs no model provider key.

## Flows

| Flow | Input | Output |
|---|---|---|
| `flow-doctor-audit` | `flow`: the exported flow file text, or a JSON envelope `{ flow, resources, files }` (also accepted as base64) | `{ status, flow, summary, findings[], problems[] }` |
| `flow-doctor-check` | `request`: `{ name, actual, expect[] }` where each expectation is `{ path, match, value, tolerance? }` | `{ status, summary, verdicts[], leaks[] }` |

`status` is `pass`, `fail`, or `unreadable`. Each finding is `{ rule, title, severity, where, found, fix }`.

## Checks

| Rule | Severity | What it catches |
|---|---|---|
| FD-REF-1 | error | `workflow.step.output.x` outside a code node, where it is passed through as literal text |
| FD-REF-2 | error | a reference to a step id that is not in the flow; it resolves to an empty string at run time. A reference by display name instead of id does the same |
| FD-REF-3 | warning | suspicious forms such as `$workflow.` or `<workflow.` |
| FD-FILE-1 | error | an `@prompts/`, `@scripts/`, `@model-configs/` … path with no file (needs the file list) |
| FD-BR-1 | error | a branch or condition step with zero configured branches but drawn connections |
| FD-EDGE-1 | error | a connection whose source or target step does not exist |
| FD-EDGE-2 | warning | a step with no path from the trigger |
| FD-CRED-1 | warning | a placeholder credential value |
| FD-MODEL-1 | warning | a model the provider has retired |
| FD-RUN-1 | error | a response field that holds a variable path instead of data |
| FD-RUN-2 | error | actual output does not match the expectation (exact, numeric with tolerance, contains, regex, exists) |

## Limits

- Reads exported flows (Studio → ⋮ → Export). It does not fetch a flow from a project by ID.
- The missing-file check runs only when the kit's file list is supplied (the app and `bench/scan-kits.mjs` supply it).
- The retired-model list is conservative and dated; a model missing from it is not proof the model is current.
- It cannot see inside a step's runtime behavior beyond the flow's final response.

## Guardrails

See `constitutions/default.md`: evidence for every finding, never PASS without a check, read-only, no secrets echoed.

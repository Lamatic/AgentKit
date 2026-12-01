# Flow Doctor

**Catch the flow bugs that still test green.**

A flow can pass every step test and still return nothing useful. A prompt points at a step that was renamed, so it receives an empty string. A response mapping uses code syntax, so the caller gets the literal text `workflow.codeNode_1.output.word_count` instead of `11`. A branch was drawn on the canvas but never configured. None of these crash, so nothing turns red.

Flow Doctor reads your exported flow, finds those mistakes, and tells you the exact fix. Then it runs your test cases and checks the actual answers, not just whether the run finished.

```
✗ FD-REF-2  @prompts/summarize_user.md
   Found: Markdown Content: {{scraperNode_3.output.markdown}}
   Fix:   No step with id "scraperNode_3" in this flow, so this becomes an empty string at
          run time while the run still reports success. Did you mean "scraperNode_7"?
```

## How it works

```
exported flow (.ts) ──► flow-doctor-audit (code-only flow) ──► findings
flow ID + test cases ──► your flow, once per test ──► flow-doctor-check (code-only flow) ──► verdicts
                                                         └──────────► one report: PASS / FAIL, evidence, fix
```

- **Deterministic.** Every check is a plain rule. No model, no model key, same report every time.
- **Two code-only Lamatic flows** do the work; the Next.js app only collects input and shows the report.
- **Tested the way it runs.** The offline tests read the flow files and run each code step in order, exactly as Lamatic does. The same report came back from Lamatic Studio, field for field.

What it checks: see the table in [agent.md](./agent.md#checks).

## How it relates to other kits

FlowBench and LLM Eval Harness ask "are the answers good?" Flow Doctor asks "is the flow wired so it can give an answer at all?" Run Flow Doctor first; a flow that passes it is worth benchmarking.

## Setup

1. In Lamatic Studio, import `flows/flow-doctor-audit.ts` and `flows/flow-doctor-check.ts`, and deploy both.
2. Copy the API values and both flow IDs:
   ```bash
   cd kits/flow-doctor/apps
   cp .env.example .env.local   # fill in the values
   npm install
   npm run dev
   ```
3. Open http://localhost:3000, paste an exported flow (Studio → ⋮ → Export), optionally add a flow ID and test cases, and press **Run checks**.

## Test cases

Each test is an input plus one or more expectations on the response:

```json
{
  "input": { "survey_response": "I love the new survey tool but the export is slow." },
  "expect": [
    { "path": "word_count", "match": "numeric", "value": 11 },
    { "path": "char_count", "match": "numeric", "value": 50 }
  ]
}
```

`match` is `exact`, `numeric` (with optional `tolerance`), `contains`, `regex`, or `exists`. Any response field that comes back as a variable path instead of data fails automatically.

Tests can also run on their own: enter just the flow ID and test cases, with no flow uploaded, and the report marks the wiring "not checked".

## Run it offline

No install needed for the checks themselves (Node 18+):

```bash
cd kits/flow-doctor
node --test "tests/*.test.mjs"     # run the test suite
node bench/scan-kits.mjs           # audit every kit in this repo, print totals
```

## Files

| Path | What it is |
|---|---|
| `flows/` | the two Lamatic flows (exported from Studio) |
| `scripts/flow-doctor-audit_code-node-{620,874,940}_code.ts` | the static checks: the three code steps of `flow-doctor-audit` (parse → references → structure; Lamatic caps a code step at ~10 KB) |
| `scripts/flow-doctor-check_code-node-688_code.ts` | the runtime checks (code step of `flow-doctor-check`) |
| `tests/` | offline tests and broken/fixed example flows |
| `bench/scan-kits.mjs` | audit a whole AgentKit checkout |
| `apps/` | the Next.js app |

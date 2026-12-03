# Flow Doctor — App

Next.js front end for the **Flow Doctor** kit. It sends an exported flow to the `flow-doctor-audit`
flow, optionally runs your test cases through your own deployed flow and the `flow-doctor-check`
flow, and shows one PASS/FAIL report with the fix for each problem.

See the [kit README](../README.md) for the full overview.

## Run locally

```bash
cp .env.example .env.local   # fill in flow IDs + Lamatic credentials
npm install
npm run dev                  # http://localhost:3000
```

## Environment variables

| Variable | Source |
|----------|--------|
| `FLOW_DOCTOR_AUDIT` | Deployed `flow-doctor-audit` flow ID (Lamatic Studio) |
| `FLOW_DOCTOR_CHECK` | Deployed `flow-doctor-check` flow ID |
| `LAMATIC_API_URL` | Studio → Settings / API |
| `LAMATIC_PROJECT_ID` | Studio → Project settings |
| `LAMATIC_API_KEY` | Studio → API Keys |

Tests call the flow you are checking with the same API key, so that flow must be deployed in the same project.
With a flow ID and test cases but no uploaded flow, only the tests run and the report marks the wiring "not checked".

## Structure

- `app/page.tsx` (`/`): landing page with the problem, a live tour of the app, and "Try it"
- `app/app/page.tsx` (`/app`): the tool; `/app?example=broken` loads and runs the broken example
- `app/how/page.tsx` (`/how`): how it's built: the two checks, the rules, shipping, limits
- `components/fix-list/` + `lib/fix-plan.ts`: the report as a numbered fix list (what failed · where · do this)
- `actions/orchestrate.ts` — server action: audit flow, then per-test target flow → check flow
- `lib/envelope.ts` — turns an uploaded export folder into the audit input
- `lib/examples.ts` — bundled broken/fixed example (generated from `../tests/fixtures`)
- `lib/eval.ts` — output parsing, overall verdict, Markdown report
- `lib/lamatic-client.ts` — Lamatic SDK client from env

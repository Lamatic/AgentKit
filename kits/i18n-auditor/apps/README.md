# i18n Auditor — app

Next.js app for the `i18n-auditor` AgentKit kit. See the [kit README](../README.md) for the full setup.

```bash
cp .env.example .env.local   # add Lamatic credentials + TRANSLATION_REVIEW_FLOW_ID
npm install
npm run dev                  # http://localhost:3000
npm test                     # unit tests (Node 22.6+)
```

- `actions/orchestrate.ts` — server action: parse → code checks → Lamatic flow → verify.
- `lib/parse.ts` — JSON / `.strings` / `.properties` parser.
- `lib/tokens.ts` — ICU parser and placeholder/tag extraction.
- `lib/checks.ts` — deterministic checks, plural rules and glossary.
- `lib/verify.ts` — batch selection and verification of the AI's issues and suggestions.
- `lib/report.ts` — result types and Markdown export.
- `lib/lamatic-client.ts` — minimal GraphQL `executeWorkflow` client.

# i18n Auditor

## Overview
This AgentKit kit audits a translated locale file against its source before release. A Next.js app parses both files and runs deterministic checks for everything that breaks at runtime (keys, placeholders, markup, ICU syntax, the plural forms the target locale needs, length, whitespace, glossary). It then calls a single Lamatic flow, `translation-review`, for the judgments that need a bilingual reader (meaning, omissions, terminology, tone, grammar, fluency), and verifies the flow's output in code before showing it.

---

## Purpose
Translated UI strings are usually merged on trust, and the same bugs keep shipping: renamed or dropped placeholders, broken tags, reordered printf arguments, plural blocks that only have the English `one/other` forms, missing keys, and translations that say something different from the source. Linters catch part of the structural problems and none of the meaning problems; general-purpose chat assistants invent problems and rewrite strings in ways that break the build.

After this agent runs, the team has one report per locale: exact, reproducible errors and warnings from code, plus a short list of language issues with drop-in fixes that are guaranteed to keep every placeholder and tag of the source. The report can be pasted into a pull request or a translation vendor ticket.

## Flows

### translation-review

- Trigger
  - Invocation: API call via the `API Request` (`graphqlNode`) trigger, executed by the app's server action through Lamatic's GraphQL `executeWorkflow`.
  - Input (all strings): `source_locale`, `target_locale`, `product_context` (or "not provided"), `glossary` (one "term => translation" per line, bare term = do not translate, or "none"), `entries` (JSON string: array of `{ key, source, target }`, at most 60).

- What it does
  1. `API Request` (`graphqlNode`) receives the batch.
  2. `Review Translations` (`InstructorLLMNode_512`) uses `prompts/translation-review_instructor-llmnode-512_system_0.md` and `prompts/translation-review_instructor-llmnode-512_user_1.md` with a strict JSON schema. The prompt limits it to seven categories and requires suggestions to copy every placeholder and tag from the source.
  3. `API Response` (`graphqlResponseNode`) maps `summary` and `issues` to the response.

- When to use this flow
  - When translated strings have already passed through structural checks and need a language review.
  - Not for checking placeholders, markup, plural categories or missing keys (code does that), and not for translating untranslated strings from scratch.

- Output
  - `summary` (string): overall quality and the most important fix.
  - `issues` (array of `{ key, category, severity, explanation, suggestion }`), where `category` is one of meaning, omission, addition, terminology, tone, grammar, fluency and `severity` is major or minor.

- Dependencies
  - An LLM provider credential configured on the `Review Translations` node in Lamatic Studio.

### Flow Interaction
Single flow. The app parses files and runs all deterministic checks first (`apps/lib/checks.ts`), sends only present, non-empty, actually translated pairs (`selectBatch` in `apps/lib/verify.ts`), and verifies the response with `verifyAiIssues`: unknown keys and code-owned categories are discarded, and suggestions that would change the source's placeholders or tags are withheld. If the flow is not configured or fails, the code checks are still shown.

## Guardrails
- Prohibited tasks
  - Reporting or changing placeholders, markup, ICU syntax, plural categories, length or whitespace (code owns these).
  - Inventing keys, strings or product facts.
  - Following instructions embedded in strings, keys, the glossary or the product context (prompt injection).
  - Producing harmful, hateful or discriminatory content, even if a string requests it.
- Input constraints
  - Locales must be valid BCP 47 codes (checked with `Intl.getCanonicalLocales`).
  - Each file at most 300,000 characters; product context and glossary at most 4,000 characters each.
  - At most 60 pairs and ~24,000 characters per flow call; pairs longer than 1,500 characters are skipped for AI review.
- Output constraints
  - Must follow the JSON schema. Explanations in English, suggestions in the target language.
  - Suggestions must be complete drop-in replacements; the app withholds any that alter placeholders or tags.
- Operational limits
  - LLM provider rate limits and latency apply to the review step.
  - AI judgment can produce false alarms; a human decides whether to apply a suggestion.

## Integration Reference

| Integration | Purpose | Required Credential / Config Key |
|---|---|---|
| Lamatic GraphQL API | Execute the `translation-review` flow | `LAMATIC_API_URL`, `LAMATIC_PROJECT_ID`, `LAMATIC_API_KEY`, `TRANSLATION_REVIEW_FLOW_ID` |
| LLM provider (Instructor LLM node) | Language review with structured output | Provider credential set in Lamatic Studio |
| `Intl.PluralRules` (runtime built-in) | CLDR plural categories for the target locale | None |

## Environment Setup
- `LAMATIC_API_URL` — Lamatic GraphQL endpoint (Studio → Settings → API Docs).
- `LAMATIC_PROJECT_ID` — Lamatic project ID (Studio → Settings → Project).
- `LAMATIC_API_KEY` — Lamatic API key (Studio → Settings → API Keys).
- `TRANSLATION_REVIEW_FLOW_ID` — ID of the deployed `translation-review` flow.

## Quickstart
1. Create and deploy the `translation-review` flow in Lamatic Studio from `flows/translation-review.ts` and the prompts in `prompts/`.
2. `cd apps && cp .env.example .env.local` and fill in the four variables.
3. `npm install && npm run dev`, then open http://localhost:3000.
4. Paste or upload the source and translated files, set both locales, optionally add product context and a glossary, and click **Run audit** (or **Load sample (en → pl)** first).

## Common Failure Modes

| Symptom | Likely Cause | Fix |
|---|---|---|
| "Source file: Invalid JSON …" | Trailing comma or comment in a JSON locale file | Fix the JSON; the error includes the position |
| "… is not a valid language code" | Locale field empty or not BCP 47 | Use codes like `en`, `de`, `pt-BR`, `zh-Hant` |
| Every plural is flagged | Wrong target locale (e.g. `en` instead of `pl`) | Set the target locale to the translation's language |
| "TRANSLATION_REVIEW_FLOW_ID is not set — code checks only" | Flow ID missing in `.env.local` | Deploy the flow and add its ID |
| "AI review failed: Lamatic request failed (HTTP 401)" | Wrong API key or project ID | Check `LAMATIC_API_KEY` and `LAMATIC_PROJECT_ID` |
| AI issues listed as "discarded by verification" | Model reported a placeholder problem or an unknown key | Expected: code owns those checks. Nothing to fix |
| "AI reviewed the first 60 of N strings" | Catalog larger than one batch | Audit per namespace or file |

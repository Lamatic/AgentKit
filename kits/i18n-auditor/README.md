# i18n Auditor

A Lamatic AgentKit **kit** that checks a translated locale file against its source before release. Code catches everything that breaks at runtime; an AI reviewer catches what only a bilingual reader would notice; and the AI's fixes are verified so they can never break a placeholder.

## The problem

Translations usually arrive as a file from a vendor, a volunteer or a machine-translation pass, and teams merge them on trust. The bugs that ship are predictable:

- **Runtime breakage** — `{name}` renamed to `{imie}`, a closing `</b>` dropped, `%s … %d` reordered so values land in the wrong place, an ICU message with a missing brace that throws at render time.
- **Plural bugs** — English has two plural forms; Polish, Russian, Arabic and others need three to six. A translation that copies the English `one/other` shape shows wrong grammar for most numbers ("5 wiadomość").
- **Silent drift** — keys missing or left empty, stale keys that were renamed in the source, strings left in English.
- **Wrong meaning** — "Sign out" translated as "Sign up", half a sentence dropped, the formal "Pan/Pani" in an app that addresses users informally, glossary terms ignored.

Linters catch some of the first group and none of the last. Asking a general-purpose chatbot catches some of the last group, but it invents problems, ignores placeholders and rewrites strings in ways that break the build.

## The approach

The kit splits the work between **code for anything that can be checked exactly** and **an agent for language judgment**, then lets code have the last word:

1. **Parse** (`apps/lib/parse.ts`) — JSON (nested or flat: i18next, FormatJS/react-intl, next-intl, vue-i18n, Chrome `messages.json`), Apple `.strings` and Java `.properties`, auto-detected and flattened to dotted keys.
2. **Deterministic checks** (`apps/lib/checks.ts`, `apps/lib/tokens.ts`, unit-tested):

   | Check | Severity | How |
   |---|---|---|
   | Missing / empty key | error | key-by-key comparison |
   | Stale key (only in translation) | warning | key-by-key comparison |
   | Placeholders and markup | error | ICU args (a small ICU parser, so plural branch text is not mistaken for variables), i18next `{{x}}` / `$t()`, printf `%s %1$d %(name)s %@`, HTML/JSX tags including `<0>` |
   | printf argument order | error | non-positional `%s … %d` reordered → values swap at runtime |
   | ICU syntax | error | unbalanced braces or malformed plural/select blocks |
   | Plural forms | error | categories the **target** locale needs, from CLDR via `Intl.PluralRules` (e.g. Polish: one, few, many, other); missing select cases |
   | Not translated | warning | identical multi-word text, skipped for same-language pairs and do-not-translate terms |
   | Too long | warning | visible text longer than N× the source (default 2×) |
   | Whitespace | warning | leading/trailing whitespace changed |
   | Glossary | warning | approved terms (inflection-tolerant, so "przestrzeni roboczej" matches "przestrzeń robocza") and exact do-not-translate terms |

3. **Lamatic flow `translation-review`** — a structured-output LLM node receives up to 60 translated pairs, the product context and the glossary, and reports only **meaning, omission, addition, terminology, tone, grammar and fluency** issues, each with a drop-in suggestion.
4. **Verify, don't trust** (`apps/lib/verify.ts`, unit-tested) — before anything is shown:
   - issues for keys that were not in the batch are discarded (no hallucinated keys),
   - issues in categories code owns (placeholders, markup, plurals, length…) are discarded,
   - any suggestion that would drop, rename or add a placeholder or tag is withheld, with the reason shown,
   - duplicates are merged and each key is capped at three issues.
5. **Use it** — filter by errors / warnings / AI, copy a Markdown report into the PR or the vendor ticket, download JSON for CI, and copy individual fixes.

![Flow: API Request → Review Translations (Instructor LLM) → API Response](https://img.shields.io/badge/flow-API%20Request%20%E2%86%92%20Review%20Translations%20%E2%86%92%20API%20Response-1f5f8b)

## The result

Click **Load sample (en → pl)** to audit a small note-taking app's English → Polish catalog with one planted bug per check. Code checks find 6 errors and 5 warnings: a renamed placeholder, a dropped `</b>`, swapped `%s`/`%d`, missing Polish plural forms `few` and `many`, an empty and a missing key, a stale key, an untranslated label, an overflowing button, a lost trailing space and a glossary miss. The sample also plants three problems only a reader can see, for the AI reviewer: "Zarejestruj się" means *sign up*, not *sign out*; the export hint drops "at any time"; and "chce Pan" is formal where the product context asks for informal address.

If the flow is not configured or fails, the code checks still run and the page says so. The AI review is an addition, not a dependency.

## Design decisions

| Decision | Why |
|---|---|
| Structural checks in code, not the LLM | A renamed placeholder is a yes/no fact. Code is exact, free, fast and testable; LLMs miss and invent these. |
| Real ICU parser instead of a `{…}` regex | `{n, plural, one {item} other {items}}` has one variable, not three. A regex would flag every correctly translated plural. |
| Plural rules from `Intl.PluralRules` | CLDR data ships with every browser and Node.js. No dependency, and it covers every locale. |
| LLM scope limited to seven language categories | Keeps the model on what it is good at, and lets verification drop anything outside that scope. |
| Suggestions verified against the source tokens | A "fix" that breaks the build is worse than no fix. |
| Batch limit (60 strings, ~24k chars) | Keeps one run fast and within model context; all strings are still code-checked and the UI says how many were AI-reviewed. |
| Structured output (Instructor LLM + JSON schema) | The app reads fields directly; no fragile text parsing. |

## Tradeoffs and assumptions

- **Formats:** JSON, `.strings` and `.properties` cover most web and mobile projects. Gettext `.po`, XLIFF and Android XML are not parsed yet; convert them or extend `parse.ts`.
- **ICU:** arguments, `plural` / `selectordinal` / `select` blocks (including nested ones, `=N` selectors and `offset:`), number/date styles and apostrophe quoting (`'{literal}'`) are parsed. Argument *formats* (e.g. `number` vs `date`) are not compared, only argument names.
- **Glossary matching** tolerates inflected endings by comparing word stems. It can still miss heavy inflection or match a longer word that starts with the same stem, so glossary findings are warnings, not errors.
- **Length** is a heuristic. Set the limit per audit (e.g. 1.3× for tight button labels, 0 to switch it off).
- **AI judgment** can still be wrong in the direction of a false alarm. Verification makes sure it cannot invent keys or break strings, but a human decides whether to apply a suggestion.
- **Batch size:** only the first 60 translated strings that differ from the source are AI-reviewed per run. Audit large catalogs per namespace.

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | 20.9+ to run the app (Next.js 16); 22.6+ to run the unit tests (`--experimental-strip-types`) |
| npm | 9+ |
| A [Lamatic](https://lamatic.ai) account | free |
| An LLM provider key added in Lamatic Studio | e.g. Groq, Gemini, OpenAI |

## Setup

### 1. Create the flow in Lamatic Studio

1. Sign in to [Lamatic Studio](https://studio.lamatic.ai) and open a project.
2. Add an LLM credential (Settings → Integrations). The exported config uses Groq `llama-3.3-70b-versatile`; any model with good multilingual quality and structured output works.
3. Create a flow named `translation-review` matching [`flows/translation-review.ts`](./flows/translation-review.ts):
   - **API Request** trigger with the input schema in `advance_schema` (all fields are strings).
   - **Review Translations** (Instructor LLM) node with the output schema from the flow file, the system prompt [`prompts/translation-review_instructor-llmnode-512_system_0.md`](./prompts/translation-review_instructor-llmnode-512_system_0.md) and the user prompt [`prompts/translation-review_instructor-llmnode-512_user_1.md`](./prompts/translation-review_instructor-llmnode-512_user_1.md).
   - **API Response** node with the `outputMapping` from the flow file.
4. Test it with the `testInput` in the flow's `meta`, deploy, and copy the **Flow ID**.

### 2. Run the app

```bash
cd apps
cp .env.example .env.local
# fill in LAMATIC_API_URL, LAMATIC_PROJECT_ID, LAMATIC_API_KEY, TRANSLATION_REVIEW_FLOW_ID
npm install
npm run dev
```

Open http://localhost:3000, click **Load sample (en → pl)**, then **Run audit**. Without the flow configured, the app still runs every code check.

Run the unit tests (38 tests for the parser, token extraction, checks and AI verification; Node 22.6+):

```bash
npm test
```

### 3. Deploy to Vercel

Use the deploy link in `lamatic.config.ts`. Vercel asks for the four environment variables above.

## Environment variables

| Variable | Where to find it |
|---|---|
| `LAMATIC_API_URL` | Studio → Settings → API Docs (GraphQL endpoint) |
| `LAMATIC_PROJECT_ID` | Studio → Settings → Project |
| `LAMATIC_API_KEY` | Studio → Settings → API Keys |
| `TRANSLATION_REVIEW_FLOW_ID` | Studio → `translation-review` flow → Details |

## Calling the flow directly

The flow is usable without the app, for example from a CI job, once you have selected the pairs to review:

```graphql
query {
  executeWorkflow(
    workflowId: "<TRANSLATION_REVIEW_FLOW_ID>"
    payload: {
      source_locale: "en"
      target_locale: "de"
      product_context: "Informal 'du'. Short button labels."
      glossary: "workspace => Arbeitsbereich"
      entries: "[{\"key\":\"settings.signOut\",\"source\":\"Sign out\",\"target\":\"Registrieren\"}]"
    }
  ) { status result }
}
```

Run the result through `apps/lib/verify.ts` (`verifyAiIssues`) before trusting it.

## Project structure

```
i18n-auditor/
├── lamatic.config.ts
├── agent.md
├── constitutions/default.md
├── flows/translation-review.ts      # exported flow graph
├── model-configs/
│   └── translation-review_instructor-llmnode-512_generative-model-name.ts
├── prompts/
│   ├── translation-review_instructor-llmnode-512_system_0.md
│   └── translation-review_instructor-llmnode-512_user_1.md
└── apps/                            # Next.js app
    ├── actions/orchestrate.ts       # parse → code checks → Lamatic flow → verify
    ├── lib/parse.ts                 # JSON / .strings / .properties → flat catalog
    ├── lib/tokens.ts                # ICU parser, placeholders, tags
    ├── lib/checks.ts                # deterministic checks + glossary
    ├── lib/verify.ts                # verifies the AI's issues and suggestions
    ├── lib/report.ts                # result types + Markdown export
    ├── lib/sample.ts                # en → pl demo with planted bugs
    ├── lib/*.test.ts                # node:test unit tests
    ├── lib/lamatic-client.ts        # GraphQL executeWorkflow client
    ├── components/                  # form, report, token highlighting
    └── app/                         # page + layout
```

## Privacy

Locale files are sent to your own Lamatic project and its LLM provider only when **AI review** is on, and only the selected key/source/target pairs, never the whole file. Code checks run on the server of wherever you deploy the app.

# Design Decisions

Short records of the main choices in this kit and why they were made.

## 1. Four agents instead of one prompt

**Decision:** Split the analysis into four sequential LLM nodes: understanding, PostgreSQL behavior, deployment strategy, and release decision.

**Why:** Each stage answers a different question and needs different instructions. A single prompt that parses SQL, reasons about locks and approves a release tends to mix concerns, for example letting the release verdict influence how the SQL is read. Separate stages can each be checked against their own schema and improved on their own.

**Trade-off:** Four model calls take longer than one. The app sets a 50 second timeout on the Lamatic call to stay within the route's 60 second limit.

## 2. Append-only JSON between stages

**Decision:** Each stage returns the full JSON it received plus one new top-level field (`behavior_analysis`, `deployment_strategy`, `release_plan`). It must not change earlier fields.

**Why:** The final report shows every intermediate finding, so a reviewer can see why a release was rejected. It also means the last node's output is the complete report, so the app needs one call and one parser.

## 3. Later agents do not re-read the SQL

**Decision:** Only the Migration Understanding Agent sees the raw SQL. Later agents work only from the JSON they receive, and their prompts tell them not to reinterpret the SQL or recalculate earlier findings.

**Why:** If later stages re-parsed the SQL, they could reach a different reading of the migration than stage 1, and the report would contradict itself. Stage 1 therefore records the facts later stages need in `operation_details`.

## 4. `UNKNOWN` is a valid answer

**Decision:** Lock type, table rewrite, risk levels and downtime all allow `UNKNOWN`.

**Why:** PostgreSQL behavior often depends on things the SQL alone does not show, such as the server version, table size or whether a default is volatile. Forcing a guess would make the report look more certain than it is.

## 5. One column group per operation

**Decision:** With two or more operations, `target_columns` must be an array of arrays aligned by index with `operations` and `target_table`. A flat array is only allowed for a single operation.

**Why:** A flat list such as `["id", "email"]` for two operations does not say which column belongs to which operation, so the dashboard could label them wrongly. The schemas, the stage 1 prompt and the app parser all enforce the same rule.

## 6. Strict parsing in the app

**Decision:** `apps/lib/lamatic.ts` checks every field against its allowed values and rejects misaligned arrays, instead of rendering whatever the flow returns.

**Why:** LLM output can drift. Rejecting a bad response shows an error, while rendering it could show a wrong "APPROVE". The parser still accepts harmless variations, such as JSON returned as a string or `"true"` instead of `true`.

## 7. The flow is called from the server only

**Decision:** The browser calls the app's own `/api/analyze-migration` route, and that route calls Lamatic using server-side environment variables.

**Why:** The Lamatic API key never reaches the browser. The route also limits SQL to 20,000 characters before any model call is made.

## 8. Analysis only, nothing is executed

**Decision:** The kit never connects to a database or runs the SQL.

**Why:** It is a review tool. It needs no database credentials, and it is safe to paste a migration that has not been applied yet.

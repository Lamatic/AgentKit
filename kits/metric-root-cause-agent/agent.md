# Metric Root-Cause Agent

## Purpose
Answers "why did revenue drop?" for two chosen months, using figures queried from a Postgres sales database.

## Flow: `kpi-investigator`
1. API request: `question`, `current_month`, `previous_month` (`YYYY-MM`).
2. Code node: checks the month format.
3. Three fixed read-only queries: biggest drops by region, category and channel; product revenue, units and discount; revenue by region.
4. LLM: explains the largest cause using only those results.
5. API response: `answer`.

## Guardrails
- Connect with a database user that can only `SELECT`.
- The model does not write SQL.
- If there is no data for the months, the agent says so.

## Integration
The app in `apps/` calls the flow through the Lamatic SDK from a server action.

# Metric Root-Cause Agent

## Purpose
Answers "why did revenue drop?" for two chosen months, using figures queried from a Postgres sales database.

## Flow: `kpi-investigator`
1. API request: `question`, `current_month`, `previous_month` (`YYYY-MM`).
2. Code node: checks the month format.
3. Four fixed read-only queries, including a monthly trend, then a code node that ranks the cause.
4. LLM: explains the cause chosen by code.
5. API response: `answer`, `evidence`, `trend`.

## Guardrails
- Connect with a database user that can only `SELECT`.
- The model does not write SQL.
- If there is no data for the months, the agent says so.

## Integration
The app in `apps/` calls the flow through the Lamatic SDK from a server action.


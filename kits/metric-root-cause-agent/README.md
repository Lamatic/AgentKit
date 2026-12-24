# Metric Root-Cause Agent

Business users can see that revenue fell, but finding out why usually needs SQL. Pick two months, ask the question, and the agent compares them and names the main cause with figures.

Unlike retrieval (RAG) kits, the answer comes from SQL aggregations on a live database.

## How it works
Month check, four read-only queries, code that ranks the cause, then an LLM that only explains it. See `agent.md`.

## Setup

### 1. Database (any Postgres, for example Neon)
Run as the database owner, choosing your own password:

```sql
CREATE ROLE lamatic_reader LOGIN PASSWORD 'choose-a-strong-password';
ALTER ROLE lamatic_reader SET statement_timeout = '5s';
```

Then run all of `db/schema.sql`, followed by all of `db/seed.sql`.
Use an empty database. `schema.sql` does not delete existing tables: if it reports an error, stop and do not run `seed.sql`.

### 2. Lamatic
Import or recreate the flow in `flows/`, add your own Postgres credential (user `lamatic_reader`, SSL `require`) and model credential, then deploy.

### 3. App
```bash
cd apps
cp .env.example .env.local   # fill in your values
npm install
npm run dev
```
Open http://localhost:3000.

## Demo data
Synthetic sales for January to June 2026, using days 1–28 of each month, with two planted causes:

| Compare | Expected finding |
|---|---|
| 2026-03 vs 2026-02 | West, Electronics, Retail sales collapse (about 237,000 to 29,000) |
| 2026-06 vs 2026-05 | Desk discount of 35%: revenue falls while units stay flat |

## Limitations
- The queries run one after another, so data that changes during a run can give inconsistent figures.
- The app has no login. Anyone who can reach it in live mode can query the connected data. Live mode is off in production unless `ALLOW_PUBLIC_LIVE=true`; set that only behind authentication.
- The rate limit is shared by all users of one server process.
- The figure check confirms that numbers appear in the data, not that each is used correctly.
- The queries are written for this schema. Adapt them for other databases.
- It compares two months. It does not forecast, and has no profit, cost or customer data.
- The drill-down returns the six biggest drops, so it is weak on explaining growth.
- The explanation is written by an LLM. Check important figures against the database.
- Month values are inserted into the queries as text. The format check stops ordinary bad input but is not full protection against injection. Use a read-only user and do not expose the flow publicly without stronger validation.

## Features
- Code ranks the causes. The LLM only explains the chosen one.
- Evidence table and waterfall chart under each answer.
- Figures in the answer are compared with the queried data. This checks numbers, not the reasoning.
- Months with a fall of 5% or more are listed for one-click investigation.
- Sample mode without credentials, input checks, and a basic per-server rate limit.
- Tests: `cd apps && npm test`.



## Screenshots
![March vs February](screenshots/march.png)
![June vs May](screenshots/june.png)



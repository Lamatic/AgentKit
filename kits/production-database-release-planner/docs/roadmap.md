# Roadmap

## Current version (1.0.0)

- Four-stage Lamatic flow: Migration Understanding, Database Behavior Evaluator, Deployment Strategy Planner, Release Decision & Rollback Advisor.
- PostgreSQL behavior analysis: lock type, table rewrite, blocking and production risk.
- Next.js app with a SQL editor, preset migrations, and a tabbed release report.
- JSON schema for every stage's output, plus strict response validation in the app.
- Example migrations in `examples/input/`.

## Planned

- **More database engines:** MySQL, SQLite and SQL Server, each with its own behavior prompt.
- **More migration patterns:** column renames, type changes, constraint changes, `CREATE INDEX CONCURRENTLY`, and data backfills.
- **Policy-based approval:** team rules such as "always reject `DROP TABLE` outside a maintenance window" applied on top of the model's decision.
- **Automated evaluation:** run every file in `examples/input/` through the flow and compare the result with `examples/expected-output/`.
- **Human review step:** require explicit sign-off for `HIGH` risk or `REJECT` results.
- **More detailed rollback plans:** per-operation rollback SQL for multi-step migrations.
- **Export formats:** download the report as Markdown or PDF for change-review tickets.

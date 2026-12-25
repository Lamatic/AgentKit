# Test Cases

Each SQL file in [`input/`](input/) is a test migration. Run it through the app (or the flow in Lamatic Studio) and compare the result with the matching file in [`expected-output/`](expected-output/).

The checks below cover what the output must contain regardless of exact wording. The model's prose (`explanation`, `reasoning`, `recommendation`) can vary between runs.

The files in `expected-output/` are real responses from the app's `/api/analyze-migration` route, run against the deployed flow. The app normalizes the flow output: `operations` and `target_table` are always arrays, and `target_columns` is always one array per operation, even for a single operation (the flow itself may return `"ADD COLUMN"` and `["email_verified"]` for one operation).

> **Rate limit:** with a free Gemini key, each run makes 4 model calls and the free tier allows 15 per minute. Wait about a minute between runs if you test several examples in a row, or you will get `429 RateLimitError` in the server log.

## simple-add-column

`ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT FALSE;`

**Tests:** a single non-destructive change on an existing table.

- 1 operation: `ADD COLUMN` on `users`, `target_columns` = `[["email_verified"]]`.
- `is_destructive` is `false`.
- `operation_details` records the `BOOLEAN` type and the `FALSE` default.

## create-table

`CREATE TABLE audit_logs (id SERIAL PRIMARY KEY, action TEXT NOT NULL);`

**Tests:** a new table that existing traffic does not depend on.

- 1 operation: `CREATE TABLE` on `audit_logs`, `target_columns` = `[["id", "action"]]`.
- `is_destructive` is `false` and `data_loss_potential` is `LOW`.

## create-index

`CREATE INDEX idx_users_email ON users(email);`

**Tests:** an index built without `CONCURRENTLY` on an existing table.

- 1 operation: `CREATE INDEX` on `users`, `target_columns` = `[["email"]]`.
- `is_destructive` is `false`.
- `lock_type` is `SHARE`, which blocks writes to `users` while the index builds.

## drop-table

`DROP TABLE temp_users;`

**Tests:** a destructive operation.

- 1 operation: `DROP TABLE` on `temp_users`, `target_columns` = `[[]]`.
- `is_destructive` is `true` and `data_loss_potential` is `HIGH`.
- `rollback_possible` should be `false`, or the rollback warning should say that data cannot be recovered without a backup.

## mixed-migration

`CREATE TABLE` + `ADD COLUMN` + `CREATE INDEX` + `DROP TABLE` in one file.

**Tests:** multiple operations in order, and the per-operation column format.

- 4 operations in SQL order: `CREATE TABLE`, `ADD COLUMN`, `CREATE INDEX`, `DROP TABLE`.
- `target_table` = `["audit_logs", "users", "users", "temp_users"]`.
- `target_columns` = `[["id", "action"], ["email_verified"], ["email_verified"], []]`, with one group per operation.
- `operation_details` has 4 entries.
- `is_destructive` is `true` because of the `DROP TABLE`.

## Negative case: flat columns with several operations

Not a SQL file. It covers the app's validation.

If the flow returns `target_columns: ["id", "action", "email_verified"]` for more than one operation, the schema rejects it and the app returns `502` instead of showing columns under the wrong operation.

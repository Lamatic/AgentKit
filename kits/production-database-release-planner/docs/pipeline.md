# Pipeline Reference

This document describes the data contract of each pipeline stage and how a request moves from the app to Lamatic and back. For the reasoning behind the agent split, see [architecture.md](architecture.md).

## Request path

```text
Browser (SQL editor)
  → POST /api/analyze-migration          apps/app/api/analyze-migration/route.ts
      validates: SQL present, ≤ 20,000 characters
  → runLamaticMigrationAnalysis(sql)     apps/lib/lamatic.ts
      executeWorkflow GraphQL call, payload { chatMessage: <sql> }, 50 s timeout
  → Lamatic flow                         API Request trigger → 4 LLM nodes → API Response
      returns { content: "<stage 1 JSON>\n<stage 2 JSON>\n<stage 3 JSON>\n<stage 4 JSON>" }
  → parseMigrationResult()               merges the stage JSON objects, then validates and normalizes
  → ResultsDashboard                     apps/components/ResultsDashboard.tsx
```

The route sets `maxDuration = 60`. The Lamatic call is aborted after 50 seconds so a stalled flow returns an error instead of hanging. Any failure is returned to the browser as `502` with a generic message, and the detail is logged on the server.

## Stage contracts

Every stage receives the previous stage's JSON and **appends** its own field. Earlier fields are never modified. The schema for each stage's output is in [`schemas/`](../schemas/).

### 1. Migration Understanding Agent

Schema: [`migration-understanding.schema.json`](../schemas/migration-understanding.schema.json)

| Field | Type | Notes |
|---|---|---|
| `operations` | string or string[] | One entry per schema action, in SQL order, e.g. `"ADD COLUMN"`. |
| `target_table` | string or string[] | One table per operation. |
| `target_columns` | string[] or string[][] | Flat array only when there is one operation. With two or more operations it must be one array per operation (`[]` when no columns are affected). |
| `operation_details` | object or object[] | Explicit facts from the SQL (data type, default, index name). One object per operation. |
| `is_destructive` | boolean | |
| `data_loss_potential` | `LOW` / `MEDIUM` / `HIGH` | |
| `explanation` | string | Plain-language summary. |

### 2. Database Behavior Evaluator

Appends `behavior_analysis`. Schema: [`behavior-analysis.schema.json`](../schemas/behavior-analysis.schema.json)

| Field | Values |
|---|---|
| `lock_type` | `ACCESS EXCLUSIVE`, `EXCLUSIVE`, `SHARE ROW EXCLUSIVE`, `SHARE`, `SHARE UPDATE EXCLUSIVE`, `ROW EXCLUSIVE`, `ROW SHARE`, `UNKNOWN` |
| `table_rewrite` | `true`, `false`, `UNKNOWN` |
| `blocking_risk` | `LOW`, `MEDIUM`, `HIGH`, `UNKNOWN` |
| `production_risk` | `LOW`, `MEDIUM`, `HIGH`, `UNKNOWN` |
| `reasoning` | string |

### 3. Deployment Strategy Planner

Appends `deployment_strategy`. Schema: [`deployment-strategy.schema.json`](../schemas/deployment-strategy.schema.json)

| Field | Values |
|---|---|
| `strategy` | `DIRECT_MIGRATION`, `ONLINE_MIGRATION`, `PHASED_ROLLOUT`, `EXPAND_CONTRACT` |
| `maintenance_window_required` | boolean |
| `estimated_downtime` | `NONE`, `LOW`, `MEDIUM`, `HIGH`, `UNKNOWN` |
| `deployment_order` | string[] |
| `recommendation` | `{ summary, why, best_practice }` (strings) |

### 4. Release Decision & Rollback Advisor

Appends `release_plan`. Schema: [`release-plan.schema.json`](../schemas/release-plan.schema.json). This is the final output the app renders.

| Field | Values |
|---|---|
| `release_decision.status` | `APPROVE`, `APPROVE_WITH_CAUTION`, `REJECT` |
| `release_decision.confidence` | `LOW`, `MEDIUM`, `HIGH` |
| `rollback_strategy.rollback_possible` | boolean |
| `rollback_strategy.rollback_order` | string[] |
| `rollback_strategy.rollback_warning` | string |

## Validation in the app

`parseMigrationResult()` in `apps/lib/lamatic.ts` rejects a response, and the route returns `502`, when:

- a required field is missing or has a value outside its allowed set;
- `operations`, `target_table` and `target_columns` have different lengths;
- `target_columns` is a flat array while there is more than one operation;
- `operation_details` does not have one entry per operation.

The parser also accepts values that LLMs commonly return in a looser form, such as a JSON string instead of an object, a single string instead of a one-item array, or `"true"` instead of `true`.

## Where each stage is configured

| Stage | Flow node | Prompts | Model config |
|---|---|---|---|
| Migration Understanding Agent | `llmNode` | `prompts/…_llm-node_{system_0,user_1}.md` | `model-configs/…_llm-node_generative-model-name.ts` |
| Database Behavior Evaluator | `LLMNode_860` | `prompts/…_llmnode-860_*.md` | `model-configs/…_llmnode-860_*.ts` |
| Deployment Strategy Planner | `LLMNode_316` | `prompts/…_llmnode-316_*.md` | `model-configs/…_llmnode-316_*.ts` |
| Release Decision & Rollback Advisor | `LLMNode_840` | `prompts/…_llmnode-840_*.md` | `model-configs/…_llmnode-840_*.ts` |

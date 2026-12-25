# AI Database Release Planner

## Overview

AI Database Release Planner is a multi-agent AI system built with Lamatic AgentKit for analyzing SQL database migrations and producing a final release report.

The project is designed to help teams review database changes before release, with a focus on understanding the migration, assessing runtime behavior, choosing a deployment strategy, and deciding whether the release should proceed.

## Problem Statement

SQL migration scripts can be difficult to evaluate quickly and consistently, especially when a release may affect production availability, locking behavior, rollback complexity, or data safety.

This project organizes that review into a structured agent pipeline so the migration can be analyzed step by step before a release decision is made.

## Features

- Migration Understanding Agent for SQL schema analysis.
- Behavior Analysis Agent for PostgreSQL runtime behavior assessment.
- Deployment Strategy Agent for release planning recommendations.
- Release Decision Agent for approval and rollback guidance.
- Structured JSON contracts between every pipeline stage.
- Multi-agent workflow built with Lamatic AgentKit.

## Architecture

The project is implemented as a Lamatic AgentKit workflow with a clear, sequential agent chain.

The system follows a sequential multi-agent architecture where each agent performs a single responsibility and appends its analysis to a structured JSON output. This separation of concerns improves maintainability, traceability, and extensibility.

Each agent receives the previous agent's JSON output, appends its own analysis, and passes the enriched result to the next stage.

![Architecture](assets/diagrams/architecture.svg)

Current stack information reflected in the project is:

- Lamatic AgentKit
- Next.js and React
- TypeScript
- Tailwind CSS
- JSON Schema

## Agent Pipeline

```text
SQL Migration
↓
Migration Understanding Agent
↓
Behavior Analysis Agent
↓
Deployment Strategy Agent
↓
Release Decision & Rollback Advisor
↓
Final Release Report
```

## Project Structure

```text
production-database-release-planner/
├── apps/                 # Next.js app (SQL editor + release report)
├── assets/
│   └── diagrams/
├── constitutions/        # Guardrails applied to the flow
├── docs/
├── examples/
│   ├── input/
│   ├── expected-output/
│   └── test-cases.md
├── flows/                # Lamatic flow export
├── model-configs/        # Model settings per LLM node
├── prompts/              # System and user prompts per LLM node
├── schemas/
│   ├── migration-understanding.schema.json
│   ├── behavior-analysis.schema.json
│   ├── deployment-strategy.schema.json
│   └── release-plan.schema.json
├── lamatic.config.ts
└── README.md
```

## Setup

### Prerequisites

- Node.js 18+ and npm.
- A Lamatic project with the `production-database-release-planner` flow deployed (see [`agent.md`](agent.md) for the expected flow contract).

### Steps

1. From the repository root, move into the app directory:

   ```bash
   cd kits/production-database-release-planner/apps
   ```

2. Copy the environment template and fill in your Lamatic project values:

   ```bash
   cp .env.example .env.local
   ```

   Set `LAMATIC_API_URL`, `LAMATIC_PROJECT_ID`, `LAMATIC_API_KEY`, and `LAMATIC_FLOW_ID` in `.env.local` (see `.env.example` for details on each variable).

3. Install dependencies:

   ```bash
   npm ci
   ```

4. Run the app in development mode:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000), paste or select a preset SQL migration, and run the pipeline.

### Lamatic flow setup

The flow in `flows/production-database-release-planner.ts` starts with an **API Request** trigger (input: `chatMessage`) and ends with an **API Response** node (output: `content`). The app calls it through Lamatic's `executeWorkflow` API, so the API key stays on the server.

After deploying the flow in Lamatic Studio:

- Wait until every deployment step shows as complete.
- Check that the flow appears in **API Playground**. If it does not, the app will get `Workflow not found` from Lamatic.
- Copy the flow ID, project ID, API URL and an API key into the app's environment variables.

## Example Workflow

1. Pick a preset in the app, or paste a migration from `examples/input/`.
2. Click **Run Release Safety Pipeline**.
3. Review the report tabs: Intent & Scope, Lock & Risk Analysis, Deployment Strategy, and Release & Rollback.
4. Compare the result with the checks in [examples/test-cases.md](examples/test-cases.md).

## Documentation

- [docs/architecture.md](docs/architecture.md): what each agent does and why the work is split.
- [docs/pipeline.md](docs/pipeline.md): the JSON contract of each stage and the request path through the app.
- [docs/design-decisions.md](docs/design-decisions.md): the main design choices and their reasons.
- [docs/roadmap.md](docs/roadmap.md): current scope and planned work.
- [examples/test-cases.md](examples/test-cases.md): what each example migration tests and what to check.
- [agent.md](agent.md): agent identity, guardrails, environment setup and common failure modes.

## Status

Version 1.0.0. The four-stage flow, the Next.js app and the stage schemas are complete. PostgreSQL is the only supported database engine.

## Future Work

- Support additional database engines (MySQL, SQLite, SQL Server).
- Expand migration pattern coverage.
- Run the examples automatically and compare them with the expected outputs.
- Introduce policy-based release approval.

See [docs/roadmap.md](docs/roadmap.md) for details.

## License

MIT
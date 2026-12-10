import "server-only";

import { Lamatic } from "lamatic";
import lamaticConfig from "../../lamatic.config";

const PLACEHOLDER = /^(your[_-]|replace|example|placeholder|xxx)/i;
let client: Lamatic | null = null;

export class ConfigError extends Error {}

function readEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value || PLACEHOLDER.test(value)) {
    throw new ConfigError(
      `${name} is not set. Copy apps/.env.example to apps/.env.local and fill in your Lamatic values.`,
    );
  }
  return value;
}

function getClient(): Lamatic {
  if (client) return client;
  const endpoint = readEnv("LAMATIC_API_URL");
  try {
    new URL(endpoint);
  } catch {
    throw new ConfigError("LAMATIC_API_URL must be the full GraphQL endpoint URL from Lamatic API Docs.");
  }
  client = new Lamatic({
    endpoint,
    projectId: readEnv("LAMATIC_PROJECT_ID"),
    apiKey: readEnv("LAMATIC_API_KEY"),
  });
  return client;
}

type StepId = (typeof lamaticConfig.steps)[number]["id"];

export function flowIdFor(stepId: StepId): string {
  const step = lamaticConfig.steps.find((s) => s.id === stepId);
  if (!step?.envKey) throw new ConfigError(`Step "${stepId}" is not declared in lamatic.config.ts.`);
  return readEnv(step.envKey);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Runs a deployed Lamatic flow and returns its mapped response object.
 *
 * A model provider can fail inside a flow (for example a 503 "high demand"
 * from the LLM) while the flow itself still reports success with an empty
 * payload. `isEmpty` lets each caller say what an unusable result looks like;
 * such results, and transport errors, are retried with backoff.
 */
export async function runFlow(
  stepId: StepId,
  inputs: Record<string, unknown>,
  isEmpty: (result: Record<string, unknown>) => boolean = () => false,
  attempts = 3,
): Promise<Record<string, unknown>> {
  let lastError = "";
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await getClient().executeFlow(flowIdFor(stepId), inputs);
      if (res.status === "success" && res.result && !isEmpty(res.result)) return res.result;
      lastError =
        res.status === "success"
          ? "the model returned no usable output (the provider may be overloaded)"
          : (res.message ?? res.status ?? "no result returned");
    } catch (error) {
      if (error instanceof ConfigError) throw error;
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (attempt < attempts) await sleep(2000 * 2 ** (attempt - 1));
  }
  throw new Error(`Flow ${stepId} failed after ${attempts} attempts: ${lastError}`);
}

/** Flow outputs can arrive as objects or JSON strings depending on mapping. */
export function field<T>(result: Record<string, unknown>, key: string, fallback: T): T {
  let value = result[key];
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  return (value ?? fallback) as T;
}

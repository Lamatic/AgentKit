import "server-only";
import { Lamatic } from "lamatic";
import config from "../../lamatic.config";

/** Reads a required env var, failing with a clear message instead of at request time. */
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}. Copy .env.example to .env.local and fill it in.`);
  }
  return value;
}

/** Resolves the Lamatic flow ID for a step declared in lamatic.config.ts. */
export function getFlowId(stepId: string): string {
  const step = config.steps.find((s) => s.id === stepId);
  if (!step) {
    throw new Error(`Step "${stepId}" is not declared in lamatic.config.ts.`);
  }
  return requireEnv(step.envKey);
}

let client: Lamatic | null = null;

/** Lazily creates the Lamatic client so missing env vars surface as a handled error. */
export function getLamaticClient(): Lamatic {
  if (!client) {
    client = new Lamatic({
      endpoint: requireEnv("LAMATIC_API_URL"),
      projectId: requireEnv("LAMATIC_PROJECT_ID"),
      apiKey: requireEnv("LAMATIC_API_KEY"),
    });
  }
  return client;
}

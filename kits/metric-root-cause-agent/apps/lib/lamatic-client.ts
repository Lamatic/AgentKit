import { Lamatic } from "lamatic";
import config from "../../lamatic.config";

export function getFlow() {
  const step = config.steps[0] as { id: string; envKey?: string };
  const flowId = process.env.LAMATIC_FLOW_ID || process.env[step.envKey ?? ""];
  const { LAMATIC_API_URL, LAMATIC_PROJECT_ID, LAMATIC_API_KEY } = process.env;

  if (!flowId || !LAMATIC_API_URL || !LAMATIC_PROJECT_ID || !LAMATIC_API_KEY) {
    throw new Error("Missing values in .env.local. See .env.example.");
  }

  const client = new Lamatic({
    endpoint: LAMATIC_API_URL,
    projectId: LAMATIC_PROJECT_ID,
    apiKey: LAMATIC_API_KEY,
  });
  return { client, flowId };
}

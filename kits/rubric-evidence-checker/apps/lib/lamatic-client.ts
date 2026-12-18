/**
 * Small server-side client for Lamatic's `executeWorkflow` GraphQL call.
 * Keys are read from env vars and never reach the browser.
 */

type ExecuteResponse<T> = {
  data?: { executeWorkflow?: { status: string; result: T } };
  errors?: Array<{ message: string }>;
};

/**
 * An error whose message is safe to show the student. Anything else that goes wrong is
 * only logged on the server, because Lamatic's error text can include project details
 * or the submitted draft.
 */
export class UserFacingError extends Error {}

// log at most this much of anything that comes back from Lamatic
const LOG_LIMIT = 300;
const forLog = (s: string) => (s.length > LOG_LIMIT ? `${s.slice(0, LOG_LIMIT)}... (${s.length} chars)` : s);

// Keys go straight into the GraphQL query, so only allow plain names.
const GRAPHQL_NAME = /^[_A-Za-z][_0-9A-Za-z]*$/;

function credentials() {
  const endpoint = process.env.LAMATIC_API_URL;
  const projectId = process.env.LAMATIC_PROJECT_ID;
  const apiKey = process.env.LAMATIC_API_KEY;
  if (!endpoint || !projectId || !apiKey) {
    throw new Error(
      "Lamatic credentials missing. Set LAMATIC_API_URL, LAMATIC_PROJECT_ID and LAMATIC_API_KEY in apps/.env.local.",
    );
  }
  return { endpoint, projectId, apiKey };
}

export async function executeFlow<TResult = Record<string, unknown>>(
  workflowId: string,
  payload: Record<string, string>,
  timeoutMs = 120_000,
): Promise<TResult> {
  const { endpoint, projectId, apiKey } = credentials();
  const keys = Object.keys(payload);
  for (const k of keys) {
    if (!GRAPHQL_NAME.test(k)) throw new Error(`Invalid payload key: ${JSON.stringify(k)}`);
  }

  const varDecls = keys.map((k) => `$${k}: String`).join(", ");
  const fields = keys.map((k) => `${k}: $${k}`).join(", ");
  const query = `
    query ExecuteWorkflow($workflowId: String!${varDecls ? ", " + varDecls : ""}) {
      executeWorkflow(workflowId: $workflowId, payload: { ${fields} }) {
        status
        result
      }
    }
  `;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "x-project-id": projectId,
      },
      body: JSON.stringify({ query, variables: { workflowId, ...payload } }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      console.error(`Lamatic HTTP ${res.status}:`, forLog(await res.text().catch(() => "")));
      throw new UserFacingError("The checker couldn't reach the AI service. Please try again in a minute.");
    }
    const json = (await res.json()) as ExecuteResponse<TResult>;
    if (json.errors?.length) {
      console.error("Lamatic GraphQL error:", forLog(String(json.errors[0].message ?? "")));
      throw new UserFacingError("The AI service returned an error. Please try again in a minute.");
    }
    const status = json.data?.executeWorkflow?.status;
    if (status && status.toLowerCase() === "error") throw new UserFacingError("The check failed on the AI side. Please try again.");
    const result = json.data?.executeWorkflow?.result;
    if (result === undefined || result === null) throw new UserFacingError("The AI service didn't send back a result. Please try again.");
    return result;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new UserFacingError(`The check took longer than ${Math.round(timeoutMs / 1000)} seconds. Try a shorter draft.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The API Response node sometimes sends values with a "$" in front, and arrays/objects
 * as JSON strings. This converts them back.
 */
export function unwrap<T = unknown>(value: unknown): T {
  if (typeof value !== "string") return value as T;
  const s = value.replace(/^\$/, "").trim();
  if (s.startsWith("{") || s.startsWith("[")) {
    try {
      return JSON.parse(s) as T;
    } catch {
      return s as T;
    }
  }
  return s as T;
}

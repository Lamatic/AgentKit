import { Lamatic } from "lamatic";
import config from "../../lamatic.config.ts";

/** Server-side access to the kit's flow. Keys are read from env vars and never reach the browser. */

/**
 * An error whose message is safe to show the student. Anything else that goes wrong is
 * only logged on the server, because Lamatic's error text can include project details
 * or the submitted draft.
 */
export class UserFacingError extends Error {}

const TIMEOUT_MS = 120_000;

/** The env var that holds the flow's ID, as declared in lamatic.config.ts. */
export const FLOW_ENV_KEY = config.steps[0].envKey;

/** The first setting that's missing, or null if the flow can be called. */
export function missingSetting(): string | null {
  return ["LAMATIC_API_URL", "LAMATIC_PROJECT_ID", "LAMATIC_API_KEY", FLOW_ENV_KEY].find((k) => !process.env[k]) ?? null;
}

function client(): Lamatic {
  const endpoint = process.env.LAMATIC_API_URL;
  const projectId = process.env.LAMATIC_PROJECT_ID;
  const apiKey = process.env.LAMATIC_API_KEY;
  if (!endpoint || !projectId || !apiKey) {
    throw new Error(
      "Lamatic credentials missing. Set LAMATIC_API_URL, LAMATIC_PROJECT_ID and LAMATIC_API_KEY in apps/.env.local.",
    );
  }
  return new Lamatic({ endpoint, projectId, apiKey });
}

export async function executeFlow(
  flowId: string,
  payload: Record<string, string>,
  timeoutMs = TIMEOUT_MS,
): Promise<Record<string, unknown>> {
  const lamatic = client();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // the SDK has no timeout of its own
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new UserFacingError(`The check took longer than ${Math.round(timeoutMs / 1000)} seconds. Try a shorter draft.`)),
      timeoutMs,
    );
  });
  try {
    const call = lamatic.executeFlow(flowId, payload).catch(() => {
      // the SDK has already logged why
      throw new UserFacingError("The checker couldn't reach the AI service. Please try again in a minute.");
    });
    const res = await Promise.race([call, tooLong]);
    if (res.status !== "success") {
      console.error(`Lamatic answered ${res.statusCode} ${res.status}:`, String(res.message ?? "").slice(0, 300));
      throw new UserFacingError("The AI service returned an error. Please try again in a minute.");
    }
    if (!res.result) throw new UserFacingError("The AI service didn't send back a result. Please try again.");
    // when the model is busy or over its limit, the flow still says "success", with every field left empty
    const results = unwrap(res.result.results);
    if (!Array.isArray(results) || results.length === 0) {
      console.error("The AI step sent back no results. See the flow's logs in Lamatic Studio.");
      throw new UserFacingError("The AI didn't answer, most likely because it's busy. Nothing was marked. Please try again in a minute.");
    }
    return res.result;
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

import "server-only";

/**
 * Minimal fixed-window, in-memory rate limiter keyed by client IP.
 *
 * Each scoring request runs three model calls under the operator's Lamatic project, so the
 * public workbench should not let one visitor exhaust the project's capacity. This limiter is
 * per server instance (it resets on cold starts and is not shared across regions); for a public
 * production deployment, also put the app behind Vercel Deployment Protection or an auth layer.
 */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = Number(process.env.TOR_FIT_SCORER_RATE_LIMIT ?? 5);
const MAX_TRACKED_CLIENTS = 5_000;

const hits = new Map<string, { count: number; windowStart: number }>();

export function checkRateLimit(clientKey: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();

  // Opportunistic cleanup so the map cannot grow without bound.
  if (hits.size > MAX_TRACKED_CLIENTS) {
    for (const [key, entry] of hits) {
      if (now - entry.windowStart >= WINDOW_MS) hits.delete(key);
    }
  }

  const entry = hits.get(clientKey);
  if (!entry || now - entry.windowStart >= WINDOW_MS) {
    hits.set(clientKey, { count: 1, windowStart: now });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= MAX_REQUESTS) {
    return { allowed: false, retryAfterSeconds: Math.ceil((entry.windowStart + WINDOW_MS - now) / 1000) };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Simple in-memory limits so a public demo can't burn through the Lamatic credits.
 *
 * Two limits: a few checks per visitor in a time window, and a cap on all checks per day.
 * It lives in server memory, so each server instance counts on its own and a restart
 * resets it. That's enough for a demo. A real deployment should put a shared store
 * (Redis, a database) or the host's rate limiting in front instead.
 */

export type RateLimitOptions = {
  /** checks one visitor can run inside `windowMs` */
  perClient: number;
  windowMs: number;
  /** checks everyone together can run per UTC day */
  globalPerDay: number;
};

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number; reason: "client" | "daily" };

const DAY_MS = 24 * 60 * 60 * 1000;
// stop the map growing without end if lots of different addresses show up
const MAX_TRACKED_CLIENTS = 10_000;

export function createRateLimiter(opts: RateLimitOptions) {
  const clients = new Map<string, { count: number; resetAt: number }>();
  let day = -1;
  let dayCount = 0;

  return function consume(key: string, now: number = Date.now()): RateLimitResult {
    const today = Math.floor(now / DAY_MS);
    if (today !== day) {
      day = today;
      dayCount = 0;
    }

    let entry = clients.get(key);
    if (!entry || entry.resetAt <= now) {
      if (!entry && clients.size >= MAX_TRACKED_CLIENTS) {
        for (const [k, e] of clients) if (e.resetAt <= now) clients.delete(k);
        // still full: drop the oldest entry (Map keeps insertion order)
        if (clients.size >= MAX_TRACKED_CLIENTS) {
          const oldest = clients.keys().next().value;
          if (oldest !== undefined) clients.delete(oldest);
        }
      }
      entry = { count: 0, resetAt: now + opts.windowMs };
      clients.set(key, entry);
    }

    if (entry.count >= opts.perClient) {
      return { allowed: false, reason: "client", retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
    }
    if (dayCount >= opts.globalPerDay) {
      return { allowed: false, reason: "daily", retryAfterSeconds: Math.max(1, Math.ceil(((today + 1) * DAY_MS - now) / 1000)) };
    }

    // only count checks that actually go ahead, so blocked tries don't use up the daily cap
    entry.count += 1;
    dayCount += 1;
    return { allowed: true };
  };
}

/** The visitor's address as the host reports it, first hop of x-forwarded-for. */
export function clientKey(forwardedFor: string | null, realIp: string | null): string {
  const ip = forwardedFor?.split(",")[0]?.trim() || realIp?.trim() || "unknown";
  return ip.slice(0, 64);
}

/** Reads a whole positive number from an env var, falling back when it's missing or invalid. */
export function envLimit(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

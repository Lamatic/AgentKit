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
// above this many visitors, forget the ones whose window has passed
const CLEANUP_AT = 1_000;

export function createRateLimiter(opts: RateLimitOptions) {
  const clients = new Map<string, { count: number; givenBack: number; resetAt: number }>();
  let day = -1;
  let dayCount = 0;

  function consume(key: string, now: number = Date.now()): RateLimitResult {
    const today = Math.floor(now / DAY_MS);
    if (today !== day) {
      day = today;
      dayCount = 0;
    }

    const known = clients.get(key);
    const entry = known && known.resetAt > now ? known : { count: 0, givenBack: 0, resetAt: now + opts.windowMs };

    if (entry.count >= opts.perClient) {
      return { allowed: false, reason: "client", retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
    }
    if (dayCount >= opts.globalPerDay) {
      return { allowed: false, reason: "daily", retryAfterSeconds: Math.max(1, Math.ceil(((today + 1) * DAY_MS - now) / 1000)) };
    }

    // Only checks that go ahead are counted, so blocked tries don't use up the daily cap. It also
    // means the daily cap limits how big the map gets, so an active visitor never has to be dropped.
    if (clients.size >= CLEANUP_AT) {
      for (const [k, e] of clients) if (e.resetAt <= now) clients.delete(k);
    }
    entry.count += 1;
    clients.set(key, entry);
    dayCount += 1;
    return { allowed: true };
  }

  /**
   * A check the AI was too busy to answer doesn't count for the visitor. It still used one of the day's requests, so
   * a visitor gets back at most as many as they could run anyway. Otherwise one person could use up the day.
   */
  function giveBack(key: string) {
    const entry = clients.get(key);
    if (!entry || entry.count === 0 || entry.givenBack >= opts.perClient) return;
    entry.count -= 1;
    entry.givenBack += 1;
  }

  return Object.assign(consume, { giveBack });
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

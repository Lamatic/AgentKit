import { test } from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter, clientKey, envLimit } from "./rate-limit.ts";

const MIN = 60_000;

test("allows up to the per-client limit inside the window, then blocks", () => {
  const limit = createRateLimiter({ perClient: 3, windowMs: 10 * MIN, globalPerDay: 100 });
  const t = 1_000_000;
  assert.equal(limit("a", t).allowed, true);
  assert.equal(limit("a", t + 1).allowed, true);
  assert.equal(limit("a", t + 2).allowed, true);
  const blocked = limit("a", t + 3);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0 && blocked.retryAfterSeconds <= 600);
});

test("one client hitting the limit does not block another client", () => {
  const limit = createRateLimiter({ perClient: 1, windowMs: MIN, globalPerDay: 100 });
  assert.equal(limit("a", 0).allowed, true);
  assert.equal(limit("a", 1).allowed, false);
  assert.equal(limit("b", 2).allowed, true);
});

test("a client is allowed again once its window has passed", () => {
  const limit = createRateLimiter({ perClient: 1, windowMs: MIN, globalPerDay: 100 });
  assert.equal(limit("a", 0).allowed, true);
  assert.equal(limit("a", MIN - 1).allowed, false);
  assert.equal(limit("a", MIN).allowed, true);
});

test("the daily cap blocks everyone once reached, then resets the next day", () => {
  const limit = createRateLimiter({ perClient: 100, windowMs: MIN, globalPerDay: 2 });
  const day = 24 * 60 * MIN;
  assert.equal(limit("a", 0).allowed, true);
  assert.equal(limit("b", 1).allowed, true);
  assert.equal(limit("c", 2).allowed, false);
  assert.equal(limit("c", day).allowed, true);
});

test("blocked requests don't use up the daily cap", () => {
  const limit = createRateLimiter({ perClient: 1, windowMs: MIN, globalPerDay: 2 });
  assert.equal(limit("a", 0).allowed, true);
  assert.equal(limit("a", 1).allowed, false);
  assert.equal(limit("a", 2).allowed, false);
  assert.equal(limit("b", 3).allowed, true);
});

test("clientKey takes the first x-forwarded-for address and caps its length", () => {
  assert.equal(clientKey("203.0.113.9, 10.0.0.1", null), "203.0.113.9");
  assert.equal(clientKey(null, " 198.51.100.4 "), "198.51.100.4");
  assert.equal(clientKey(null, null), "unknown");
  assert.equal(clientKey("x".repeat(500), null).length, 64);
});

test("envLimit uses the env value only when it's a whole positive number", () => {
  assert.equal(envLimit("20", 5), 20);
  assert.equal(envLimit(undefined, 5), 5);
  assert.equal(envLimit("0", 5), 5);
  assert.equal(envLimit("-3", 5), 5);
  assert.equal(envLimit("2.5", 5), 5);
  assert.equal(envLimit("abc", 5), 5);
});

test("a flood of new visitors never resets an active visitor's count", () => {
  const limit = createRateLimiter({ perClient: 1, windowMs: 10 * MIN, globalPerDay: 50_000 });
  assert.equal(limit("active", 0).allowed, true);
  for (let i = 0; i < 12_000; i++) limit(`visitor-${i}`, 1);
  assert.equal(limit("active", 2).allowed, false);
  assert.equal(limit("active", 10 * MIN).allowed, true);
});

test("a visitor whose checks keep failing can't use up the day", () => {
  const limit = createRateLimiter({ perClient: 5, windowMs: MIN, globalPerDay: 80 });
  let calls = 0;
  while (limit("a", calls).allowed && calls < 80) {
    calls += 1;
    limit.giveBack("a");
  }
  assert.equal(calls, 10);
  assert.equal(limit("a", MIN).allowed, true, "the next window starts fresh");
});

test("a check given back frees the visitor's slot but not the day's", () => {
  const limit = createRateLimiter({ perClient: 1, windowMs: MIN, globalPerDay: 2 });
  assert.equal(limit("a", 0).allowed, true);
  limit.giveBack("a");
  limit.giveBack("a");
  limit.giveBack("nobody");
  assert.equal(limit("a", 1).allowed, true);
  assert.equal(limit("a", 2).allowed, false, "giving back twice doesn't add extra checks");
  assert.deepEqual([limit("b", 3).allowed, limit("b", 3)], [false, { allowed: false, reason: "daily", retryAfterSeconds: 86400 }]);
});

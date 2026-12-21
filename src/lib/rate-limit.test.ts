import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rate-limit";

describe("createRateLimiter", () => {
  it("allows attempts under the limit and blocks after maxFailures", () => {
    let now = 1_000_000;
    const limiter = createRateLimiter({
      maxFailures: 3,
      windowMs: 60_000,
      lockoutMs: 120_000,
      now: () => now,
    });

    expect(limiter.check("ip1:sess1").allowed).toBe(true);
    limiter.recordFailure("ip1:sess1");
    limiter.recordFailure("ip1:sess1");
    expect(limiter.check("ip1:sess1").allowed).toBe(true);

    limiter.recordFailure("ip1:sess1");
    const blocked = limiter.check("ip1:sess1");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);

    // After lockout expires, attempts are allowed again
    now += 120_001;
    expect(limiter.check("ip1:sess1").allowed).toBe(true);
  });

  it("clears failure count on reset", () => {
    const limiter = createRateLimiter({
      maxFailures: 2,
      windowMs: 60_000,
      lockoutMs: 60_000,
    });

    limiter.recordFailure("ip1:admin");
    limiter.reset("ip1:admin");
    limiter.recordFailure("ip1:admin");
    expect(limiter.check("ip1:admin").allowed).toBe(true);
  });
});

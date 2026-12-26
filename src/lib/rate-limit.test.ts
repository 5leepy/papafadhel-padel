import { describe, expect, it } from "vitest";
import { createRateLimiter, getClientIp } from "./rate-limit";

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

  it("prunes expired entries to keep internal store bounded", () => {
    let now = 1_000_000;
    const limiter = createRateLimiter({
      maxFailures: 5,
      windowMs: 60_000,
      lockoutMs: 60_000,
      now: () => now,
    });

    for (let i = 0; i < 600; i++) {
      limiter.recordFailure(`ip-${i}:sess`);
    }
    now += 61_000;
    limiter.recordFailure("fresh:sess");

    expect(limiter.size()).toBeLessThan(10);
  });
});

describe("getClientIp", () => {
  it("prefers x-vercel-forwarded-for and x-real-ip over spoofable leftmost x-forwarded-for", () => {
    const reqVercel = new Request("http://localhost/api/admin/auth", {
      headers: {
        "x-forwarded-for": "1.2.3.4, 203.0.113.9",
        "x-vercel-forwarded-for": "198.51.100.7",
      },
    });
    expect(getClientIp(reqVercel)).toBe("198.51.100.7");

    const reqReal = new Request("http://localhost/api/admin/auth", {
      headers: {
        "x-forwarded-for": "1.2.3.4, 203.0.113.9",
        "x-real-ip": "203.0.113.9",
      },
    });
    expect(getClientIp(reqReal)).toBe("203.0.113.9");

    const reqForwardedOnly = new Request("http://localhost/api/admin/auth", {
      headers: {
        "x-forwarded-for": "1.2.3.4, 203.0.113.9",
      },
    });
    expect(getClientIp(reqForwardedOnly)).toBe("203.0.113.9");
  });
});

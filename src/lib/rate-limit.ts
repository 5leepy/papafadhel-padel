export interface RateLimiterOptions {
  maxFailures: number;
  windowMs: number;
  lockoutMs: number;
  now?: () => number;
}

interface AttemptEntry {
  failures: number;
  windowStart: number;
  lockedUntil: number | null;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const { maxFailures, windowMs, lockoutMs } = options;
  const getNow = options.now ?? (() => Date.now());
  const store = new Map<string, AttemptEntry>();

  const check = (key: string): { allowed: boolean; retryAfterMs: number } => {
    const now = getNow();
    const entry = store.get(key);
    if (!entry) return { allowed: true, retryAfterMs: 0 };

    if (entry.lockedUntil !== null) {
      if (now < entry.lockedUntil) {
        return { allowed: false, retryAfterMs: entry.lockedUntil - now };
      }
      store.delete(key);
      return { allowed: true, retryAfterMs: 0 };
    }

    if (now - entry.windowStart > windowMs) {
      store.delete(key);
    }
    return { allowed: true, retryAfterMs: 0 };
  };

  const recordFailure = (key: string) => {
    const now = getNow();
    const entry = store.get(key);
    if (!entry || now - entry.windowStart > windowMs) {
      store.set(key, {
        failures: 1,
        windowStart: now,
        lockedUntil: maxFailures <= 1 ? now + lockoutMs : null,
      });
      return;
    }

    const failures = entry.failures + 1;
    store.set(key, {
      failures,
      windowStart: entry.windowStart,
      lockedUntil: failures >= maxFailures ? now + lockoutMs : null,
    });
  };

  const reset = (key: string) => {
    store.delete(key);
  };

  return { check, recordFailure, reset };
}

export const pinRateLimiter = createRateLimiter({
  maxFailures: 5,
  windowMs: 5 * 60 * 1000,
  lockoutMs: 5 * 60 * 1000,
});

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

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

  const PRUNE_THRESHOLD = 500;
  const pruneExpired = (now: number) => {
    if (store.size < PRUNE_THRESHOLD) return;
    for (const [k, v] of store) {
      const lockExpired = v.lockedUntil !== null && now >= v.lockedUntil;
      const windowExpired = v.lockedUntil === null && now - v.windowStart > windowMs;
      if (lockExpired || windowExpired) {
        store.delete(k);
      }
    }
  };

  const recordFailure = (key: string) => {
    const now = getNow();
    pruneExpired(now);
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

  const size = () => store.size;

  return { check, recordFailure, reset, size };
}

export const pinRateLimiter = createRateLimiter({
  maxFailures: 5,
  windowMs: 5 * 60 * 1000,
  lockoutMs: 5 * 60 * 1000,
});

export function getClientIp(request: Request): string {
  const vercelForwarded = request.headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const first = vercelForwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const rightmost = parts[parts.length - 1];
    if (rightmost) return rightmost;
  }
  return "local";
}

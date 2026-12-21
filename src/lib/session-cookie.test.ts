import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decryptAuthCookie,
  encryptAuthCookie,
  getCookieSecret,
  pruneAuthPayload,
  type AuthCookiePayload,
} from "./session-cookie";

const TEST_SECRET = "unit-test-secret-key-32-bytes-min";

describe("session-cookie", () => {
  it("encrypts and decrypts payload round-trip", () => {
    const payload: AuthCookiePayload = {
      sessions: {
        "sess-1": { pin: "4829", exp: Date.now() + 60_000 },
      },
      admin: { pin: "999999", exp: Date.now() + 60_000 },
    };

    const token = encryptAuthCookie(payload, TEST_SECRET);
    expect(token).not.toContain("4829");
    expect(token).not.toContain("999999");

    const decoded = decryptAuthCookie(token, TEST_SECRET);
    expect(decoded).toEqual(payload);
  });

  it("rejects tampered ciphertext or wrong secret", () => {
    const token = encryptAuthCookie(
      { sessions: { s1: { pin: "1234", exp: Date.now() + 60_000 } } },
      TEST_SECRET
    );

    expect(decryptAuthCookie(`${token}tampered`, TEST_SECRET)).toBeNull();
    expect(decryptAuthCookie(token, "different-secret-key")).toBeNull();
  });

  it("prunes expired sessions and expired admin token", () => {
    const now = 1_000_000;
    const pruned = pruneAuthPayload(
      {
        sessions: {
          expired: { pin: "1111", exp: now - 1 },
          valid: { pin: "2222", exp: now + 5000 },
        },
        admin: { pin: "9999", exp: now - 10 },
      },
      now
    );

    expect(pruned.sessions).toEqual({
      valid: { pin: "2222", exp: now + 5000 },
    });
    expect(pruned.admin).toBeUndefined();
  });

  describe("getCookieSecret", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("fails closed in production when SESSION_COOKIE_SECRET is unset", () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("SESSION_COOKIE_SECRET", "");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "public-key-value");
      expect(() => getCookieSecret()).toThrow(/SESSION_COOKIE_SECRET/);
    });

    it("returns SESSION_COOKIE_SECRET when configured in production", () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv(
        "SESSION_COOKIE_SECRET",
        "super-secret-production-key-32-chars-minimum"
      );
      expect(getCookieSecret()).toBe(
        "super-secret-production-key-32-chars-minimum"
      );
    });
  });
});

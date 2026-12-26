import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

export interface StoredPinGrant {
  pin: string;
  exp: number;
}

export interface AuthCookiePayload {
  sessions: Record<string, StoredPinGrant>;
  admin?: StoredPinGrant;
}

export const AUTH_COOKIE_NAME = "pf_padel_auth";
export const SESSION_PIN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const ADMIN_PIN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_STORED_SESSIONS = 8;

function deriveKey(secret: string): Buffer {
  return createHash("sha256").update(secret).digest();
}

export function getCookieSecret(): string {
  const explicit = process.env.SESSION_COOKIE_SECRET?.trim();
  if (explicit && explicit.length >= 16) return explicit;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_COOKIE_SECRET must be set (min 16 characters) in production."
    );
  }
  return "pf_cookie_v1:papafadhel-local-dev-secret";
}

export function encryptAuthCookie(
  payload: AuthCookiePayload,
  secret: string = getCookieSecret()
): string {
  const key = deriveKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ciphertext]).toString("base64url");
}

export function decryptAuthCookie(
  token: string | undefined,
  secret: string = getCookieSecret()
): AuthCookiePayload | null {
  if (!token) return null;
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 12 + 16 + 2) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const key = deriveKey(secret);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    const parsed = JSON.parse(decrypted.toString("utf8")) as AuthCookiePayload;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !parsed.sessions ||
      typeof parsed.sessions !== "object" ||
      Array.isArray(parsed.sessions)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function pruneAuthPayload(
  payload: AuthCookiePayload | null,
  now: number = Date.now()
): AuthCookiePayload {
  const sessions: Record<string, StoredPinGrant> = {};
  if (payload?.sessions) {
    const validEntries = Object.entries(payload.sessions)
      .filter(([, grant]) => grant && typeof grant.pin === "string" && grant.exp > now)
      .sort((a, b) => b[1].exp - a[1].exp)
      .slice(0, MAX_STORED_SESSIONS);

    for (const [id, grant] of validEntries) {
      sessions[id] = grant;
    }
  }

  const admin =
    payload?.admin &&
    typeof payload.admin.pin === "string" &&
    payload.admin.exp > now
      ? payload.admin
      : undefined;

  return admin ? { sessions, admin } : { sessions };
}

export function buildAuthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_PIN_TTL_MS / 1000),
  };
}

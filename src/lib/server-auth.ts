import { cookies } from "next/headers";
import {
  ADMIN_PIN_TTL_MS,
  AUTH_COOKIE_NAME,
  SESSION_PIN_TTL_MS,
  buildAuthCookieOptions,
  decryptAuthCookie,
  encryptAuthCookie,
  pruneAuthPayload,
  type AuthCookiePayload,
} from "./session-cookie";

export async function readAuthCookie(): Promise<AuthCookiePayload> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  return pruneAuthPayload(decryptAuthCookie(raw));
}

export async function writeAuthCookie(payload: AuthCookiePayload): Promise<void> {
  const cookieStore = await cookies();
  const cleaned = pruneAuthPayload(payload);
  if (Object.keys(cleaned.sessions).length === 0 && !cleaned.admin) {
    cookieStore.delete(AUTH_COOKIE_NAME);
    return;
  }
  const token = encryptAuthCookie(cleaned);
  cookieStore.set(AUTH_COOKIE_NAME, token, buildAuthCookieOptions());
}

export async function grantSessionCookie(
  sessionId: string,
  pin: string
): Promise<void> {
  const payload = await readAuthCookie();
  payload.sessions[sessionId] = {
    pin,
    exp: Date.now() + SESSION_PIN_TTL_MS,
  };
  await writeAuthCookie(payload);
}

export async function revokeSessionCookie(sessionId: string): Promise<void> {
  const payload = await readAuthCookie();
  delete payload.sessions[sessionId];
  await writeAuthCookie(payload);
}

export async function getSessionPinFromCookie(
  sessionId: string
): Promise<string | null> {
  const payload = await readAuthCookie();
  return payload.sessions[sessionId]?.pin ?? null;
}

export async function grantAdminCookie(pin: string): Promise<void> {
  const payload = await readAuthCookie();
  payload.admin = {
    pin,
    exp: Date.now() + ADMIN_PIN_TTL_MS,
  };
  await writeAuthCookie(payload);
}

export async function revokeAdminCookie(): Promise<void> {
  const payload = await readAuthCookie();
  delete payload.admin;
  await writeAuthCookie(payload);
}

export async function getAdminPinFromCookie(): Promise<string | null> {
  const payload = await readAuthCookie();
  return payload.admin?.pin ?? null;
}

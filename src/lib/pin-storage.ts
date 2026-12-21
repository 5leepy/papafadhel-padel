const LEGACY_PREFIX = "pf_padel_pin_";
const JUST_CREATED_PREFIX = "pf_just_created_pin_";

/**
 * Generates a cryptographically strong 4-digit PIN (1000..9999)
 * instead of a hardcoded default or Math.random().
 */
export function generateSecurePin(): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return String(1000 + (buf[0] % 9000));
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}

/**
 * Removes any legacy plaintext PIN entries previously stored in localStorage.
 */
export function purgeLegacyLocalStoragePins(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(LEGACY_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Temporarily stores the PIN in sessionStorage (tab-scoped only) right after
 * host creates a session so we can display a one-time "Copy PIN" banner.
 */
export function saveJustCreatedPin(sessionId: string, pin: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(`${JUST_CREATED_PREFIX}${sessionId}`, pin);
  } catch {
    // Ignore
  }
}

export function getJustCreatedPin(sessionId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(`${JUST_CREATED_PREFIX}${sessionId}`);
  } catch {
    return null;
  }
}

export function clearJustCreatedPin(sessionId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(`${JUST_CREATED_PREFIX}${sessionId}`);
  } catch {
    // Ignore
  }
}

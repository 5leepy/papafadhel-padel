const PREFIX = "pf_padel_pin_";

export function getSavedSessionPin(sessionId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`${PREFIX}${sessionId}`);
  } catch {
    return null;
  }
}

export function saveSessionPin(sessionId: string, pin: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${PREFIX}${sessionId}`, pin);
  } catch {
    // Ignore storage quota / private mode issues
  }
}

export function clearSessionPin(sessionId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(`${PREFIX}${sessionId}`);
  } catch {
    // Ignore
  }
}

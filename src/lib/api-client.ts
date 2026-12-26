import type { PlayerSessionStatus, SessionStatus } from "./types";

export class AuthRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthRequiredError";
  }
}

const API_TIMEOUT_MS = 15_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Koneksi lambat / timeout. Coba lagi.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function postJson<T>(url: string, body?: unknown, method: "POST" | "DELETE" = "POST"): Promise<T> {
  const res = await fetchWithTimeout(url, {
    method,
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let parsed: ({ error?: string; code?: string } & T) | null = null;
  try {
    parsed = (await res.json()) as { error?: string; code?: string } & T;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const data = parsed ?? ({} as { error?: string; code?: string });
    if (
      res.status === 401 &&
      (data.code === "AUTH_REQUIRED" || data.code === "ADMIN_AUTH_REQUIRED")
    ) {
      throw new AuthRequiredError(
        data.error || "Sesi pencatat belum aktif. Masukkan PIN sesi."
      );
    }
    throw new Error(data.error || "Permintaan gagal. Coba lagi.");
  }

  if (parsed === null) {
    throw new Error("Respons server tidak valid. Cek koneksi internet.");
  }

  return parsed;
}

export async function apiCreateSession(params: {
  title: string;
  pin: string;
  playerNames: string[];
  mode?: "americano" | "mexicano";
  targetPoints?: number;
  courtsCount?: number;
}): Promise<{ id: string; code: string }> {
  return postJson<{ id: string; code: string }>("/api/sessions", params);
}

export async function apiGetSessionAuth(
  sessionId: string
): Promise<{ unlocked: boolean; pin: string | null }> {
  const res = await fetchWithTimeout(`/api/sessions/${sessionId}/auth`, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!res.ok) return { unlocked: false, pin: null };
  const data = (await res.json().catch(() => ({}))) as {
    unlocked?: boolean;
    pin?: string | null;
  };
  return {
    unlocked: Boolean(data.unlocked),
    pin: typeof data.pin === "string" ? data.pin : null,
  };
}

export async function apiCheckSessionAuth(sessionId: string): Promise<boolean> {
  const { unlocked } = await apiGetSessionAuth(sessionId);
  return unlocked;
}

export async function apiUnlockSession(
  sessionId: string,
  pin: string
): Promise<void> {
  await postJson(`/api/sessions/${sessionId}/auth`, { pin });
}

export async function apiLockSession(sessionId: string): Promise<void> {
  await postJson(`/api/sessions/${sessionId}/auth`, undefined, "DELETE");
}

export async function apiCreateMatch(params: {
  sessionId: string;
  roundNumber: number;
  courtNumber?: number;
  teamA: [string, string];
  teamB: [string, string];
}): Promise<string> {
  const res = await postJson<{ matchId: string }>(
    `/api/sessions/${params.sessionId}/mutate`,
    {
      action: "create_match",
      roundNumber: params.roundNumber,
      courtNumber: params.courtNumber ?? 1,
      teamA: params.teamA,
      teamB: params.teamB,
    }
  );
  return res.matchId;
}

export async function apiUpdateMatchScore(params: {
  sessionId: string;
  matchId: string;
  scoreA: number;
  scoreB: number;
  status?: "playing" | "completed";
}): Promise<void> {
  await postJson(`/api/sessions/${params.sessionId}/mutate`, {
    action: "update_match_score",
    matchId: params.matchId,
    scoreA: params.scoreA,
    scoreB: params.scoreB,
    status: params.status,
  });
}

export async function apiUpdateMatchLineup(params: {
  sessionId: string;
  matchId: string;
  teamA: [string, string];
  teamB: [string, string];
}): Promise<void> {
  await postJson(`/api/sessions/${params.sessionId}/mutate`, {
    action: "update_match_lineup",
    matchId: params.matchId,
    teamA: params.teamA,
    teamB: params.teamB,
  });
}

export async function apiDeleteMatch(
  sessionId: string,
  matchId: string
): Promise<void> {
  await postJson(`/api/sessions/${sessionId}/mutate`, {
    action: "delete_match",
    matchId,
  });
}

export async function apiAddSessionPlayer(params: {
  sessionId: string;
  name: string;
  joinedAtRound: number;
}): Promise<string> {
  const res = await postJson<{ playerId: string }>(
    `/api/sessions/${params.sessionId}/mutate`,
    {
      action: "add_session_player",
      name: params.name,
      joinedAtRound: params.joinedAtRound,
    }
  );
  return res.playerId;
}

export async function apiSetSessionPlayerStatus(params: {
  sessionId: string;
  playerId: string;
  status: PlayerSessionStatus;
}): Promise<void> {
  await postJson(`/api/sessions/${params.sessionId}/mutate`, {
    action: "set_session_player_status",
    playerId: params.playerId,
    status: params.status,
  });
}

export async function apiSetSessionStatus(
  sessionId: string,
  status: SessionStatus
): Promise<void> {
  await postJson(`/api/sessions/${sessionId}/mutate`, {
    action: "set_session_status",
    status,
  });
}

export async function apiCheckAdminAuth(): Promise<boolean> {
  const res = await fetchWithTimeout("/api/admin/auth", {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!res.ok) return false;
  const data = (await res.json().catch(() => ({}))) as { unlocked?: boolean };
  return Boolean(data.unlocked);
}

export async function apiUnlockAdmin(adminPin: string): Promise<void> {
  await postJson("/api/admin/auth", { adminPin });
}

export async function apiLockAdmin(): Promise<void> {
  await postJson("/api/admin/auth", undefined, "DELETE");
}

export async function apiDeleteSession(
  sessionId: string,
  adminPin?: string
): Promise<void> {
  await postJson("/api/admin/mutate", {
    action: "delete_session",
    sessionId,
    adminPin,
  });
}

export async function apiAdminReopenSession(
  sessionId: string,
  adminPin?: string
): Promise<void> {
  await postJson("/api/admin/mutate", {
    action: "admin_reopen_session",
    sessionId,
    adminPin,
  });
}

export async function apiAdminRenameSession(
  sessionId: string,
  newTitle: string,
  adminPin?: string
): Promise<void> {
  await postJson("/api/admin/mutate", {
    action: "admin_rename_session",
    sessionId,
    newTitle,
    adminPin,
  });
}

export async function apiAdminCloseSession(
  sessionId: string,
  adminPin?: string
): Promise<void> {
  await postJson("/api/admin/mutate", {
    action: "admin_close_session",
    sessionId,
    adminPin,
  });
}

export async function apiAdminResetSessionPin(
  sessionId: string,
  newPin: string,
  adminPin?: string
): Promise<void> {
  await postJson("/api/admin/mutate", {
    action: "admin_reset_session_pin",
    sessionId,
    newPin,
    adminPin,
  });
}

export async function apiUpdateAdminPin(
  newPin: string,
  currentPin?: string
): Promise<void> {
  await postJson("/api/admin/mutate", {
    action: "update_admin_pin",
    currentPin,
    newPin,
  });
}

export async function apiRenameOrMergePlayer(
  playerId: string,
  newName: string
): Promise<{ action: "renamed" | "merged"; player_id: string; name: string }> {
  const res = await postJson<{
    result: { action: "renamed" | "merged"; player_id: string; name: string };
  }>("/api/admin/mutate", {
    action: "rename_or_merge_player",
    playerId,
    newName,
  });
  return res.result;
}

export async function apiDeleteUnusedPlayer(playerId: string): Promise<void> {
  await postJson("/api/admin/mutate", {
    action: "delete_unused_player",
    playerId,
  });
}

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AllTimeStanding,
  Match,
  MatchStatus,
  Player,
  PlayerSessionStatus,
  Session,
  SessionMode,
  SessionPlayer,
  SessionStatus,
  SessionSummary,
} from "./types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

const SESSION_COLUMNS =
  "id,code,title,played_at,mode,target_points,courts_count,status,completed_at,created_at";
const PLAYER_COLUMNS = "id,name,avatar_color,created_at";
const SESSION_PLAYER_COLUMNS =
  "id,session_id,player_id,status,joined_at_round,created_at";
const MATCH_COLUMNS =
  "id,session_id,round_number,court_number,team_a_p1,team_a_p2,team_b_p1,team_b_p2,score_a,score_b,status,created_at,completed_at";

let browserClient: SupabaseClient | null = null;
let serverClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY wajib diisi."
    );
  }
  if (typeof window === "undefined") {
    if (!serverClient) {
      serverClient = createClient(supabaseUrl, supabasePublishableKey, {
        auth: { persistSession: false },
      });
    }
    return serverClient;
  }
  if (!browserClient) {
    browserClient = createClient(supabaseUrl, supabasePublishableKey, {
      auth: { persistSession: false },
      realtime: {
        params: { eventsPerSecond: 10 },
      },
    });
  }
  return browserClient;
}

export function mapRpcError(message?: string): string {
  if (!message) return "Terjadi kesalahan. Coba lagi.";
  if (message.includes("INVALID_ADMIN_PIN")) return "Master PIN Admin salah.";
  if (message.includes("ADMIN_PIN_LENGTH_INVALID")) return "Master PIN baru harus 4–12 karakter.";
  if (message.includes("PLAYER_HAS_MATCHES")) return "Pemain sudah punya riwayat match. Gunakan Edit / Gabung Nama.";
  if (message.includes("PLAYER_NOT_FOUND")) return "Pemain tidak ditemukan.";
  if (message.includes("INVALID_PIN")) return "PIN salah. Cek lagi PIN 4 digit sesi ini.";
  if (message.includes("PIN_LENGTH_INVALID")) return "PIN harus 4–8 karakter.";
  if (message.includes("TITLE_REQUIRED")) return "Nama sesi tidak boleh kosong.";
  if (message.includes("TITLE_TOO_LONG")) return "Nama sesi maksimal 80 karakter.";
  if (message.includes("PLAYER_NAME_EMPTY")) return "Nama pemain tidak boleh kosong.";
  if (message.includes("INVALID_SCORE")) return "Skor tidak valid untuk target poin sesi ini.";
  if (message.includes("SESSION_LOCKED"))
    return "Sesi sudah terkunci (lewat H+1). Gunakan Master PIN Admin untuk membuka paksa.";
  if (message.includes("SESSION_NOT_FOUND")) return "Sesi tidak ditemukan.";
  if (message.includes("MATCH_NOT_FOUND")) return "Match tidak ditemukan.";
  if (message.includes("TOO_MANY_ATTEMPTS"))
    return "Terlalu banyak percobaan PIN gagal. Tunggu 5 menit lalu coba lagi.";
  if (message.includes("ACTIVE_MATCH_EXISTS"))
    return "Ronde aktif sudah berjalan. Selesaikan dulu sebelum mulai ronde baru.";
  return message;
}

interface AllTimeStandingRow {
  player_id: string;
  name: string;
  avatar_color: string;
  sessions_played: number;
  matches_played: number;
  wins: number;
  losses: number;
  total_points: number;
  avg_points: number | string;
  win_rate: number | string;
  mvp_count: number;
}

interface SessionSummaryRow {
  session_id: string;
  player_count: number;
  completed_rounds: number;
  mvp_name: string | null;
  mvp_avg_points: number | string | null;
}

interface PlayerMatchCountRow {
  player_id: string;
  match_count: number;
}

export function computePriorSkillFromAllTime(
  allTimeRows: Array<{
    player_id: string;
    matches_played: number | string | null;
    total_points?: number | string | null;
    avg_points?: number | string | null;
  }>,
  currentSessionMatches: Match[]
): {
  playerPriorAvg: Record<string, number>;
  playerPriorMatches: Record<string, number>;
} {
  // Subtract completed matches from the current session so prior reflects past sessions only
  const sessionCompleted = new Map<string, { matches: number; points: number }>();
  for (const m of currentSessionMatches) {
    if (m.status !== "completed") continue;
    for (const pid of [m.team_a_p1, m.team_a_p2]) {
      const cur = sessionCompleted.get(pid) ?? { matches: 0, points: 0 };
      cur.matches += 1;
      cur.points += m.score_a;
      sessionCompleted.set(pid, cur);
    }
    for (const pid of [m.team_b_p1, m.team_b_p2]) {
      const cur = sessionCompleted.get(pid) ?? { matches: 0, points: 0 };
      cur.matches += 1;
      cur.points += m.score_b;
      sessionCompleted.set(pid, cur);
    }
  }

  const playerPriorAvg: Record<string, number> = {};
  const playerPriorMatches: Record<string, number> = {};

  for (const row of allTimeRows) {
    const totalMatches = Number(row.matches_played ?? 0);
    if (!Number.isFinite(totalMatches) || totalMatches < 1) continue;

    const rawAvg = Number(row.avg_points ?? NaN);
    const totalPoints =
      row.total_points !== undefined && row.total_points !== null
        ? Number(row.total_points)
        : Number.isFinite(rawAvg)
          ? rawAvg * totalMatches
          : NaN;
    if (!Number.isFinite(totalPoints)) continue;

    const today = sessionCompleted.get(row.player_id);
    const pastMatches = Math.max(0, totalMatches - (today?.matches ?? 0));
    const pastPoints = Math.max(0, totalPoints - (today?.points ?? 0));

    if (pastMatches >= 1) {
      playerPriorAvg[row.player_id] = pastPoints / pastMatches;
      playerPriorMatches[row.player_id] = pastMatches;
    }
  }

  return { playerPriorAvg, playerPriorMatches };
}

export async function fetchHomeData(): Promise<{
  sessions: Session[];
  players: Player[];
  allTimeStandings: AllTimeStanding[];
  sessionSummaries: Record<string, SessionSummary>;
  playerMatchCounts: Record<string, number>;
}> {
  const supabase = getSupabaseClient();
  const [sessionsRes, playersRes, allTimeRes, matchCountsRes] =
    await Promise.all([
      supabase
        .from("sessions")
        .select(SESSION_COLUMNS)
        .order("played_at", { ascending: false })
        .limit(50),
      supabase
        .from("players")
        .select(PLAYER_COLUMNS)
        .order("name", { ascending: true }),
      supabase.rpc("get_all_time_standings"),
      supabase.rpc("get_player_match_counts"),
    ]);

  if (sessionsRes.error) throw new Error(sessionsRes.error.message);
  if (playersRes.error) throw new Error(playersRes.error.message);
  if (allTimeRes.error) throw new Error(allTimeRes.error.message);
  if (matchCountsRes.error) throw new Error(matchCountsRes.error.message);

  const sessions = (sessionsRes.data ?? []) as Session[];
  const sessionIds = sessions.map((s) => s.id);

  const sessionSummaries: Record<string, SessionSummary> = {};
  if (sessionIds.length > 0) {
    const summariesRes = await supabase.rpc("get_session_summaries", {
      p_session_ids: sessionIds,
    });
    if (summariesRes.error) throw new Error(summariesRes.error.message);
    for (const row of (summariesRes.data ?? []) as SessionSummaryRow[]) {
      sessionSummaries[row.session_id] = {
        sessionId: row.session_id,
        playerCount: Number(row.player_count ?? 0),
        completedRounds: Number(row.completed_rounds ?? 0),
        mvpName: row.mvp_name ?? null,
        mvpAvgPoints:
          row.mvp_avg_points === null || row.mvp_avg_points === undefined
            ? null
            : Number(row.mvp_avg_points),
      };
    }
  }

  const allTimeStandings: AllTimeStanding[] = (
    (allTimeRes.data ?? []) as AllTimeStandingRow[]
  ).map((row) => ({
    playerId: row.player_id,
    name: row.name,
    avatarColor: row.avatar_color,
    sessionsPlayed: Number(row.sessions_played ?? 0),
    matchesPlayed: Number(row.matches_played ?? 0),
    wins: Number(row.wins ?? 0),
    losses: Number(row.losses ?? 0),
    totalPoints: Number(row.total_points ?? 0),
    avgPoints: Number(row.avg_points ?? 0),
    winRate: Number(row.win_rate ?? 0),
    mvpCount: Number(row.mvp_count ?? 0),
  }));

  const playerMatchCounts: Record<string, number> = {};
  for (const row of (matchCountsRes.data ?? []) as PlayerMatchCountRow[]) {
    playerMatchCounts[row.player_id] = Number(row.match_count ?? 0);
  }

  return {
    sessions,
    players: (playersRes.data ?? []) as Player[],
    allTimeStandings,
    sessionSummaries,
    playerMatchCounts,
  };
}

export async function fetchPlayerHistory(playerId: string): Promise<{
  matches: Match[];
  sessions: Session[];
}> {
  const supabase = getSupabaseClient();
  const { data: matchData, error: matchErr } = await supabase
    .from("matches")
    .select(MATCH_COLUMNS)
    .eq("status", "completed")
    .or(
      `team_a_p1.eq.${playerId},team_a_p2.eq.${playerId},team_b_p1.eq.${playerId},team_b_p2.eq.${playerId}`
    )
    .order("created_at", { ascending: true });

  if (matchErr) throw new Error(matchErr.message);
  const matches = (matchData ?? []) as Match[];

  const sessionIds = Array.from(new Set(matches.map((m) => m.session_id)));
  if (sessionIds.length === 0) {
    return { matches: [], sessions: [] };
  }

  const { data: sessionData, error: sessionErr } = await supabase
    .from("sessions")
    .select(SESSION_COLUMNS)
    .in("id", sessionIds);

  if (sessionErr) throw new Error(sessionErr.message);

  return {
    matches,
    sessions: (sessionData ?? []) as Session[],
  };
}

export async function rpcAdminResetSessionPin(
  sessionId: string,
  adminPin: string,
  newPin: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("admin_reset_session_pin", {
    p_session_id: sessionId,
    p_admin_pin: adminPin,
    p_new_pin: newPin,
  });
  if (error) throw new Error(mapRpcError(error.message));
}

export async function fetchSessionBundleByCode(
  code: string,
  options?: { includePriorAvg?: boolean }
): Promise<{
  session: Session | null;
  allPlayers: Player[];
  sessionPlayers: SessionPlayer[];
  matches: Match[];
  playerPriorAvg: Record<string, number>;
  playerPriorMatches: Record<string, number>;
}> {
  const includePriorAvg = options?.includePriorAvg ?? true;
  const supabase = getSupabaseClient();

  const { data: sessionData, error: sessionErr } = await supabase
    .from("sessions")
    .select(SESSION_COLUMNS)
    .eq("code", code)
    .maybeSingle();

  if (sessionErr) throw new Error(sessionErr.message);
  if (!sessionData) {
    return {
      session: null,
      allPlayers: [],
      sessionPlayers: [],
      matches: [],
      playerPriorAvg: {},
      playerPriorMatches: {},
    };
  }

  const session = sessionData as Session;

  const [playersRes, spRes, matchesRes, allTimeRes] = await Promise.all([
    supabase
      .from("players")
      .select(PLAYER_COLUMNS)
      .order("name", { ascending: true }),
    supabase
      .from("session_players")
      .select(SESSION_PLAYER_COLUMNS)
      .eq("session_id", session.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("matches")
      .select(MATCH_COLUMNS)
      .eq("session_id", session.id)
      .order("round_number", { ascending: true }),
    includePriorAvg
      ? supabase.rpc("get_all_time_standings")
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (playersRes.error) throw new Error(playersRes.error.message);
  if (spRes.error) throw new Error(spRes.error.message);
  if (matchesRes.error) throw new Error(matchesRes.error.message);

  const matches = (matchesRes.data ?? []) as Match[];
  const { playerPriorAvg, playerPriorMatches } =
    includePriorAvg && !allTimeRes.error && Array.isArray(allTimeRes.data)
      ? computePriorSkillFromAllTime(
          allTimeRes.data as AllTimeStandingRow[],
          matches
        )
      : { playerPriorAvg: {}, playerPriorMatches: {} };

  const allPlayers = (playersRes.data ?? []) as Player[];
  const playersMap = new Map(allPlayers.map((p) => [p.id, p]));
  const sessionPlayers = ((spRes.data ?? []) as SessionPlayer[]).map((sp) => ({
    ...sp,
    player: playersMap.get(sp.player_id),
  }));

  return {
    session,
    allPlayers,
    sessionPlayers,
    matches,
    playerPriorAvg,
    playerPriorMatches,
  };
}

export async function rpcCreateSession(params: {
  title: string;
  pin: string;
  playerNames: string[];
  mode?: SessionMode;
  targetPoints?: number;
  courtsCount?: number;
}): Promise<{ id: string; code: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc("create_session", {
    p_title: params.title,
    p_pin: params.pin,
    p_player_names: params.playerNames,
    p_mode: params.mode ?? "americano",
    p_target_points: params.targetPoints ?? 21,
    p_courts_count: params.courtsCount ?? 1,
  });

  if (error) throw new Error(mapRpcError(error.message));
  return data as { id: string; code: string };
}

export async function rpcVerifySessionPin(
  sessionId: string,
  pin: string
): Promise<boolean> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc("verify_session_pin", {
    p_session_id: sessionId,
    p_pin: pin,
  });

  if (error) throw new Error(mapRpcError(error.message));
  return Boolean(data);
}

export async function rpcAddSessionPlayer(params: {
  sessionId: string;
  pin: string;
  name: string;
  joinedAtRound: number;
}): Promise<{ session_player_id: string; player_id: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc("add_session_player", {
    p_session_id: params.sessionId,
    p_pin: params.pin,
    p_name: params.name,
    p_joined_at_round: params.joinedAtRound,
  });

  if (error) throw new Error(mapRpcError(error.message));
  return data as { session_player_id: string; player_id: string };
}

export async function rpcSetSessionPlayerStatus(params: {
  sessionId: string;
  pin: string;
  playerId: string;
  status: PlayerSessionStatus;
}): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("set_session_player_status", {
    p_session_id: params.sessionId,
    p_pin: params.pin,
    p_player_id: params.playerId,
    p_status: params.status,
  });

  if (error) throw new Error(mapRpcError(error.message));
}

export async function rpcCreateMatch(params: {
  sessionId: string;
  pin: string;
  roundNumber: number;
  courtNumber?: number;
  teamA: [string, string];
  teamB: [string, string];
}): Promise<string> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc("create_match", {
    p_session_id: params.sessionId,
    p_pin: params.pin,
    p_round_number: params.roundNumber,
    p_court_number: params.courtNumber ?? 1,
    p_team_a_p1: params.teamA[0],
    p_team_a_p2: params.teamA[1],
    p_team_b_p1: params.teamB[0],
    p_team_b_p2: params.teamB[1],
  });

  if (error) throw new Error(mapRpcError(error.message));
  return data as string;
}

export async function rpcUpdateMatchScore(params: {
  matchId: string;
  pin: string;
  scoreA: number;
  scoreB: number;
  status?: MatchStatus;
}): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("update_match_score", {
    p_match_id: params.matchId,
    p_pin: params.pin,
    p_score_a: params.scoreA,
    p_score_b: params.scoreB,
    p_status: params.status ?? null,
  });

  if (error) throw new Error(mapRpcError(error.message));
}

export async function rpcUpdateMatchLineup(params: {
  matchId: string;
  pin: string;
  teamA: [string, string];
  teamB: [string, string];
}): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("update_match_lineup", {
    p_match_id: params.matchId,
    p_pin: params.pin,
    p_team_a_p1: params.teamA[0],
    p_team_a_p2: params.teamA[1],
    p_team_b_p1: params.teamB[0],
    p_team_b_p2: params.teamB[1],
  });

  if (error) throw new Error(mapRpcError(error.message));
}

const matchSessionCache = new Map<string, string>();
const MAX_MATCH_SESSION_CACHE = 500;

export async function verifyMatchBelongsToSession(
  matchId: string,
  sessionId: string
): Promise<boolean> {
  const cached = matchSessionCache.get(matchId);
  if (cached !== undefined) {
    return cached === sessionId;
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("matches")
    .select("session_id")
    .eq("id", matchId)
    .maybeSingle();
  if (error || !data) return false;
  const ownerSessionId = (data as { session_id: string }).session_id;
  if (matchSessionCache.size >= MAX_MATCH_SESSION_CACHE) {
    const oldestKey = matchSessionCache.keys().next().value;
    if (oldestKey !== undefined) matchSessionCache.delete(oldestKey);
  }
  matchSessionCache.set(matchId, ownerSessionId);
  return ownerSessionId === sessionId;
}

export async function rpcDeleteMatch(matchId: string, pin: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("delete_match", {
    p_match_id: matchId,
    p_pin: pin,
  });

  if (error) throw new Error(mapRpcError(error.message));
  matchSessionCache.delete(matchId);
}

export async function rpcSetSessionStatus(
  sessionId: string,
  pin: string,
  status: SessionStatus
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("set_session_status", {
    p_session_id: sessionId,
    p_pin: pin,
    p_status: status,
  });

  if (error) throw new Error(mapRpcError(error.message));
}

export async function rpcAdminReopenSession(
  sessionId: string,
  adminPin: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("admin_reopen_session", {
    p_session_id: sessionId,
    p_admin_pin: adminPin,
  });

  if (error) throw new Error(mapRpcError(error.message));
}

export async function rpcAdminRenameSession(
  sessionId: string,
  adminPin: string,
  newTitle: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("admin_rename_session", {
    p_session_id: sessionId,
    p_admin_pin: adminPin,
    p_new_title: newTitle,
  });

  if (error) throw new Error(mapRpcError(error.message));
}

export async function rpcAdminCloseSession(
  sessionId: string,
  adminPin: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("admin_close_session", {
    p_session_id: sessionId,
    p_admin_pin: adminPin,
  });

  if (error) throw new Error(mapRpcError(error.message));
}

export async function rpcDeleteSession(
  sessionId: string,
  adminPin: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("delete_session", {
    p_session_id: sessionId,
    p_admin_pin: adminPin,
  });

  if (error) throw new Error(mapRpcError(error.message));
}

export async function rpcUpdateAdminPin(
  currentPin: string,
  newPin: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("update_admin_pin", {
    p_current_pin: currentPin,
    p_new_pin: newPin,
  });

  if (error) throw new Error(mapRpcError(error.message));
}

export async function rpcVerifyAdminPin(adminPin: string): Promise<boolean> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc("verify_admin_pin", {
    p_admin_pin: adminPin,
  });

  if (error) throw new Error(mapRpcError(error.message));
  return Boolean(data);
}

export async function rpcRenameOrMergePlayer(params: {
  playerId: string;
  newName: string;
  adminPin: string;
}): Promise<{ action: "renamed" | "merged"; player_id: string; name: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc("rename_or_merge_player", {
    p_player_id: params.playerId,
    p_new_name: params.newName,
    p_admin_pin: params.adminPin,
  });

  if (error) throw new Error(mapRpcError(error.message));
  return data as {
    action: "renamed" | "merged";
    player_id: string;
    name: string;
  };
}

export async function rpcDeleteUnusedPlayer(
  playerId: string,
  adminPin: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("delete_unused_player", {
    p_player_id: playerId,
    p_admin_pin: adminPin,
  });

  if (error) throw new Error(mapRpcError(error.message));
}

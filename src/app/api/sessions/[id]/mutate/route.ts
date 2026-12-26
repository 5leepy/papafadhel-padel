import { NextResponse } from "next/server";
import {
  rpcAddSessionPlayer,
  rpcCreateMatch,
  rpcDeleteMatch,
  rpcSetSessionPlayerStatus,
  rpcSetSessionStatus,
  rpcUpdateMatchLineup,
  rpcUpdateMatchScore,
  verifyMatchBelongsToSession,
} from "@/lib/supabase";
import {
  getSessionPinFromCookie,
  revokeSessionCookie,
} from "@/lib/server-auth";
import type { PlayerSessionStatus, SessionStatus } from "@/lib/types";

type SessionMutationBody =
  | {
      action: "create_match";
      roundNumber: number;
      courtNumber?: number;
      teamA: [string, string];
      teamB: [string, string];
    }
  | {
      action: "update_match_score";
      matchId: string;
      scoreA: number;
      scoreB: number;
      status?: "playing" | "completed";
    }
  | {
      action: "update_match_lineup";
      matchId: string;
      teamA: [string, string];
      teamB: [string, string];
    }
  | {
      action: "delete_match";
      matchId: string;
    }
  | {
      action: "add_session_player";
      name: string;
      joinedAtRound: number;
    }
  | {
      action: "set_session_player_status";
      playerId: string;
      status: PlayerSessionStatus;
    }
  | {
      action: "set_session_status";
      status: SessionStatus;
    };

function isNonEmptyString(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

function isNonNegInt(val: unknown): val is number {
  return typeof val === "number" && Number.isInteger(val) && val >= 0;
}

function isPositiveInt(val: unknown): val is number {
  return typeof val === "number" && Number.isInteger(val) && val >= 1;
}

function isValidLineup(
  teamA: unknown,
  teamB: unknown
): teamA is [string, string] {
  if (!Array.isArray(teamA) || !Array.isArray(teamB)) return false;
  if (teamA.length !== 2 || teamB.length !== 2) return false;
  const all = [...teamA, ...teamB];
  if (!all.every(isNonEmptyString)) return false;
  return new Set(all).size === 4;
}

const VALID_PLAYER_STATUSES = new Set<PlayerSessionStatus>([
  "active",
  "paused",
  "left",
]);
const VALID_SESSION_STATUSES = new Set<SessionStatus>(["active", "completed"]);

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: sessionId } = await context.params;
  const pin = await getSessionPinFromCookie(sessionId);

  if (!pin) {
    return NextResponse.json(
      { error: "Sesi pencatat belum aktif. Masukkan PIN sesi.", code: "AUTH_REQUIRED" },
      { status: 401 }
    );
  }

  try {
    const raw = (await request.json()) as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return NextResponse.json(
        { error: "Payload tidak valid." },
        { status: 400 }
      );
    }
    const body = raw as SessionMutationBody;

    switch (body.action) {
      case "create_match": {
        if (
          !isPositiveInt(body.roundNumber) ||
          (body.courtNumber !== undefined && !isPositiveInt(body.courtNumber)) ||
          !isValidLineup(body.teamA, body.teamB)
        ) {
          return NextResponse.json(
            { error: "Komposisi pemain atau nomor ronde tidak valid." },
            { status: 400 }
          );
        }
        const matchId = await rpcCreateMatch({
          sessionId,
          pin,
          roundNumber: body.roundNumber,
          courtNumber: body.courtNumber,
          teamA: body.teamA,
          teamB: body.teamB,
        });
        return NextResponse.json({ ok: true, matchId });
      }
      case "update_match_score": {
        if (
          !isNonEmptyString(body.matchId) ||
          !isNonNegInt(body.scoreA) ||
          !isNonNegInt(body.scoreB) ||
          (body.status !== undefined &&
            body.status !== "playing" &&
            body.status !== "completed")
        ) {
          return NextResponse.json(
            { error: "Skor atau parameter match tidak valid." },
            { status: 400 }
          );
        }
        const owned = await verifyMatchBelongsToSession(body.matchId, sessionId);
        if (!owned) {
          return NextResponse.json(
            { error: "Match bukan milik sesi ini." },
            { status: 403 }
          );
        }
        await rpcUpdateMatchScore({
          matchId: body.matchId,
          pin,
          scoreA: body.scoreA,
          scoreB: body.scoreB,
          status: body.status,
        });
        return NextResponse.json({ ok: true });
      }
      case "update_match_lineup": {
        if (
          !isNonEmptyString(body.matchId) ||
          !isValidLineup(body.teamA, body.teamB)
        ) {
          return NextResponse.json(
            { error: "Komposisi pemain tidak valid." },
            { status: 400 }
          );
        }
        const owned = await verifyMatchBelongsToSession(body.matchId, sessionId);
        if (!owned) {
          return NextResponse.json(
            { error: "Match bukan milik sesi ini." },
            { status: 403 }
          );
        }
        await rpcUpdateMatchLineup({
          matchId: body.matchId,
          pin,
          teamA: body.teamA,
          teamB: body.teamB,
        });
        return NextResponse.json({ ok: true });
      }
      case "delete_match": {
        if (!isNonEmptyString(body.matchId)) {
          return NextResponse.json(
            { error: "ID match tidak valid." },
            { status: 400 }
          );
        }
        const owned = await verifyMatchBelongsToSession(body.matchId, sessionId);
        if (!owned) {
          return NextResponse.json(
            { error: "Match bukan milik sesi ini." },
            { status: 403 }
          );
        }
        await rpcDeleteMatch(body.matchId, pin);
        return NextResponse.json({ ok: true });
      }
      case "add_session_player": {
        if (!isNonEmptyString(body.name) || !isPositiveInt(body.joinedAtRound)) {
          return NextResponse.json(
            { error: "Nama pemain atau ronde masuk tidak valid." },
            { status: 400 }
          );
        }
        const playerId = await rpcAddSessionPlayer({
          sessionId,
          pin,
          name: body.name.trim(),
          joinedAtRound: body.joinedAtRound,
        });
        return NextResponse.json({ ok: true, playerId });
      }
      case "set_session_player_status": {
        if (
          !isNonEmptyString(body.playerId) ||
          !VALID_PLAYER_STATUSES.has(body.status)
        ) {
          return NextResponse.json(
            { error: "Status pemain tidak valid." },
            { status: 400 }
          );
        }
        await rpcSetSessionPlayerStatus({
          sessionId,
          pin,
          playerId: body.playerId,
          status: body.status,
        });
        return NextResponse.json({ ok: true });
      }
      case "set_session_status": {
        if (!VALID_SESSION_STATUSES.has(body.status)) {
          return NextResponse.json(
            { error: "Status sesi tidak valid." },
            { status: 400 }
          );
        }
        await rpcSetSessionStatus(sessionId, pin, body.status);
        return NextResponse.json({ ok: true });
      }
      default:
        return NextResponse.json(
          { error: "Aksi tidak dikenal." },
          { status: 400 }
        );
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memproses aksi sesi.";
    if (message.includes("PIN salah")) {
      await revokeSessionCookie(sessionId);
      return NextResponse.json(
        { error: message, code: "AUTH_REQUIRED" },
        { status: 401 }
      );
    }
    const status = message.includes("Terlalu banyak") ? 429 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

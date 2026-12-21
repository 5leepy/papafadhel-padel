import { NextResponse } from "next/server";
import {
  rpcAddSessionPlayer,
  rpcCreateMatch,
  rpcDeleteMatch,
  rpcSetSessionPlayerStatus,
  rpcSetSessionStatus,
  rpcUpdateMatchLineup,
  rpcUpdateMatchScore,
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
    const body = (await request.json()) as SessionMutationBody;

    switch (body.action) {
      case "create_match": {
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
        await rpcUpdateMatchLineup({
          matchId: body.matchId,
          pin,
          teamA: body.teamA,
          teamB: body.teamB,
        });
        return NextResponse.json({ ok: true });
      }
      case "delete_match": {
        await rpcDeleteMatch(body.matchId, pin);
        return NextResponse.json({ ok: true });
      }
      case "add_session_player": {
        const playerId = await rpcAddSessionPlayer({
          sessionId,
          pin,
          name: body.name,
          joinedAtRound: body.joinedAtRound,
        });
        return NextResponse.json({ ok: true, playerId });
      }
      case "set_session_player_status": {
        await rpcSetSessionPlayerStatus({
          sessionId,
          pin,
          playerId: body.playerId,
          status: body.status,
        });
        return NextResponse.json({ ok: true });
      }
      case "set_session_status": {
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

import { NextResponse } from "next/server";
import {
  rpcAdminCloseSession,
  rpcAdminRenameSession,
  rpcAdminReopenSession,
  rpcAdminResetSessionPin,
  rpcDeleteSession,
  rpcDeleteUnusedPlayer,
  rpcRenameOrMergePlayer,
  rpcUpdateAdminPin,
} from "@/lib/supabase";
import { getClientIp, pinRateLimiter } from "@/lib/rate-limit";
import {
  getAdminPinFromCookie,
  getSessionPinFromCookie,
  grantAdminCookie,
  grantSessionCookie,
  revokeAdminCookie,
} from "@/lib/server-auth";

type AdminMutationBody =
  | { action: "delete_session"; sessionId: string; adminPin?: string }
  | { action: "admin_reopen_session"; sessionId: string; adminPin?: string }
  | {
      action: "admin_rename_session";
      sessionId: string;
      newTitle: string;
      adminPin?: string;
    }
  | { action: "admin_close_session"; sessionId: string; adminPin?: string }
  | {
      action: "admin_reset_session_pin";
      sessionId: string;
      newPin: string;
      adminPin?: string;
    }
  | { action: "update_admin_pin"; currentPin?: string; newPin: string }
  | {
      action: "rename_or_merge_player";
      playerId: string;
      newName: string;
      adminPin?: string;
    }
  | { action: "delete_unused_player"; playerId: string; adminPin?: string };

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limitKey = `admin:${ip}`;

  const gate = pinRateLimiter.check(limitKey);
  if (!gate.allowed) {
    const mins = Math.max(1, Math.ceil(gate.retryAfterMs / 60_000));
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan Master PIN gagal. Coba lagi dalam ${mins} menit.`,
      },
      { status: 429 }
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
    const body = raw as AdminMutationBody;
    const cookiePin = await getAdminPinFromCookie();
    const suppliedPin =
      body.action === "update_admin_pin"
        ? (typeof body.currentPin === "string" ? body.currentPin.trim() : "") ||
          cookiePin
        : (typeof body.adminPin === "string" ? body.adminPin.trim() : "") ||
          cookiePin;

    if (!suppliedPin) {
      return NextResponse.json(
        { error: "Master PIN Admin diperlukan.", code: "ADMIN_AUTH_REQUIRED" },
        { status: 401 }
      );
    }

    switch (body.action) {
      case "delete_session":
        await rpcDeleteSession(body.sessionId, suppliedPin);
        break;
      case "admin_reopen_session":
        await rpcAdminReopenSession(body.sessionId, suppliedPin);
        break;
      case "admin_rename_session": {
        const trimmedTitle =
          typeof body.newTitle === "string" ? body.newTitle.trim() : "";
        if (!trimmedTitle) {
          return NextResponse.json(
            { error: "Nama sesi tidak boleh kosong." },
            { status: 400 }
          );
        }
        if (trimmedTitle.length > 80) {
          return NextResponse.json(
            { error: "Nama sesi maksimal 80 karakter." },
            { status: 400 }
          );
        }
        await rpcAdminRenameSession(body.sessionId, suppliedPin, trimmedTitle);
        break;
      }
      case "admin_close_session":
        await rpcAdminCloseSession(body.sessionId, suppliedPin);
        break;
      case "admin_reset_session_pin": {
        const cleanPin =
          typeof body.newPin === "string" ? body.newPin.trim() : "";
        if (!/^\d{4}$/.test(cleanPin)) {
          return NextResponse.json(
            { error: "PIN sesi baru harus 4 digit angka." },
            { status: 400 }
          );
        }
        await rpcAdminResetSessionPin(body.sessionId, suppliedPin, cleanPin);
        if (await getSessionPinFromCookie(body.sessionId)) {
          await grantSessionCookie(body.sessionId, cleanPin);
        }
        break;
      }
      case "update_admin_pin": {
        const cleanPin =
          typeof body.newPin === "string" ? body.newPin.trim() : "";
        if (cleanPin.length < 4 || cleanPin.length > 12) {
          return NextResponse.json(
            { error: "Master PIN baru harus 4–12 karakter." },
            { status: 400 }
          );
        }
        await rpcUpdateAdminPin(suppliedPin, cleanPin);
        if (cookiePin) {
          await grantAdminCookie(cleanPin);
        }
        break;
      }
      case "rename_or_merge_player": {
        const cleanName =
          typeof body.newName === "string" ? body.newName.trim() : "";
        if (!cleanName) {
          return NextResponse.json(
            { error: "Nama pemain tidak boleh kosong." },
            { status: 400 }
          );
        }
        const result = await rpcRenameOrMergePlayer({
          playerId: body.playerId,
          newName: cleanName,
          adminPin: suppliedPin,
        });
        pinRateLimiter.reset(limitKey);
        return NextResponse.json({ ok: true, result });
      }
      case "delete_unused_player":
        await rpcDeleteUnusedPlayer(body.playerId, suppliedPin);
        break;
      default:
        return NextResponse.json(
          { error: "Aksi admin tidak dikenal." },
          { status: 400 }
        );
    }

    pinRateLimiter.reset(limitKey);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memproses aksi admin.";
    if (message.includes("Master PIN Admin salah")) {
      pinRateLimiter.recordFailure(limitKey);
      await revokeAdminCookie();
      return NextResponse.json(
        { error: message, code: "ADMIN_AUTH_REQUIRED" },
        { status: 401 }
      );
    }
    const status = message.includes("Terlalu banyak") ? 429 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

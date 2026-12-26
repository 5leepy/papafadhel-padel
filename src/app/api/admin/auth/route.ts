import { NextResponse } from "next/server";
import { rpcVerifyAdminPin } from "@/lib/supabase";
import { getClientIp, pinRateLimiter } from "@/lib/rate-limit";
import {
  getAdminPinFromCookie,
  grantAdminCookie,
  revokeAdminCookie,
} from "@/lib/server-auth";

export async function GET() {
  const pin = await getAdminPinFromCookie();
  if (!pin) {
    return NextResponse.json(
      { unlocked: false },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const valid = await rpcVerifyAdminPin(pin);
  if (!valid) {
    await revokeAdminCookie();
    return NextResponse.json(
      { unlocked: false },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { unlocked: true },
    { headers: { "Cache-Control": "no-store" } }
  );
}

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
    const body =
      raw && typeof raw === "object" && !Array.isArray(raw)
        ? (raw as { adminPin?: unknown })
        : {};
    const adminPin =
      typeof body.adminPin === "string" ? body.adminPin.trim() : "";
    if (!adminPin) {
      return NextResponse.json(
        { error: "Masukkan Master PIN Admin." },
        { status: 400 }
      );
    }

    const ok = await rpcVerifyAdminPin(adminPin);
    if (!ok) {
      pinRateLimiter.recordFailure(limitKey);
      return NextResponse.json(
        { error: "Master PIN Admin salah." },
        { status: 401 }
      );
    }

    pinRateLimiter.reset(limitKey);
    await grantAdminCookie(adminPin);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal verifikasi Master PIN.";
    const status = message.includes("Terlalu banyak") ? 429 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE() {
  await revokeAdminCookie();
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { rpcVerifySessionPin } from "@/lib/supabase";
import { getClientIp, pinRateLimiter } from "@/lib/rate-limit";
import {
  getSessionPinFromCookie,
  grantSessionCookie,
  revokeSessionCookie,
} from "@/lib/server-auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const pin = await getSessionPinFromCookie(id);
  if (!pin) {
    return NextResponse.json({ unlocked: false, pin: null });
  }

  const valid = await rpcVerifySessionPin(id, pin);
  if (!valid) {
    await revokeSessionCookie(id);
    return NextResponse.json({ unlocked: false, pin: null });
  }

  return NextResponse.json(
    { unlocked: true, pin },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ip = getClientIp(request);
  const limitKey = `session:${ip}:${id}`;

  const gate = pinRateLimiter.check(limitKey);
  if (!gate.allowed) {
    const mins = Math.max(1, Math.ceil(gate.retryAfterMs / 60_000));
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan PIN gagal. Coba lagi dalam ${mins} menit.`,
      },
      { status: 429 }
    );
  }

  try {
    const raw = (await request.json()) as unknown;
    const body =
      raw && typeof raw === "object" && !Array.isArray(raw)
        ? (raw as { pin?: unknown })
        : {};
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    if (!pin) {
      return NextResponse.json(
        { error: "Masukkan PIN sesi terlebih dahulu." },
        { status: 400 }
      );
    }

    const ok = await rpcVerifySessionPin(id, pin);
    if (!ok) {
      pinRateLimiter.recordFailure(limitKey);
      return NextResponse.json(
        { error: "PIN salah. Minta PIN 4 digit dari host sesi." },
        { status: 401 }
      );
    }

    pinRateLimiter.reset(limitKey);
    await grantSessionCookie(id, pin);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal verifikasi PIN.";
    const status = message.includes("Terlalu banyak") ? 429 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  await revokeSessionCookie(id);
  return NextResponse.json({ ok: true });
}

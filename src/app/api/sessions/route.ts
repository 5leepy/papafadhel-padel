import { NextResponse } from "next/server";
import { rpcCreateSession } from "@/lib/supabase";
import { grantSessionCookie } from "@/lib/server-auth";

export async function POST(request: Request) {
  try {
    const raw = (await request.json()) as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return NextResponse.json(
        { error: "Payload tidak valid." },
        { status: 400 }
      );
    }
    const body = raw as {
      title?: unknown;
      pin?: unknown;
      playerNames?: unknown;
      mode?: unknown;
      targetPoints?: unknown;
      courtsCount?: unknown;
    };

    const title = typeof body.title === "string" ? body.title.trim() : "";
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    const rawNames = Array.isArray(body.playerNames) ? body.playerNames : [];
    const playerNames = rawNames
      .filter((n): n is string => typeof n === "string")
      .map((n) => n.trim())
      .filter(Boolean);

    if (!title) {
      return NextResponse.json(
        { error: "Nama sesi tidak boleh kosong." },
        { status: 400 }
      );
    }
    if (title.length > 80) {
      return NextResponse.json(
        { error: "Nama sesi maksimal 80 karakter." },
        { status: 400 }
      );
    }
    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json(
        { error: "PIN sesi harus 4 digit angka." },
        { status: 400 }
      );
    }
    const uniqueLower = new Set(playerNames.map((n) => n.toLowerCase()));
    if (uniqueLower.size < 4) {
      return NextResponse.json(
        { error: "Minimal 4 pemain berbeda untuk membuat sesi." },
        { status: 400 }
      );
    }

    const mode = body.mode === undefined ? "americano" : body.mode;
    if (mode !== "americano" && mode !== "mexicano") {
      return NextResponse.json(
        { error: "Mode sesi tidak valid." },
        { status: 400 }
      );
    }

    const targetPoints =
      body.targetPoints === undefined ? 21 : body.targetPoints;
    if (
      typeof targetPoints !== "number" ||
      !Number.isInteger(targetPoints) ||
      targetPoints < 1 ||
      targetPoints > 99
    ) {
      return NextResponse.json(
        { error: "Target poin tidak valid." },
        { status: 400 }
      );
    }

    const courtsCount = body.courtsCount === undefined ? 1 : body.courtsCount;
    if (
      typeof courtsCount !== "number" ||
      !Number.isInteger(courtsCount) ||
      courtsCount < 1 ||
      courtsCount > 10
    ) {
      return NextResponse.json(
        { error: "Jumlah lapangan tidak valid." },
        { status: 400 }
      );
    }

    const created = await rpcCreateSession({
      title,
      pin,
      playerNames,
      mode,
      targetPoints,
      courtsCount,
    });

    await grantSessionCookie(created.id, pin);

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal membuat sesi baru.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

import { NextResponse } from "next/server";
import { rpcCreateSession } from "@/lib/supabase";
import { grantSessionCookie } from "@/lib/server-auth";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      title?: string;
      pin?: string;
      playerNames?: string[];
      mode?: "americano" | "mexicano";
      targetPoints?: number;
      courtsCount?: number;
    };

    const title = body.title?.trim() ?? "";
    const pin = body.pin?.trim() ?? "";
    const playerNames = Array.isArray(body.playerNames) ? body.playerNames : [];

    if (!title) {
      return NextResponse.json(
        { error: "Nama sesi tidak boleh kosong." },
        { status: 400 }
      );
    }
    if (pin.length < 4 || pin.length > 8) {
      return NextResponse.json(
        { error: "PIN harus 4–8 karakter." },
        { status: 400 }
      );
    }

    const created = await rpcCreateSession({
      title,
      pin,
      playerNames,
      mode: body.mode ?? "americano",
      targetPoints: body.targetPoints ?? 21,
      courtsCount: body.courtsCount ?? 1,
    });

    await grantSessionCookie(created.id, pin);

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal membuat sesi baru.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

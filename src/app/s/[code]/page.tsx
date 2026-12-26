import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { fetchSessionBundleByCode } from "@/lib/supabase";
import { SessionRoomClient } from "@/components/SessionRoomClient";

export const dynamic = "force-dynamic";

const getCachedSessionBundle = cache((code: string) =>
  fetchSessionBundleByCode(code)
);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const bundle = await getCachedSessionBundle(code);
  if (!bundle.session) {
    return {
      title: "Sesi Tidak Ditemukan — PAPAFADHEL",
    };
  }
  const s = bundle.session;
  const completedRounds = bundle.matches.filter(
    (m) => m.status === "completed"
  ).length;
  const statusLabel = s.status === "completed" ? "Rekap Sesi" : "Live Scoreboard";

  return {
    title: `${s.title} — PAPAFADHEL`,
    description: `${statusLabel} • Americano ${s.target_points} Poin • ${bundle.sessionPlayers.length} Pemain • ${completedRounds} Ronde`,
  };
}

export default async function SessionPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const bundle = await getCachedSessionBundle(code);

  if (!bundle.session) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
        <p className="font-mono text-sm font-bold text-[#D4FF00]">404</p>
        <h1 className="mt-2 text-xl font-extrabold text-white">
          Sesi tidak ditemukan
        </h1>
        <p className="mt-1 text-xs text-[#94A3B8]">
          Cek kembali link sesi PAPAFADHEL yang dibagikan di grup WA.
        </p>
        <Link
          href="/"
          className="mt-5 rounded-xl bg-[#D4FF00] px-5 py-2.5 text-sm font-extrabold text-[#0B1220]"
        >
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  return (
    <SessionRoomClient
      initialSession={bundle.session}
      initialAllPlayers={bundle.allPlayers}
      initialSessionPlayers={bundle.sessionPlayers}
      initialMatches={bundle.matches}
      initialPlayerPriorAvg={bundle.playerPriorAvg}
      initialPlayerPriorMatches={bundle.playerPriorMatches}
    />
  );
}

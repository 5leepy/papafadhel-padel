"use client";

import { Crown } from "lucide-react";
import { ResponsiveSheet } from "./ui/responsive-sheet";

interface ScoringInfoModalProps {
  open: boolean;
  onClose: () => void;
  targetPoints?: number;
  minMatchesForMvp?: number;
}

export function ScoringInfoModal({
  open,
  onClose,
  targetPoints = 21,
  minMatchesForMvp,
}: ScoringInfoModalProps) {
  const serveEvery = targetPoints === 21 ? 5 : targetPoints % 4 === 0 ? 4 : 5;

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Cara Hitung Skor"
      subtitle={`Americano ${targetPoints} Poin • PAPAFADHEL`}
    >
      <div className="space-y-3.5 text-xs leading-relaxed text-[#CBD5E1]">
        <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-3.5">
          <p className="font-bold text-white">
            1. Sistem {targetPoints} Poin &amp; Servis
          </p>
          <p className="mt-1 text-[#8B9BB4]">
            Tiap ronde total skor kedua tim ={" "}
            <strong className="text-white">{targetPoints}</strong> (contoh{" "}
            <span className="font-mono text-white">13–8</span> atau{" "}
            <span className="font-mono text-white">11–10</span>). Skor tim
            langsung masuk ke masing-masing pemain—jadi kalah tipis pun poinnya
            tetap gede! Servis otomatis berganti tiap{" "}
            <strong className="text-white">{serveEvery} poin</strong>.
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-3.5">
          <p className="font-bold text-white">2. Arti Kolom Klasemen</p>
          <ul className="mt-1.5 space-y-1.5 text-[#8B9BB4]">
            <li>
              <span className="font-mono font-bold text-[#D4FF00]">AVG</span> —
              Rata-rata poin per main. Ini{" "}
              <strong className="text-white">patokan utama</strong> biar adil
              buat yang datang telat atau pulang duluan.
            </li>
            <li>
              <span className="font-mono font-bold text-white">PTS</span> —
              Total semua poin yang dikumpulkan.
            </li>
            <li>
              <span className="font-mono font-bold text-white">W–L / WIN</span>{" "}
              — Jumlah atau persentase Menang – Kalah.
            </li>
            <li>
              <span className="font-mono font-bold text-white">GP</span> — Sudah
              main berapa ronde.
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-[#D4FF00]/25 bg-[#D4FF00]/[0.06] p-3.5">
          <p className="flex items-center gap-1.5 font-bold text-[#D4FF00]">
            <Crown className="h-3.5 w-3.5" />
            3. Penentu MVP Sesi
          </p>
          <p className="mt-1 text-[#CBD5E1]">
            Pemain dengan <strong className="text-white">AVG tertinggi</strong>{" "}
            yang sudah main minimal{" "}
            <strong className="text-white">
              {minMatchesForMvp
                ? `${minMatchesForMvp} ronde`
                : "50% ronde sesi (min. 2 ronde)"}
            </strong>{" "}
            (biar yang baru main 1x belum langsung nyalip MVP). Kalau AVG sama,
            dilihat dari Menang terbanyak lalu selisih poin.
          </p>
        </div>
      </div>
    </ResponsiveSheet>
  );
}

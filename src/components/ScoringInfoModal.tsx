"use client";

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
}: ScoringInfoModalProps) {
  const serveEvery = targetPoints === 21 ? 5 : targetPoints % 4 === 0 ? 4 : 5;
  const winEx = targetPoints === 21 ? 14 : Math.ceil(targetPoints * 0.65);
  const loseEx = targetPoints - winEx;

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Sistem Poin"
      subtitle={`Americano ${targetPoints} Poin • PAPAFADHEL`}
      maxWidthClass="max-w-md landscape-nav:max-w-2xl"
    >
      <div className="space-y-3 text-xs leading-relaxed text-[#CBD5E1]">
        {/* 1. Where points come from */}
        <div className="rounded-xl border border-[#D4FF00]/25 bg-[#D4FF00]/[0.05] p-3.5">
          <p className="font-bold text-white">1. Dari Mana Poin Didapat?</p>
          <p className="mt-1 text-[#CBD5E1]">
            1 rally menang = <strong className="text-white">1 poin</strong>{" "}
            (bukan sistem tenis 15–30–40). Tiap ronde dimainkan sampai total
            skor kedua tim ={" "}
            <strong className="text-[#D4FF00]">{targetPoints} poin</strong>.
          </p>
          <p className="mt-1.5 text-[#CBD5E1]">
            <strong className="text-white">
              Skor tim langsung masuk utuh ke kedua pemain di tim itu
            </strong>{" "}
            — kalah tetap dapat poin sesuai skor yang diraih, bukan 0.
          </p>

          <div className="mt-3 rounded-lg border border-white/[0.08] bg-[#070B14] p-3">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
              Contoh hasil ronde {winEx}–{loseEx}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-[#38BDF8]/25 bg-[#38BDF8]/[0.08] px-2.5 py-2">
                <p className="font-mono text-[10px] font-bold text-[#38BDF8]">
                  TIM MENANG ({winEx})
                </p>
                <p className="mt-0.5 text-[11px] font-bold text-white">
                  2 pemain masing-masing{" "}
                  <span className="font-mono text-[#D4FF00]">+{winEx} PTS</span>
                </p>
              </div>
              <div className="rounded-lg border border-[#FB7185]/25 bg-[#FB7185]/[0.08] px-2.5 py-2">
                <p className="font-mono text-[10px] font-bold text-[#FB7185]">
                  TIM KALAH ({loseEx})
                </p>
                <p className="mt-0.5 text-[11px] font-bold text-white">
                  2 pemain tetap{" "}
                  <span className="font-mono text-[#CBD5E1]">+{loseEx} PTS</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 2. AVG vs PTS ranking */}
        <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-3.5">
          <p className="font-bold text-white">
            2. Cara Hitung Peringkat (AVG vs PTS)
          </p>
          <p className="mt-1 text-[#CBD5E1]">
            Tiap ronde pasangan diacak ulang, dan poin tiap ronde terus
            dijumlahkan menjadi <strong className="text-white">PTS</strong>.
          </p>
          <div className="mt-2.5 rounded-lg border border-white/[0.08] bg-[#0F1624] px-3 py-2 font-mono text-[11px] font-bold text-white">
            <span className="text-[#D4FF00]">AVG</span> = Total PTS ÷ Jumlah
            Main (GP)
          </div>
          <p className="mt-2 text-[#94A3B8]">
            AVG jadi patokan utama supaya adil kalau ada yang datang telat,
            istirahat, atau jumlah mainnya beda 1 ronde. Contoh:{" "}
            <span className="font-mono text-white">60 ÷ 5 = 12.0 AVG</span> vs{" "}
            <span className="font-mono text-white">39 ÷ 3 = 13.0 AVG</span>.
          </p>

          <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-white/[0.06] pt-2.5 text-[11px] text-[#94A3B8]">
            <div>
              <span className="font-mono font-bold text-[#D4FF00]">AVG</span> —
              Rata-rata poin/ronde
            </div>
            <div>
              <span className="font-mono font-bold text-white">PTS</span> —
              Total semua poin
            </div>
            <div>
              <span className="font-mono font-bold text-white">W–L / WIN</span>{" "}
              — Menang–kalah
            </div>
            <div>
              <span className="font-mono font-bold text-white">GP</span> —
              Jumlah ronde main
            </div>
          </div>
        </div>

        {/* 3. Serve rotation */}
        <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-3.5">
          <p className="font-bold text-white">3. Aturan Ganti Servis</p>
          <p className="mt-1 text-[#CBD5E1]">
            Servis otomatis berganti tiap{" "}
            <strong className="text-white">{serveEvery} poin</strong>
            {targetPoints === 21
              ? " (lalu pada poin terakhir ke-20 kembali ke tim servis pertama)."
              : "."}
          </p>
        </div>
      </div>
    </ResponsiveSheet>
  );
}

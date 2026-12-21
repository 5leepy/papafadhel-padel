"use client";

import { useState } from "react";
import NumberFlow from "@number-flow/react";
import { ResponsiveSheet } from "./ui/responsive-sheet";

interface QuickScoreModalProps {
  open: boolean;
  onClose: () => void;
  targetPoints: number;
  teamANames: [string, string];
  teamBNames: [string, string];
  initialScoreA: number;
  onSubmit: (
    scoreA: number,
    scoreB: number,
    completeMatch: boolean
  ) => Promise<boolean | void>;
}

export function QuickScoreModal({
  open,
  onClose,
  targetPoints,
  teamANames,
  teamBNames,
  initialScoreA,
  onSubmit,
}: QuickScoreModalProps) {
  const [selectedA, setSelectedA] = useState<number>(initialScoreA);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const scoreB = Math.max(0, targetPoints - selectedA);
  const options = Array.from({ length: targetPoints + 1 }, (_, i) => i);

  const handleConfirm = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const result = await onSubmit(selectedA, scoreB, true);
      if (result !== false) {
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan skor");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title={`Quick Score (${targetPoints} Poin)`}
      subtitle="Pilih skor Tim A — skor Tim B otomatis menyesuaikan"
    >
      <div className="space-y-4">
        {/* Live preview */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#070B14] p-3">
          <div className="text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#38BDF8]">
              Tim A
            </p>
            <p className="truncate text-xs text-[#CBD5E1]">
              {teamANames[0]} & {teamANames[1]}
            </p>
            <p className="mt-1 font-mono text-4xl font-extrabold tabular-nums text-[#38BDF8]">
              <NumberFlow value={selectedA} willChange />
            </p>
          </div>
          <div className="border-l border-white/10 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FB7185]">
              Tim B
            </p>
            <p className="truncate text-xs text-[#CBD5E1]">
              {teamBNames[0]} & {teamBNames[1]}
            </p>
            <p className="mt-1 font-mono text-4xl font-extrabold tabular-nums text-[#FB7185]">
              <NumberFlow value={scoreB} willChange />
            </p>
          </div>
        </div>

        {/* Grid 0..21 */}
        <div>
          <p className="mb-2 text-xs font-medium text-[#94A3B8]">
            Tap poin Tim A:
          </p>
          <div className="grid grid-cols-6 gap-1.5">
            {options.map((n) => {
              const active = n === selectedA;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSelectedA(n)}
                  className={`h-11 rounded-xl font-mono text-sm font-bold tabular-nums transition ${
                    active
                      ? "bg-[#D4FF00] text-[#070B14] shadow-md shadow-[#D4FF00]/20"
                      : "bg-[#162033] text-white hover:bg-white/15"
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
            {errorMsg}
          </p>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={handleConfirm}
          className="w-full rounded-xl bg-[#D4FF00] py-3.5 text-sm font-extrabold text-[#070B14] transition active:scale-[0.98] disabled:opacity-50"
        >
          {saving
            ? "Menyimpan..."
            : `Simpan Skor (${selectedA} - ${scoreB}) & Selesai`}
        </button>
      </div>
    </ResponsiveSheet>
  );
}

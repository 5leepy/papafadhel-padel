"use client";

import {
  ClipboardCopy,
  Clock,
  Flame,
  Lock,
  QrCode,
  Swords,
} from "lucide-react";
import {
  formatLockDeadline,
  type SessionLockState,
  type SessionMatchHighlights,
} from "@/lib/session-lock";

interface SessionRecapHeroProps {
  playedAt: string;
  targetPoints: number;
  totalPlayers: number;
  completedRounds: number;
  lockState: SessionLockState;
  highlights: SessionMatchHighlights;
  getPlayerName: (id: string) => string;
  onCopyWhatsApp: () => void;
  onOpenShareQr: () => void;
}

export function SessionRecapHero({
  playedAt,
  targetPoints,
  totalPlayers,
  completedRounds,
  lockState,
  highlights,
  getPlayerName,
  onCopyWhatsApp,
  onOpenShareQr,
}: SessionRecapHeroProps) {
  const formattedDate = new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(playedAt));

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0F1624] p-4">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D4FF00]/40 to-transparent" />

      {/* Top Status & Date */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {lockState.isLocked ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
            <Lock className="h-3 w-3 text-[#94A3B8]" />
            Final • Terkunci
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
            <Clock className="h-3 w-3" />
            {lockState.lockDeadline
              ? `Koreksi s/d ${formatLockDeadline(lockState.lockDeadline)}`
              : "Masa Koreksi H+1"}
          </span>
        )}

        <span className="font-mono text-[11px] font-semibold text-[#94A3B8]">
          {formattedDate}
        </span>
      </div>

      {/* Summary Metrics */}
      <div className="mt-3.5 grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-white/[0.06] bg-[#070B14] px-3 py-2.5 text-center">
          <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#94A3B8]">
            Pemain
          </p>
          <p className="mt-0.5 font-mono text-lg font-black tabular-nums text-white">
            {totalPlayers}
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.06] bg-[#070B14] px-3 py-2.5 text-center">
          <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#94A3B8]">
            Ronde
          </p>
          <p className="mt-0.5 font-mono text-lg font-black tabular-nums text-[#D4FF00]">
            {completedRounds}
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.06] bg-[#070B14] px-3 py-2.5 text-center">
          <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#94A3B8]">
            Target
          </p>
          <p className="mt-0.5 font-mono text-lg font-black tabular-nums text-white">
            {targetPoints}
          </p>
        </div>
      </div>

      {/* Automatic Match Highlights */}
      {(highlights.biggestWin || highlights.closestMatch) && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {highlights.biggestWin && (() => {
            const { match, winnerSide } = highlights.biggestWin;
            const winP1 =
              winnerSide === "A" ? match.team_a_p1 : match.team_b_p1;
            const winP2 =
              winnerSide === "A" ? match.team_a_p2 : match.team_b_p2;
            const loseP1 =
              winnerSide === "A" ? match.team_b_p1 : match.team_a_p1;
            const loseP2 =
              winnerSide === "A" ? match.team_b_p2 : match.team_a_p2;
            const winScore =
              winnerSide === "A" ? match.score_a : match.score_b;
            const loseScore =
              winnerSide === "A" ? match.score_b : match.score_a;

            return (
              <div className="rounded-2xl border border-[#38BDF8]/20 bg-[#38BDF8]/[0.05] px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-wider text-[#38BDF8]">
                    <Flame className="h-3 w-3" />
                    Menang Telak
                  </span>
                  <span className="font-mono text-[10px] font-black tabular-nums text-white">
                    R{String(match.round_number).padStart(2, "0")} • {winScore}–
                    {loseScore}
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs font-bold">
                  <span className="truncate text-left text-[#CBD5E1]">
                    {getPlayerName(loseP1)}/{getPlayerName(loseP2)}
                  </span>
                  <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#94A3B8]">
                    vs
                  </span>
                  <span className="truncate text-right text-white">
                    {getPlayerName(winP1)}/{getPlayerName(winP2)}
                  </span>
                </div>
              </div>
            );
          })()}

          {highlights.closestMatch && (() => {
            const { match } = highlights.closestMatch;
            const aWon = match.score_a > match.score_b;
            const bWon = match.score_b > match.score_a;
            return (
              <div className="rounded-2xl border border-[#FB7185]/20 bg-[#FB7185]/[0.05] px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-wider text-[#FB7185]">
                    <Swords className="h-3 w-3" />
                    Ronde Tersengit
                  </span>
                  <span className="font-mono text-[10px] font-black tabular-nums text-white">
                    R{String(match.round_number).padStart(2, "0")} •{" "}
                    {match.score_a}–{match.score_b}
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs font-bold">
                  <span
                    className={`truncate text-left ${
                      bWon ? "text-[#CBD5E1]" : "text-white"
                    }`}
                  >
                    {getPlayerName(match.team_a_p1)}/
                    {getPlayerName(match.team_a_p2)}
                  </span>
                  <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#94A3B8]">
                    vs
                  </span>
                  <span
                    className={`truncate text-right ${
                      aWon ? "text-[#CBD5E1]" : "text-white"
                    }`}
                  >
                    {getPlayerName(match.team_b_p1)}/
                    {getPlayerName(match.team_b_p2)}
                  </span>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Primary Recap Actions */}
      <div className="mt-3.5 grid grid-cols-[1fr_auto] gap-2">
        <button
          type="button"
          onClick={onCopyWhatsApp}
          className="flex items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#062413] transition hover:brightness-105 active:scale-[0.98]"
        >
          <ClipboardCopy className="h-3.5 w-3.5" />
          Salin Rekap WA
        </button>
        <button
          type="button"
          onClick={onOpenShareQr}
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-xs font-bold text-white transition hover:border-white/30 active:scale-[0.98]"
        >
          <QrCode className="h-3.5 w-3.5 text-[#38BDF8]" />
          QR
        </button>
      </div>
    </div>
  );
}

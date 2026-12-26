"use client";

import { useId, useMemo, useState } from "react";
import {
  ChevronRight,
  Crown,
  Flame,
  Swords,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  computePlayerProfileStats,
  type SessionTrendPoint,
} from "@/lib/player-stats";
import { getInitials } from "@/lib/format";
import { ResponsiveSheet } from "./ui/responsive-sheet";
import type { Match, Player, Session } from "@/lib/types";

interface PlayerStatsModalProps {
  open: boolean;
  onClose: () => void;
  playerId: string | null;
  players: Player[];
  matches: Match[];
  sessions: Session[];
  scopeLabel: string;
  loading?: boolean;
  error?: string | null;
  onSelectPlayer?: (playerId: string) => void;
}

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      timeZone: "Asia/Jakarta",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function winRateColor(winRate: number): {
  text: string;
  bar: string;
} {
  if (winRate >= 60) {
    return { text: "text-[#D4FF00]", bar: "bg-[#D4FF00]" };
  }
  if (winRate >= 40) {
    return { text: "text-[#CBD5E1]", bar: "bg-[#94A3B8]" };
  }
  return { text: "text-[#FB7185]", bar: "bg-[#FB7185]" };
}

function SessionTrendChart({ trend }: { trend: SessionTrendPoint[] }) {
  const gradId = useId();
  const width = 280;
  const height = 96;
  const padX = 22;
  const padTop = 20;
  const padBottom = 22;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const avgs = trend.map((t) => t.avgPoints);
  const rawMin = Math.min(...avgs, 10.5);
  const rawMax = Math.max(...avgs, 10.5);
  const spread = Math.max(2, rawMax - rawMin);
  const minY = Math.max(0, rawMin - spread * 0.25);
  const maxY = rawMax + spread * 0.25;
  const rangeY = Math.max(1, maxY - minY);

  const toX = (i: number) =>
    trend.length === 1 ? width / 2 : padX + (i / (trend.length - 1)) * innerW;
  const toY = (v: number) => padTop + ((maxY - v) / rangeY) * innerH;

  const points = trend.map((t, i) => ({
    ...t,
    x: toX(i),
    y: toY(t.avgPoints),
  }));

  const refY = toY(10.5);
  const linePoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPoints = [
    `${points[0].x.toFixed(1)},${(height - padBottom).toFixed(1)}`,
    ...points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`),
    `${points[points.length - 1].x.toFixed(1)},${(height - padBottom).toFixed(1)}`,
  ].join(" ");

  const latest = trend[trend.length - 1];
  const prev = trend[trend.length - 2];
  const delta = Number((latest.avgPoints - prev.avgPoints).toFixed(1));

  // Show up to 5 evenly spaced date labels to prevent crowding
  const labelIndices = new Set<number>();
  if (trend.length <= 5) {
    trend.forEach((_, i) => labelIndices.add(i));
  } else {
    labelIndices.add(0);
    labelIndices.add(Math.floor((trend.length - 1) / 2));
    labelIndices.add(trend.length - 1);
  }

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-3">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#94A3B8]">
          Tren AVG per Sesi
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
            delta > 0
              ? "bg-[#D4FF00]/15 text-[#D4FF00]"
              : delta < 0
                ? "bg-[#FB7185]/15 text-[#FB7185]"
                : "bg-white/[0.06] text-[#CBD5E1]"
          }`}
        >
          {delta > 0 ? (
            <TrendingUp className="h-3 w-3" />
          ) : delta < 0 ? (
            <TrendingDown className="h-3 w-3" />
          ) : null}
          {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label={`Grafik tren AVG dari ${trend.length} sesi`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D4FF00" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#D4FF00" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Reference line at 10.5 (half of 21 pts) */}
        <line
          x1={padX}
          y1={refY}
          x2={width - padX}
          y2={refY}
          stroke="rgba(148,163,184,0.28)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <text
          x={padX - 4}
          y={refY + 3}
          textAnchor="end"
          fill="#64748B"
          fontSize="7.5"
          fontFamily="monospace"
        >
          10.5
        </text>

        {/* Area under curve */}
        <polygon points={areaPoints} fill={`url(#${gradId})`} />

        {/* Polyline */}
        <polyline
          points={linePoints}
          fill="none"
          stroke="#D4FF00"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Points & labels */}
        {points.map((p, i) => (
          <g key={p.sessionId}>
            <circle
              cx={p.x}
              cy={p.y}
              r="3.5"
              fill="#070B14"
              stroke="#D4FF00"
              strokeWidth="2"
            />
            <text
              x={p.x}
              y={p.y - 7}
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize="8.5"
              fontWeight="700"
              fontFamily="monospace"
            >
              {p.avgPoints.toFixed(1)}
            </text>
            {labelIndices.has(i) && (
              <text
                x={p.x}
                y={height - 6}
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="8"
                fontFamily="monospace"
              >
                {formatShortDate(p.playedAt)}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function PlayerStatsModal({
  open,
  onClose,
  playerId,
  players,
  matches,
  sessions,
  scopeLabel,
  loading = false,
  error = null,
  onSelectPlayer,
}: PlayerStatsModalProps) {
  const [activeTab, setActiveTab] = useState<"partners" | "opponents">(
    "partners"
  );
  const resetKey = `${open ? "1" : "0"}:${playerId ?? ""}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    if (activeTab !== "partners") {
      setActiveTab("partners");
    }
  }

  const stats = useMemo(() => {
    if (!playerId) return null;
    return computePlayerProfileStats({
      playerId,
      players,
      matches,
      sessions,
    });
  }, [playerId, players, matches, sessions]);

  const subtitle = stats
    ? sessions.length > 1
      ? `${scopeLabel} • ${stats.sessionsPlayed} Sesi`
      : scopeLabel
    : scopeLabel;

  const listItems =
    activeTab === "partners"
      ? (stats?.partners ?? []).map((p) => ({
          id: p.partnerId,
          name: p.name,
          avatarColor: p.avatarColor,
          matches: p.matches,
          wins: p.wins,
          losses: p.losses,
          avgPoints: p.avgPoints,
          winRate: p.winRate,
        }))
      : (stats?.opponents ?? []).map((o) => ({
          id: o.opponentId,
          name: o.name,
          avatarColor: o.avatarColor,
          matches: o.matches,
          wins: o.wins,
          losses: o.losses,
          avgPoints: o.avgPoints,
          winRate: o.winRate,
        }));

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title={stats?.name ?? "Statistik Pemain"}
      subtitle={subtitle}
      maxWidthClass="max-w-md landscape-nav:max-w-2xl"
    >
      {loading ? (
        <div className="space-y-3 py-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="h-16 animate-pulse rounded-xl bg-white/[0.06]" />
            <div className="h-16 animate-pulse rounded-xl bg-white/[0.06]" />
            <div className="h-16 animate-pulse rounded-xl bg-white/[0.06]" />
          </div>
          <div className="h-24 animate-pulse rounded-xl bg-white/[0.06]" />
          <p className="text-center font-mono text-[11px] text-[#94A3B8]">
            Memuat riwayat pertandingan...
          </p>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-6 text-center text-xs font-semibold text-rose-300">
          {error}
        </div>
      ) : !stats || stats.matchesPlayed === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#070B14] px-4 py-8 text-center text-xs text-[#94A3B8]">
          Belum ada pertandingan selesai untuk pemain ini.
        </div>
      ) : (
        <div className="space-y-4 landscape-nav:grid landscape-nav:grid-cols-2 landscape-nav:items-start landscape-nav:gap-4 landscape-nav:space-y-0">
          {/* Left Column: Summary, Highlights, Trend */}
          <div className="space-y-3">
            {/* Streak badge (when >= 2 consecutive W/L) */}
            {stats.currentStreak && (
              <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#070B14] px-3 py-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#94A3B8]">
                  Performa Terakhir
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                    stats.currentStreak.type === "W"
                      ? "bg-[#D4FF00]/15 text-[#D4FF00]"
                      : "bg-[#FB7185]/15 text-[#FB7185]"
                  }`}
                >
                  <Flame className="h-3 w-3" />
                  {stats.currentStreak.count}
                  {stats.currentStreak.type} Streak
                </span>
              </div>
            )}

            {/* 4 KPI Mini Cards */}
            <div className="grid grid-cols-4 gap-2">
              <div className="rounded-xl border border-[#D4FF00]/25 bg-[#D4FF00]/[0.06] px-2 py-2.5 text-center">
                <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  AVG
                </p>
                <p className="mt-0.5 font-mono text-lg font-black tabular-nums leading-tight text-[#D4FF00]">
                  {stats.avgPoints.toFixed(1)}
                </p>
                <p className="mt-0.5 font-mono text-[9px] tabular-nums text-[#94A3B8]">
                  pts/gp
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#070B14] px-2 py-2.5 text-center">
                <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  WIN
                </p>
                <p className="mt-0.5 font-mono text-lg font-black tabular-nums leading-tight text-white">
                  {stats.winRate.toFixed(0)}%
                </p>
                <p className="mt-0.5 font-mono text-[9px] tabular-nums text-[#94A3B8]">
                  {stats.wins}–{stats.losses}
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#070B14] px-2 py-2.5 text-center">
                <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  MAIN
                </p>
                <p className="mt-0.5 font-mono text-lg font-black tabular-nums leading-tight text-white">
                  {stats.matchesPlayed}
                </p>
                <p className="mt-0.5 font-mono text-[9px] tabular-nums text-[#94A3B8]">
                  {stats.totalPoints} pts
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#070B14] px-2 py-2.5 text-center">
                <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  MAX
                </p>
                <p className="mt-0.5 font-mono text-lg font-black tabular-nums leading-tight text-white">
                  {stats.bestScore}
                </p>
                <p className="mt-0.5 font-mono text-[9px] tabular-nums text-[#94A3B8]">
                  {stats.pointDiff >= 0
                    ? `+${stats.pointDiff}`
                    : stats.pointDiff}
                </p>
              </div>
            </div>

            {/* 2 Highlight Cards: Best Partner & Toughest Rival */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Best Partner */}
              <div className="rounded-xl border border-[#D4FF00]/25 bg-[#D4FF00]/[0.05] p-3">
                <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[#D4FF00]">
                  <Crown className="h-3 w-3 shrink-0" />
                  <span className="truncate">Partner Terbaik</span>
                </div>
                {stats.bestPartner ? (
                  <button
                    type="button"
                    disabled={!onSelectPlayer}
                    onClick={() => onSelectPlayer?.(stats.bestPartner!.partnerId)}
                    className="mt-2 flex w-full flex-col items-start text-left transition enabled:hover:opacity-90"
                  >
                    <div className="flex w-full items-center gap-2">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-[#070B14]"
                        style={{
                          backgroundColor: stats.bestPartner.avatarColor,
                        }}
                      >
                        {getInitials(stats.bestPartner.name)}
                      </span>
                      <span className="truncate text-sm font-extrabold text-white">
                        {stats.bestPartner.name}
                      </span>
                    </div>
                    <p className="mt-1.5 font-mono text-xs font-black tabular-nums text-[#D4FF00]">
                      AVG {stats.bestPartner.avgPoints.toFixed(1)}
                    </p>
                    <p className="font-mono text-[10px] tabular-nums text-[#CBD5E1]">
                      {stats.bestPartner.wins}W–{stats.bestPartner.losses}L •{" "}
                      {stats.bestPartner.matches} main
                    </p>
                  </button>
                ) : (
                  <p className="mt-2 text-xs text-[#94A3B8]">
                    Belum cukup data
                  </p>
                )}
              </div>

              {/* Toughest Rival */}
              <div className="rounded-xl border border-[#FB7185]/25 bg-[#FB7185]/[0.05] p-3">
                <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[#FB7185]">
                  <Swords className="h-3 w-3 shrink-0" />
                  <span className="truncate">Musuh Bebuyutan</span>
                </div>
                {stats.toughestRival ? (
                  <button
                    type="button"
                    disabled={!onSelectPlayer}
                    onClick={() =>
                      onSelectPlayer?.(stats.toughestRival!.opponentId)
                    }
                    className="mt-2 flex w-full flex-col items-start text-left transition enabled:hover:opacity-90"
                  >
                    <div className="flex w-full items-center gap-2">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-[#070B14]"
                        style={{
                          backgroundColor: stats.toughestRival.avatarColor,
                        }}
                      >
                        {getInitials(stats.toughestRival.name)}
                      </span>
                      <span className="truncate text-sm font-extrabold text-white">
                        {stats.toughestRival.name}
                      </span>
                    </div>
                    <p className="mt-1.5 font-mono text-xs font-black tabular-nums text-[#FB7185]">
                      Win {stats.toughestRival.winRate.toFixed(0)}%
                    </p>
                    <p className="font-mono text-[10px] tabular-nums text-[#CBD5E1]">
                      {stats.toughestRival.wins}W–{stats.toughestRival.losses}L
                      • AVG {stats.toughestRival.avgPoints.toFixed(1)}
                    </p>
                  </button>
                ) : (
                  <p className="mt-2 text-xs text-[#CBD5E1]">
                    Belum pernah kalah!
                  </p>
                )}
              </div>
            </div>

            {/* Session AVG Trend (when >= 2 sessions) */}
            {stats.sessionTrend.length >= 2 && (
              <SessionTrendChart trend={stats.sessionTrend} />
            )}
          </div>

          {/* Right Column: Partners / Head-to-Head Breakdown */}
          <div className="flex flex-col space-y-2.5">
            {/* Segmented Toggle */}
            <div className="grid grid-cols-2 rounded-full border border-white/10 bg-[#070B14] p-0.5 font-mono text-[11px]">
              <button
                type="button"
                aria-pressed={activeTab === "partners"}
                onClick={() => setActiveTab("partners")}
                className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 font-bold transition ${
                  activeTab === "partners"
                    ? "bg-[#D4FF00] text-[#070B14]"
                    : "text-[#94A3B8] hover:text-white"
                }`}
              >
                <Users className="h-3.5 w-3.5 shrink-0" />
                <span>Partner ({stats.partners.length})</span>
              </button>
              <button
                type="button"
                aria-pressed={activeTab === "opponents"}
                onClick={() => setActiveTab("opponents")}
                className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 font-bold transition ${
                  activeTab === "opponents"
                    ? "bg-[#D4FF00] text-[#070B14]"
                    : "text-[#94A3B8] hover:text-white"
                }`}
              >
                <Swords className="h-3.5 w-3.5 shrink-0" />
                <span>Lawan ({stats.opponents.length})</span>
              </button>
            </div>

            {/* List */}
            {listItems.length === 0 ? (
              <div className="rounded-xl border border-white/[0.06] bg-[#070B14] px-4 py-6 text-center text-xs text-[#94A3B8]">
                Belum ada data.
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto overscroll-contain rounded-xl border border-white/[0.08] bg-[#070B14] divide-y divide-white/[0.05] landscape-nav:max-h-none landscape-nav:overflow-visible">
                {listItems.map((item) => {
                  const tone = winRateColor(item.winRate);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!onSelectPlayer}
                      onClick={() => onSelectPlayer?.(item.id)}
                      className="flex w-full flex-col gap-1.5 px-3 py-2.5 text-left transition enabled:hover:bg-white/[0.04] enabled:active:bg-white/[0.06]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-[#070B14]"
                            style={{ backgroundColor: item.avatarColor }}
                          >
                            {getInitials(item.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-white">
                              {item.name}
                            </p>
                            <p className="font-mono text-[10px] tabular-nums text-[#94A3B8]">
                              {item.wins}W–{item.losses}L • {item.matches} main
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <div className="text-right">
                            <p
                              className={`font-mono text-xs font-black tabular-nums ${tone.text}`}
                            >
                              {item.winRate.toFixed(0)}%
                            </p>
                            <p className="font-mono text-[10px] tabular-nums text-[#CBD5E1]">
                              AVG {item.avgPoints.toFixed(1)}
                            </p>
                          </div>
                          {onSelectPlayer && (
                            <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" />
                          )}
                        </div>
                      </div>

                      <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
                        <div
                          className={`h-full rounded-full transition-all ${tone.bar}`}
                          style={{
                            width: `${Math.max(0, Math.min(100, item.winRate))}%`,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </ResponsiveSheet>
  );
}

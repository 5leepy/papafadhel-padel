"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Crown,
  HelpCircle,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Settings2,
} from "lucide-react";
import { getSessionLockState } from "@/lib/session-lock";
import { generateCreativeSessionTitle } from "@/lib/session-titles";
import {
  formatDateWib,
  formatPlayerName,
  getInitials,
  mergePlayerNames,
} from "@/lib/format";
import { fetchPlayerHistory } from "@/lib/supabase";
import { apiCreateSession } from "@/lib/api-client";
import {
  generateSecurePin,
  purgeLegacyLocalStoragePins,
} from "@/lib/pin-storage";
import { PwaInstallBanner } from "./PwaInstallBanner";
import { ScoringInfoModal } from "./ScoringInfoModal";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "./ui/input-otp";
import { PlayerTagInput } from "./ui/player-tag-input";
import { ResponsiveSheet } from "./ui/responsive-sheet";
import pkg from "../../package.json";

const AdminPanelModal = dynamic(
  () => import("./AdminPanelModal").then((m) => m.AdminPanelModal),
  { ssr: false }
);
const PlayerStatsModal = dynamic(
  () => import("./PlayerStatsModal").then((m) => m.PlayerStatsModal),
  { ssr: false }
);
import type {
  AllTimeStanding,
  Match,
  Player,
  Session,
  SessionSummary,
} from "@/lib/types";

interface HomeClientProps {
  initialSessions: Session[];
  initialPlayers: Player[];
  initialAllTimeStandings: AllTimeStanding[];
  initialSessionSummaries: Record<string, SessionSummary>;
  initialPlayerMatchCounts: Record<string, number>;
}

export function HomeClient({
  initialSessions,
  initialPlayers,
  initialAllTimeStandings,
  initialSessionSummaries,
  initialPlayerMatchCounts,
}: HomeClientProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [scoringInfoOpen, setScoringInfoOpen] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [playerHistory, setPlayerHistory] = useState<{
    playerId: string;
    matches: Match[];
    sessions: Session[];
    error?: string | null;
  } | null>(null);
  const [showAllArchives, setShowAllArchives] = useState(false);

  // Create session form state
  const [title, setTitle] = useState(() => generateCreativeSessionTitle());
  const [pin, setPin] = useState("");
  const [targetPoints, setTargetPoints] = useState(21);
  const [selectedNames, setSelectedNames] = useState<string[]>([]);
  const [playerDraft, setPlayerDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    purgeLegacyLocalStoragePins();
  }, []);

  useEffect(() => {
    if (!selectedPlayerId) return;
    let active = true;
    fetchPlayerHistory(selectedPlayerId)
      .then((res) => {
        if (active) {
          setPlayerHistory({
            playerId: selectedPlayerId,
            matches: res.matches,
            sessions: res.sessions,
            error: null,
          });
        }
      })
      .catch(() => {
        if (active) {
          setPlayerHistory({
            playerId: selectedPlayerId,
            matches: [],
            sessions: [],
            error: "Gagal memuat riwayat pertandingan. Cek koneksi lalu coba lagi.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [selectedPlayerId]);

  const openCreateSheet = () => {
    setErrorMsg(null);
    setPlayerDraft("");
    setTitle(generateCreativeSessionTitle());
    setPin(generateSecurePin());
    setCreateOpen(true);
  };

  const activeSessions = useMemo(
    () => initialSessions.filter((s) => s.status === "active"),
    [initialSessions]
  );

  const completedSessions = useMemo(
    () => initialSessions.filter((s) => s.status === "completed"),
    [initialSessions]
  );

  const hallOfFame = initialAllTimeStandings;

  const toggleExistingPlayer = (name: string) => {
    const norm = name.trim().toLowerCase();
    setSelectedNames((prev) => {
      if (prev.some((n) => n.toLowerCase() === norm)) {
        return prev.filter((n) => n.toLowerCase() !== norm);
      }
      return [...prev, name.trim()];
    });
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const mergedNames = playerDraft.trim()
      ? mergePlayerNames(selectedNames, playerDraft)
      : selectedNames;
    const finalNames = mergedNames.map(formatPlayerName).filter(Boolean);
    if (mergedNames !== selectedNames) {
      setSelectedNames(finalNames);
      setPlayerDraft("");
    }

    if (finalNames.length < 4) {
      setErrorMsg("Minimal 4 pemain untuk mulai.");
      return;
    }

    if (pin.trim().length < 4) {
      setErrorMsg("PIN minimal 4 digit.");
      return;
    }

    setSubmitting(true);
    try {
      const cleanPin = pin.trim();
      const created = await apiCreateSession({
        title: title.trim() || generateCreativeSessionTitle(),
        pin: cleanPin,
        playerNames: finalNames,
        mode: "americano",
        targetPoints,
        courtsCount: 1,
      });

      setCreateOpen(false);
      router.push(`/s/${created.code}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal membuat sesi baru."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="court-backdrop min-h-dvh">
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pb-14 pt-7 landscape-nav:max-w-3xl landscape-nav:px-safe landscape-compact:pb-8 landscape-compact:pt-4">
        {/* Editorial Sport Header */}
        <header className="flex items-end justify-between gap-2 border-b border-white/[0.08] pb-5 landscape-compact:pb-3 sm:gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#D4FF00]" />
              <span className="truncate font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#94A3B8] sm:text-[11px] sm:tracking-[0.26em]">
                AMERICANO • 21 PTS
              </span>
            </div>
            <h1 className="mt-1.5 truncate text-2xl font-black tracking-[-0.03em] text-white landscape-compact:text-2xl sm:text-3xl">
              PAPAFADHEL
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setAdminPanelOpen(true)}
              aria-label="Admin Panel (Master PIN)"
              title="Admin Panel (Master PIN)"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#0F1624] text-[#8B9BB4] transition hover:border-white/25 hover:text-white sm:h-11 sm:w-11"
            >
              <Settings2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={openCreateSheet}
              className="flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#D4FF00] px-3.5 text-[11px] font-black uppercase tracking-wider text-[#070B14] transition hover:brightness-105 active:scale-95 sm:h-11 sm:gap-1.5 sm:px-5 sm:text-xs"
            >
              <Plus className="h-3.5 w-3.5 stroke-[3] sm:h-4 sm:w-4" />
              Sesi Baru
            </button>
          </div>
        </header>

        {/* Smart PWA Install Banner (auto-hides when installed) */}
        <PwaInstallBanner />

        {/* Active Sessions */}
        <section className="mt-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#8B9BB4]">
              On Court
            </h2>
            {activeSessions.length > 0 && (
              <span className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#D4FF00]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#D4FF00]" />
                {activeSessions.length} LIVE
              </span>
            )}
          </div>

          {activeSessions.length === 0 ? (
            <button
              type="button"
              onClick={openCreateSheet}
              className="group flex w-full items-center justify-between rounded-2xl border border-white/[0.08] bg-[#0F1624] p-5 text-left transition hover:border-[#D4FF00]/40"
            >
              <div>
                <p className="text-base font-extrabold text-white">
                  Belum ada sesi aktif
                </p>
                <p className="mt-0.5 text-xs text-[#8B9BB4]">
                  Tap untuk mulai sesi Americano 21 poin
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#D4FF00] transition group-hover:bg-[#D4FF00] group-hover:text-[#070B14]">
                <Plus className="h-5 w-5" />
              </div>
            </button>
          ) : (
            <div className="space-y-2.5">
              {activeSessions.map((s) => (
                <Link
                  key={s.id}
                  href={`/s/${s.code}`}
                  className="group relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0F1624] p-4 transition hover:border-[#D4FF00]/60 active:scale-[0.99]"
                >
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-[#D4FF00]" />
                  <div className="min-w-0 pl-1.5">
                    <div className="flex items-center gap-2 font-mono text-[11px] text-[#8B9BB4]">
                      <span className="font-bold text-[#D4FF00]">LIVE</span>
                      <span>•</span>
                      <span>{s.target_points} PTS</span>
                      <span>•</span>
                      <span>{initialSessionSummaries[s.id]?.playerCount ?? 0} PEMAIN</span>
                    </div>
                    <h3 className="mt-1 truncate text-lg font-extrabold tracking-tight text-white">
                      {s.title}
                    </h3>
                    <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                      {initialSessionSummaries[s.id]?.completedRounds ?? 0} ronde selesai
                    </p>
                  </div>

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D4FF00] text-[#070B14] transition group-hover:scale-105">
                    <ArrowUpRight className="h-5 w-5 stroke-[2.5]" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Hall of Fame */}
        <section className="mt-9">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="whitespace-nowrap font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#8B9BB4] sm:tracking-[0.2em]">
              Leaderboard All-Time
            </h2>
            <button
              type="button"
              onClick={() => setScoringInfoOpen(true)}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-white/10 bg-[#0F1624] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#8B9BB4] transition hover:border-white/25 hover:text-white"
            >
              <HelpCircle className="h-3 w-3 shrink-0 text-[#D4FF00]" />
              <span>
                Cara Hitung<span className="hidden min-[380px]:inline"> Poin</span>
              </span>
            </button>
          </div>

          {hallOfFame.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.06] bg-[#0F1624]/60 px-4 py-6 text-center text-xs text-[#64748B]">
              Belum ada rekor pertandingan.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0F1624]">
              <div className="grid grid-cols-[2rem_1fr_3.1rem_2.9rem_2.2rem] items-center border-b border-white/[0.06] px-3.5 py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] sm:px-4">
                <span>RK</span>
                <span>PLAYER</span>
                <span className="text-right">AVG</span>
                <span className="text-right">WIN</span>
                <span className="text-right">GP</span>
              </div>
              <div className="divide-y divide-white/[0.05]">
                {hallOfFame.slice(0, 15).map((p, idx) => {
                  const rankStr = String(idx + 1).padStart(2, "0");
                  const rankColor =
                    idx === 0
                      ? "text-[#D4FF00]"
                      : idx === 1
                        ? "text-slate-200"
                        : idx === 2
                          ? "text-amber-400"
                          : "text-[#94A3B8]";

                  return (
                    <button
                      key={p.playerId}
                      type="button"
                      onClick={() => setSelectedPlayerId(p.playerId)}
                      className="grid w-full grid-cols-[2rem_1fr_3.1rem_2.9rem_2.2rem] items-center px-3.5 py-3 text-left text-sm transition hover:bg-white/[0.04] active:bg-white/[0.06] sm:px-4"
                    >
                      <span
                        className={`font-mono text-xs font-black tabular-nums ${rankColor}`}
                      >
                        {rankStr}
                      </span>
                      <div className="flex min-w-0 items-center gap-1.5 pr-1 sm:gap-2 sm:pr-1.5">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-[#070B14]"
                          style={{ backgroundColor: p.avatarColor }}
                        >
                          {getInitials(p.name)}
                        </span>
                        <span className="truncate font-bold text-white">
                          {p.name}
                        </span>
                        {p.mvpCount > 0 && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#D4FF00]/15 px-1 py-0.5 font-mono text-[10px] font-bold text-[#D4FF00]">
                            <Crown className="h-2.5 w-2.5" />
                            {p.mvpCount}
                          </span>
                        )}
                        <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-[#64748B] sm:block" />
                      </div>
                      <span className="text-right font-mono font-extrabold tabular-nums text-white">
                        {p.avgPoints.toFixed(1)}
                      </span>
                      <span className="text-right font-mono text-xs tabular-nums text-[#CBD5E1]">
                        {p.winRate.toFixed(0)}%
                      </span>
                      <span className="text-right font-mono text-xs tabular-nums text-[#94A3B8]">
                        {p.matchesPlayed}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="border-t border-white/[0.05] px-3.5 py-2 text-center font-mono text-[10px] text-[#94A3B8] sm:px-4">
                Tap nama pemain untuk detail partner, rival &amp; tren AVG
              </p>
            </div>
          )}
        </section>

        {/* Past Sessions */}
        {completedSessions.length > 0 && (
          <section className="mt-9">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#8B9BB4]">
                Arsip Sesi
              </h2>
              <span className="font-mono text-[10px] font-semibold text-[#94A3B8]">
                {completedSessions.length} SESI
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 landscape-nav:grid-cols-2">
              {(showAllArchives
                ? completedSessions
                : completedSessions.slice(0, 10)
              ).map((s) => {
                const summary = initialSessionSummaries[s.id];
                const mvp =
                  summary?.mvpName && summary.mvpAvgPoints !== null
                    ? { name: summary.mvpName, avgPoints: summary.mvpAvgPoints }
                    : null;
                const lockState = getSessionLockState(s);
                const playerCount = summary?.playerCount ?? 0;
                const roundCount = summary?.completedRounds ?? 0;

                return (
                  <Link
                    key={s.id}
                    href={`/s/${s.code}`}
                    className="group block rounded-2xl border border-white/[0.08] bg-[#0F1624] px-4 py-3.5 transition hover:border-white/20 hover:bg-[#131C2E] active:scale-[0.99]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-extrabold text-white">
                            {s.title}
                          </p>
                          {lockState.inGracePeriod ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-amber-300">
                              <Clock className="h-2.5 w-2.5" />
                              Koreksi
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#64748B]">
                              <Lock className="h-2.5 w-2.5" />
                              Final
                            </span>
                          )}
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                          {formatDateWib(s.played_at, {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}{" "}
                          • {playerCount} Pemain • {roundCount} Ronde
                        </p>
                      </div>

                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.06] bg-white/[0.03] text-[#64748B] transition group-hover:border-white/20 group-hover:text-white">
                        <ArrowUpRight className="h-4 w-4" />
                      </div>
                    </div>

                    {mvp && (
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-400/15 bg-amber-400/[0.05] px-3 py-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300/80">
                            MVP
                          </span>
                          <span className="truncate text-xs font-bold text-white">
                            {mvp.name}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-black tabular-nums text-amber-300">
                          {mvp.avgPoints.toFixed(1)}{" "}
                          <span className="text-[9px] font-semibold text-amber-300/70">
                            AVG
                          </span>
                        </span>
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>

            {completedSessions.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAllArchives((prev) => !prev)}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0F1624] py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#8B9BB4] transition hover:border-white/20 hover:text-white"
              >
                {showAllArchives ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    Tampilkan Lebih Sedikit
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    Lihat Semua Arsip ({completedSessions.length})
                  </>
                )}
              </button>
            )}
          </section>
        )}

        {/* Subtle Version Footer */}
        <footer className="mt-auto pt-12 text-center font-mono text-[10px] uppercase tracking-[0.24em] text-[#475569]">
          PAPAFADHEL • v{pkg.version.split(".").slice(0, 2).join(".")}
        </footer>

        {/* Admin Panel Modal */}
        <AdminPanelModal
          open={adminPanelOpen}
          onClose={() => setAdminPanelOpen(false)}
          players={initialPlayers}
          playerMatchCounts={initialPlayerMatchCounts}
          sessions={initialSessions}
          onUpdated={() => {
            router.refresh();
          }}
        />

        {/* Scoring Info Modal */}
        <ScoringInfoModal
          open={scoringInfoOpen}
          onClose={() => setScoringInfoOpen(false)}
          targetPoints={21}
        />

        {/* Create Session Sheet */}
        <ResponsiveSheet
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          title="Sesi Baru"
          subtitle="Americano 21 poin • Pemain telat bisa menyusul"
          maxWidthClass="max-w-md landscape-nav:max-w-2xl"
          footer={
            <div className="space-y-2">
              {errorMsg && (
                <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
                  {errorMsg}
                </p>
              )}
              <button
                type="submit"
                form="create-session-form"
                disabled={submitting}
                className="w-full rounded-xl bg-[#D4FF00] py-3 text-sm font-black uppercase tracking-wider text-[#070B14] transition active:scale-[0.98] disabled:opacity-50 landscape-compact:py-2.5"
              >
                {submitting ? "Membuat..." : "Mulai Sesi"}
              </button>
            </div>
          }
        >
          <form
            id="create-session-form"
            onSubmit={handleCreateSession}
            className="space-y-4 landscape-compact:space-y-3"
          >
            <div className="grid grid-cols-1 gap-4 landscape-nav:grid-cols-2 landscape-nav:items-start landscape-compact:gap-3">
              <div className="space-y-3.5 landscape-compact:space-y-2.5">
                <div>
                  <label
                    htmlFor="session-title"
                    className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                  >
                    Nama Sesi
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="session-title"
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Mabar Jumat Malam"
                      className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#070B14] px-3.5 py-2.5 text-base text-white placeholder-[#64748B] focus:border-[#D4FF00] focus:outline-none sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setTitle((prev) =>
                          generateCreativeSessionTitle({ previousTitle: prev })
                        )
                      }
                      title="Acak nama sesi"
                      aria-label="Acak nama sesi"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#162033] text-[#8B9BB4] hover:text-white"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[#CBD5E1]">
                      <KeyRound className="h-3.5 w-3.5 text-[#D4FF00]" />
                      PIN Pencatat
                    </label>
                    <div className="flex items-center gap-1">
                      <InputOTP
                        maxLength={4}
                        value={pin}
                        onChange={(val) => setPin(val)}
                        autoComplete="off"
                        enterKeyHint="done"
                        aria-label="PIN Pencatat 4 digit"
                        containerClassName="justify-start gap-1"
                      >
                        <InputOTPGroup className="gap-1">
                          <InputOTPSlot index={0} className="h-10 w-7 rounded-lg text-sm sm:w-8" />
                          <InputOTPSlot index={1} className="h-10 w-7 rounded-lg text-sm sm:w-8" />
                          <InputOTPSlot index={2} className="h-10 w-7 rounded-lg text-sm sm:w-8" />
                          <InputOTPSlot index={3} className="h-10 w-7 rounded-lg text-sm sm:w-8" />
                        </InputOTPGroup>
                      </InputOTP>
                      <button
                        type="button"
                        onClick={() => setPin(generateSecurePin())}
                        title="Acak PIN"
                        aria-label="Acak PIN"
                        className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#162033] text-[#8B9BB4] hover:text-white"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label
                      htmlFor="session-target-points"
                      className="mb-1.5 block truncate text-xs font-semibold text-[#CBD5E1]"
                    >
                      Target Poin
                    </label>
                    <select
                      id="session-target-points"
                      value={targetPoints}
                      onChange={(e) => setTargetPoints(Number(e.target.value))}
                      className="h-10 w-full whitespace-nowrap rounded-xl border border-white/10 bg-[#070B14] px-2.5 font-mono text-sm font-bold text-white focus:border-[#D4FF00] focus:outline-none"
                    >
                      <option value={21}>21 PTS</option>
                      <option value={16}>16 PTS</option>
                      <option value={24}>24 PTS</option>
                      <option value={32}>32 PTS</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-3.5 landscape-compact:space-y-2.5">
                {initialPlayers.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-[#CBD5E1]">
                      Member PAPAFADHEL:
                    </p>
                    <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto overscroll-contain pr-1 landscape-compact:max-h-20">
                      {initialPlayers.map((p) => {
                        const active = selectedNames.some(
                          (n) => n.toLowerCase() === p.name.toLowerCase()
                        );
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => toggleExistingPlayer(p.name)}
                            className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                              active
                                ? "bg-[#D4FF00] text-[#070B14]"
                                : "border border-white/10 bg-[#070B14] text-[#CBD5E1] hover:border-white/30"
                            }`}
                          >
                            {active ? "✓ " : "+ "}
                            {p.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]">
                    Daftar Pemain ({selectedNames.length} dipilih • koma / Enter)
                  </label>
                  <PlayerTagInput
                    value={selectedNames}
                    onChange={(next) =>
                      setSelectedNames(next.map(formatPlayerName).filter(Boolean))
                    }
                    onDraftChange={setPlayerDraft}
                    suggestions={initialPlayers.map((p) => p.name)}
                    placeholder="Fadhel, Budi, Andi, Raka..."
                  />
                </div>
              </div>
            </div>
          </form>
        </ResponsiveSheet>

        {/* Player Profile Stats Modal */}
        <PlayerStatsModal
          open={selectedPlayerId !== null}
          onClose={() => setSelectedPlayerId(null)}
          playerId={selectedPlayerId}
          players={initialPlayers}
          matches={
            playerHistory?.playerId === selectedPlayerId
              ? playerHistory.matches
              : []
          }
          sessions={
            playerHistory?.playerId === selectedPlayerId
              ? playerHistory.sessions
              : initialSessions
          }
          loading={
            selectedPlayerId !== null &&
            playerHistory?.playerId !== selectedPlayerId
          }
          error={
            playerHistory?.playerId === selectedPlayerId
              ? (playerHistory.error ?? null)
              : null
          }
          scopeLabel="Statistik All-Time"
          onSelectPlayer={setSelectedPlayerId}
        />
      </div>
    </div>
  );
}

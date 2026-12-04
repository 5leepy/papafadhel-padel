"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Crown,
  Edit3,
  Flag,
  History,
  KeyRound,
  Lock,
  Maximize2,
  Play,
  RotateCcw,
  Share2,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Trophy,
  Unlock,
  UserPlus,
  Users,
} from "lucide-react";
import {
  generateNextAmericanoMatch,
  getPlayerQueueStats,
  lineupSignature,
} from "@/lib/americano";
import { computeSessionStandings } from "@/lib/standings";
import { formatWhatsAppRecap } from "@/lib/whatsapp";
import {
  fetchSessionBundleByCode,
  getSupabaseClient,
  rpcAddSessionPlayer,
  rpcCreateMatch,
  rpcDeleteMatch,
  rpcSetSessionPlayerStatus,
  rpcSetSessionStatus,
  rpcUpdateMatchLineup,
  rpcUpdateMatchScore,
  rpcVerifySessionPin,
} from "@/lib/supabase";
import {
  clearSessionPin,
  getSavedSessionPin,
  saveSessionPin,
} from "@/lib/pin-storage";
import { DeleteSessionModal } from "./DeleteSessionModal";
import { FullScreenScoreboard } from "./FullScreenScoreboard";
import { ModalDialog } from "./ModalDialog";
import { QuickScoreModal } from "./QuickScoreModal";
import type {
  Match,
  Player,
  PlayerSessionStatus,
  Session,
  SessionPlayer,
} from "@/lib/types";

interface SessionRoomClientProps {
  initialSession: Session;
  initialAllPlayers: Player[];
  initialSessionPlayers: SessionPlayer[];
  initialMatches: Match[];
}

type TabKey = "court" | "standings" | "players" | "history";

export function SessionRoomClient({
  initialSession,
  initialAllPlayers,
  initialSessionPlayers,
  initialMatches,
}: SessionRoomClientProps) {
  const router = useRouter();
  const [session, setSession] = useState<Session>(initialSession);
  const [allPlayers, setAllPlayers] = useState<Player[]>(initialAllPlayers);
  const [sessionPlayers, setSessionPlayers] = useState<SessionPlayer[]>(
    initialSessionPlayers
  );
  const [matches, setMatches] = useState<Match[]>(initialMatches);

  const [activeTab, setActiveTab] = useState<TabKey>("court");
  const [pin, setPin] = useState<string | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingPin, setVerifyingPin] = useState(false);

  const [fullScreenOpen, setFullScreenOpen] = useState(false);
  const [quickScoreOpen, setQuickScoreOpen] = useState(false);
  const [editingHistoryMatch, setEditingHistoryMatch] = useState<Match | null>(
    null
  );
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [endSessionModalOpen, setEndSessionModalOpen] = useState(false);
  const [deleteSessionModalOpen, setDeleteSessionModalOpen] = useState(false);

  const [sortBy, setSortBy] = useState<"avg" | "total">("avg");
  const [newPlayerName, setNewPlayerName] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [recentShuffles, setRecentShuffles] = useState<string[]>([]);

  // Inline swipe tracking for court cards
  const inlinePointerRef = useRef<{
    team: "A" | "B";
    x: number;
    y: number;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Reload session bundle from Supabase
  const refreshSession = useCallback(async () => {
    try {
      const bundle = await fetchSessionBundleByCode(session.code);
      if (bundle.session) {
        setSession(bundle.session);
        setAllPlayers(bundle.allPlayers);
        setSessionPlayers(bundle.sessionPlayers);
        setMatches(bundle.matches);
      }
    } catch {
      // Silent background sync retry
    }
  }, [session.code]);

  // Load saved PIN on mount
  useEffect(() => {
    const saved = getSavedSessionPin(session.id);
    if (!saved) return;
    rpcVerifySessionPin(session.id, saved)
      .then((ok) => {
        if (ok) setPin(saved);
        else clearSessionPin(session.id);
      })
      .catch(() => {});
  }, [session.id]);

  // Subscribe to Supabase Realtime updates
  useEffect(() => {
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`session-${session.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "matches",
          filter: `session_id=eq.${session.id}`,
        },
        () => {
          refreshSession();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "session_players",
          filter: `session_id=eq.${session.id}`,
        },
        () => {
          refreshSession();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "sessions",
          filter: `id=eq.${session.id}`,
        },
        () => {
          refreshSession();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session.id, refreshSession]);

  const playersMap = useMemo(
    () => new Map(allPlayers.map((p) => [p.id, p])),
    [allPlayers]
  );

  const getPlayerName = useCallback(
    (playerId: string) => playersMap.get(playerId)?.name ?? "Pemain",
    [playersMap]
  );

  const activeMatch = useMemo(
    () => matches.find((m) => m.status === "playing") ?? null,
    [matches]
  );

  const completedMatches = useMemo(
    () =>
      matches
        .filter((m) => m.status === "completed")
        .sort((a, b) => b.round_number - a.round_number),
    [matches]
  );

  const activePlayers = useMemo(
    () => sessionPlayers.filter((sp) => sp.status === "active"),
    [sessionPlayers]
  );

  const queueStats = useMemo(
    () => getPlayerQueueStats(sessionPlayers, matches),
    [sessionPlayers, matches]
  );

  const { standings, minMatchesForMvp } = useMemo(
    () => computeSessionStandings(sessionPlayers, playersMap, matches),
    [sessionPlayers, playersMap, matches]
  );

  const displayedStandings = useMemo(() => {
    if (sortBy === "avg") return standings;
    return [...standings].sort((a, b) => {
      if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
      return b.avgPoints - a.avgPoints;
    });
  }, [standings, sortBy]);

  const restingPlayers = useMemo(() => {
    if (!activeMatch) return activePlayers;
    const playingIds = new Set([
      activeMatch.team_a_p1,
      activeMatch.team_a_p2,
      activeMatch.team_b_p1,
      activeMatch.team_b_p2,
    ]);
    return activePlayers.filter((sp) => !playingIds.has(sp.player_id));
  }, [activeMatch, activePlayers]);

  const availableDirectoryPlayers = useMemo(() => {
    const inSession = new Set(sessionPlayers.map((sp) => sp.player_id));
    return allPlayers.filter((p) => !inSession.has(p.id));
  }, [allPlayers, sessionPlayers]);

  const canEdit = Boolean(pin);

  const requirePin = (): string | null => {
    if (pin) return pin;
    setPinError(null);
    setPinModalOpen(true);
    return null;
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setVerifyingPin(true);
    try {
      const ok = await rpcVerifySessionPin(session.id, pinInput.trim());
      if (!ok) {
        setPinError("PIN salah. Minta PIN 4 digit dari host sesi ini.");
        return;
      }
      const clean = pinInput.trim();
      setPin(clean);
      saveSessionPin(session.id, clean);
      setPinInput("");
      setPinModalOpen(false);
      showToast("Akses pencatat skor terbuka!");
    } catch (err) {
      setPinError(err instanceof Error ? err.message : "Gagal verifikasi PIN.");
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleShareLink = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const text = `🎾 Gabung live scoreboard PAPAFADHEL Padel — *${session.title}*\n${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: session.title, text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      showToast("Link sesi disalin! Tinggal paste ke grup WA.");
    } catch {
      showToast("Gagal menyalin link.");
    }
  };

  const handleCopyWhatsAppRecap = async () => {
    const recap = formatWhatsAppRecap({
      session,
      standings,
      matches,
      minMatchesForMvp,
    });
    try {
      await navigator.clipboard.writeText(recap);
      showToast("Rekap WA tersalin! Siap paste ke grup PAPAFADHEL.");
    } catch {
      showToast("Gagal menyalin rekap.");
    }
  };

  const handleStartNextRound = async () => {
    const currentPin = requirePin();
    if (!currentPin) return;

    const proposed = generateNextAmericanoMatch(sessionPlayers, matches);
    if (!proposed) {
      showToast("Minimal 4 pemain aktif untuk memulai ronde.");
      return;
    }

    const nextRoundNumber =
      matches.reduce((max, m) => Math.max(max, m.round_number), 0) + 1;

    setBusyAction("next-round");
    try {
      await rpcCreateMatch({
        sessionId: session.id,
        pin: currentPin,
        roundNumber: nextRoundNumber,
        courtNumber: 1,
        teamA: proposed.teamA,
        teamB: proposed.teamB,
      });
      setRecentShuffles([proposed.signature]);
      await refreshSession();
      showToast(`Ronde ${nextRoundNumber} dimulai!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal membuat ronde.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleReshuffleActiveMatch = async () => {
    const currentPin = requirePin();
    if (!currentPin || !activeMatch) return;

    const pastMatches = matches.filter((m) => m.id !== activeMatch.id);
    const currentSig = lineupSignature(
      [activeMatch.team_a_p1, activeMatch.team_a_p2],
      [activeMatch.team_b_p1, activeMatch.team_b_p2]
    );
    const excluded = Array.from(new Set([...recentShuffles, currentSig]));

    const proposed = generateNextAmericanoMatch(sessionPlayers, pastMatches, {
      excludeSignatures: excluded,
    });
    if (!proposed) {
      showToast("Tidak cukup pemain aktif untuk acak ulang.");
      return;
    }

    setBusyAction("reshuffle");
    try {
      await rpcUpdateMatchLineup({
        matchId: activeMatch.id,
        pin: currentPin,
        teamA: proposed.teamA,
        teamB: proposed.teamB,
      });
      setRecentShuffles((prev) => [...prev.slice(-5), proposed.signature]);
      await refreshSession();
      showToast("Komposisi pemain diacak ulang.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal acak ulang.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleLiveScoreChange = async (nextA: number, nextB: number) => {
    const currentPin = requirePin();
    if (!currentPin || !activeMatch) return;
    if (
      nextA < 0 ||
      nextB < 0 ||
      nextA + nextB > session.target_points
    ) {
      return;
    }

    // Optimistic update for snappy courtside tap feel
    setMatches((prev) =>
      prev.map((m) =>
        m.id === activeMatch.id
          ? { ...m, score_a: nextA, score_b: nextB }
          : m
      )
    );

    try {
      await rpcUpdateMatchScore({
        matchId: activeMatch.id,
        pin: currentPin,
        scoreA: nextA,
        scoreB: nextB,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal update skor.");
      await refreshSession();
    }
  };

  const handleCompleteActiveMatch = async (
    scoreA?: number,
    scoreB?: number
  ) => {
    const currentPin = requirePin();
    if (!currentPin || !activeMatch) return;

    const finalA = scoreA ?? activeMatch.score_a;
    const finalB = scoreB ?? activeMatch.score_b;

    setBusyAction("complete-match");
    try {
      await rpcUpdateMatchScore({
        matchId: activeMatch.id,
        pin: currentPin,
        scoreA: finalA,
        scoreB: finalB,
        status: "completed",
      });
      setFullScreenOpen(false);
      await refreshSession();
      showToast(`Ronde ${activeMatch.round_number} selesai (${finalA} - ${finalB})!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menyimpan skor.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddPlayer = async (nameToAdd: string) => {
    const currentPin = requirePin();
    if (!currentPin) return;
    const clean = nameToAdd.trim();
    if (!clean) return;

    const currentRound =
      matches.reduce((max, m) => Math.max(max, m.round_number), 0) + 1;

    setBusyAction("add-player");
    try {
      await rpcAddSessionPlayer({
        sessionId: session.id,
        pin: currentPin,
        name: clean,
        joinedAtRound: currentRound,
      });
      setNewPlayerName("");
      await refreshSession();
      showToast(`${clean} bergabung & masuk prioritas giliran!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menambah pemain.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleStatusChange = async (
    playerId: string,
    status: PlayerSessionStatus
  ) => {
    const currentPin = requirePin();
    if (!currentPin) return;

    // Optimistic update
    setSessionPlayers((prev) =>
      prev.map((sp) =>
        sp.player_id === playerId ? { ...sp, status } : sp
      )
    );

    try {
      await rpcSetSessionPlayerStatus({
        sessionId: session.id,
        pin: currentPin,
        playerId,
        status,
      });
      const label =
        status === "active"
          ? "Aktif main"
          : status === "paused"
            ? "Istirahat"
            : "Pulang";
      showToast(`${getPlayerName(playerId)}: ${label}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal ubah status.");
      await refreshSession();
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    const currentPin = requirePin();
    if (!currentPin) return;

    setBusyAction(`del-${matchId}`);
    try {
      await rpcDeleteMatch(matchId, currentPin);
      await refreshSession();
      showToast("Match dihapus.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menghapus match.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleSessionStatus = async () => {
    const currentPin = requirePin();
    if (!currentPin) return;

    const nextStatus = session.status === "active" ? "completed" : "active";
    setBusyAction("session-status");
    try {
      await rpcSetSessionStatus(session.id, currentPin, nextStatus);
      setEndSessionModalOpen(false);
      await refreshSession();
      showToast(
        nextStatus === "completed"
          ? "Sesi ditutup & tercatat di Hall of Fame!"
          : "Sesi dibuka kembali."
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal ubah status sesi.");
    } finally {
      setBusyAction(null);
    }
  };

  // Inline card tap (+1) / swipe down (-1) handler
  const onInlinePointerDown = (
    team: "A" | "B",
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if ((e.target as HTMLElement).closest("button")) return;
    inlinePointerRef.current = { team, x: e.clientX, y: e.clientY };
  };

  const onInlinePointerUp = (
    team: "A" | "B",
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const start = inlinePointerRef.current;
    inlinePointerRef.current = null;
    if (!start || start.team !== team || !activeMatch) return;

    const dx = Math.abs(e.clientX - start.x);
    const dy = e.clientY - start.y;

    if (dy >= 38 && dy > dx * 1.2) {
      // Swipe down => -1
      if (team === "A" && activeMatch.score_a > 0) {
        handleLiveScoreChange(activeMatch.score_a - 1, activeMatch.score_b);
      } else if (team === "B" && activeMatch.score_b > 0) {
        handleLiveScoreChange(activeMatch.score_a, activeMatch.score_b - 1);
      }
      return;
    }

    if (dx < 16 && Math.abs(dy) < 16) {
      // Tap => +1
      if (activeMatch.score_a + activeMatch.score_b >= session.target_points) {
        return;
      }
      if (team === "A") {
        handleLiveScoreChange(activeMatch.score_a + 1, activeMatch.score_b);
      } else {
        handleLiveScoreChange(activeMatch.score_a, activeMatch.score_b + 1);
      }
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col pb-24">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[#253654] bg-[#0B1220]/92 px-4 py-3 backdrop-blur-md pt-safe">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              aria-label="Kembali ke beranda"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#253654] bg-[#131E32] text-[#94A3B8] transition hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    session.status === "active"
                      ? "animate-pulse bg-[#D4FF00]"
                      : "bg-[#64748B]"
                  }`}
                />
                <h1 className="truncate text-sm font-extrabold text-white sm:text-base">
                  {session.title}
                </h1>
              </div>
              <p className="text-[11px] text-[#94A3B8]">
                Americano {session.target_points} pts • {activePlayers.length}{" "}
                aktif • {completedMatches.length} ronde
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleShareLink}
              title="Share link sesi ke grup WA"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#253654] bg-[#131E32] text-[#CBD5E1] transition hover:border-[#38BDF8]/50 hover:text-white"
            >
              <Share2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (canEdit) {
                  showToast("Mode Pencatat aktif. Semua perubahan tersinkron live.");
                } else {
                  setPinError(null);
                  setPinModalOpen(true);
                }
              }}
              className={`flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                canEdit
                  ? "border border-[#D4FF00]/40 bg-[#D4FF00]/15 text-[#D4FF00]"
                  : "border border-amber-400/40 bg-amber-500/15 text-amber-300"
              }`}
            >
              {canEdit ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  <span>Pencatat</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>PIN</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 pt-4">
        {/* ================= TAB 1: COURT ================= */}
        {activeTab === "court" && (
          <div className="space-y-4">
            {session.status === "completed" && (
              <div className="rounded-2xl border border-[#253654] bg-[#131E32] p-4 text-center">
                <p className="text-sm font-bold text-white">
                  Sesi ini sudah selesai
                </p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Buka tab Klasemen untuk copy rekap WhatsApp, atau buka kembali
                  sesi jika ingin lanjut main.
                </p>
                <button
                  type="button"
                  onClick={handleToggleSessionStatus}
                  className="mt-3 rounded-xl border border-[#253654] bg-[#1A2842] px-4 py-2 text-xs font-bold text-white hover:bg-[#253654]"
                >
                  Buka Kembali Sesi
                </button>
              </div>
            )}

            {activeMatch ? (
              <>
                {/* Match Header & Full Screen CTA */}
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="rounded-lg bg-[#D4FF00]/15 px-2.5 py-1 font-mono text-xs font-extrabold text-[#D4FF00]">
                      RONDE {activeMatch.round_number}
                    </span>
                    <span className="ml-2 font-mono text-xs font-bold text-[#94A3B8]">
                      {activeMatch.score_a + activeMatch.score_b} /{" "}
                      {session.target_points} poin
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setFullScreenOpen(true)}
                    className="flex items-center gap-1.5 rounded-xl bg-[#D4FF00] px-3.5 py-2 text-xs font-extrabold text-[#0B1220] shadow-md shadow-[#D4FF00]/20 transition hover:brightness-105 active:scale-95"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    Full Screen
                  </button>
                </div>

                {/* Inline Interactive Scoreboard Cards (Tap +1 / Swipe Down -1) */}
                <div
                  className="grid grid-cols-2 gap-3 select-none"
                  style={{ touchAction: "pan-x" }}
                >
                  {/* Team A Card */}
                  <div
                    onPointerDown={(e) => onInlinePointerDown("A", e)}
                    onPointerUp={(e) => onInlinePointerUp("A", e)}
                    className="relative flex cursor-pointer flex-col items-center justify-between rounded-2xl border border-[#38BDF8]/40 bg-gradient-to-b from-[#0E2E4A] to-[#091C30] p-4 text-center shadow-lg transition active:scale-[0.98]"
                  >
                    <div className="w-full">
                      <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#38BDF8]">
                        TIM A
                      </p>
                      <p className="mt-1 truncate text-sm font-bold text-white">
                        {getPlayerName(activeMatch.team_a_p1)}
                      </p>
                      <p className="truncate text-sm font-bold text-white">
                        {getPlayerName(activeMatch.team_a_p2)}
                      </p>
                    </div>

                    <p className="my-4 font-mono text-6xl font-extrabold leading-none tabular-nums text-white drop-shadow-[0_4px_16px_rgba(56,189,248,0.35)]">
                      {activeMatch.score_a}
                    </p>

                    <div className="flex w-full items-center justify-between">
                      <button
                        type="button"
                        disabled={activeMatch.score_a === 0}
                        onClick={() =>
                          handleLiveScoreChange(
                            activeMatch.score_a - 1,
                            activeMatch.score_b
                          )
                        }
                        aria-label="Kurangi skor Tim A"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-black/30 text-[#94A3B8] hover:text-white disabled:opacity-30"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                      <span className="text-[10px] font-semibold text-[#7DD3FC]/80">
                        Tap +1 • ↓ -1
                      </span>
                    </div>
                  </div>

                  {/* Team B Card */}
                  <div
                    onPointerDown={(e) => onInlinePointerDown("B", e)}
                    onPointerUp={(e) => onInlinePointerUp("B", e)}
                    className="relative flex cursor-pointer flex-col items-center justify-between rounded-2xl border border-[#FB7185]/40 bg-gradient-to-b from-[#3E1326] to-[#240B16] p-4 text-center shadow-lg transition active:scale-[0.98]"
                  >
                    <div className="w-full">
                      <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#FB7185]">
                        TIM B
                      </p>
                      <p className="mt-1 truncate text-sm font-bold text-white">
                        {getPlayerName(activeMatch.team_b_p1)}
                      </p>
                      <p className="truncate text-sm font-bold text-white">
                        {getPlayerName(activeMatch.team_b_p2)}
                      </p>
                    </div>

                    <p className="my-4 font-mono text-6xl font-extrabold leading-none tabular-nums text-white drop-shadow-[0_4px_16px_rgba(251,113,133,0.35)]">
                      {activeMatch.score_b}
                    </p>

                    <div className="flex w-full items-center justify-between">
                      <span className="text-[10px] font-semibold text-[#FDA4AF]/80">
                        Tap +1 • ↓ -1
                      </span>
                      <button
                        type="button"
                        disabled={activeMatch.score_b === 0}
                        onClick={() =>
                          handleLiveScoreChange(
                            activeMatch.score_a,
                            activeMatch.score_b - 1
                          )
                        }
                        aria-label="Kurangi skor Tim B"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-black/30 text-[#94A3B8] hover:text-white disabled:opacity-30"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Progress bar toward 21 */}
                <div className="h-2 overflow-hidden rounded-full bg-[#1A2842]">
                  <div
                    className="h-full rounded-full bg-[#D4FF00] transition-all duration-200"
                    style={{
                      width: `${Math.min(
                        100,
                        ((activeMatch.score_a + activeMatch.score_b) /
                          session.target_points) *
                          100
                      )}%`,
                    }}
                  />
                </div>

                {/* Action buttons */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!requirePin()) return;
                      setQuickScoreOpen(true);
                    }}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#253654] bg-[#131E32] py-3 text-xs font-semibold text-[#CBD5E1] transition hover:border-[#D4FF00]/50 hover:text-white"
                  >
                    <SlidersHorizontal className="h-4 w-4 text-[#D4FF00]" />
                    <span>Quick 21</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction === "reshuffle"}
                    onClick={handleReshuffleActiveMatch}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#253654] bg-[#131E32] py-3 text-xs font-semibold text-[#CBD5E1] transition hover:border-[#38BDF8]/50 hover:text-white disabled:opacity-50"
                  >
                    <Shuffle className="h-4 w-4 text-[#38BDF8]" />
                    <span>Acak Ulang</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!requirePin()) return;
                      setSwapModalOpen(true);
                    }}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#253654] bg-[#131E32] py-3 text-xs font-semibold text-[#CBD5E1] transition hover:border-[#FB7185]/50 hover:text-white"
                  >
                    <ArrowLeftRight className="h-4 w-4 text-[#FB7185]" />
                    <span>Tukar</span>
                  </button>
                </div>

                {/* Finish match CTA */}
                <button
                  type="button"
                  disabled={busyAction === "complete-match"}
                  onClick={() => handleCompleteActiveMatch()}
                  className={`flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-sm font-extrabold transition active:scale-[0.99] disabled:opacity-50 ${
                    activeMatch.score_a + activeMatch.score_b >=
                    session.target_points
                      ? "bg-[#D4FF00] text-[#0B1220] shadow-lg shadow-[#D4FF00]/25"
                      : "border border-[#253654] bg-[#1A2842] text-white hover:bg-[#253654]"
                  }`}
                >
                  <CheckCircle2 className="h-5 w-5" />
                  {activeMatch.score_a + activeMatch.score_b >=
                  session.target_points
                    ? `Selesai Ronde ${activeMatch.round_number} (${activeMatch.score_a} - ${activeMatch.score_b})`
                    : `Simpan Skor Sekarang (${activeMatch.score_a} - ${activeMatch.score_b})`}
                </button>
              </>
            ) : (
              session.status === "active" && (
                <div className="rounded-2xl border border-[#253654] bg-gradient-to-b from-[#131E32] to-[#0F172A] p-6 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D4FF00]/15 text-[#D4FF00]">
                    <Play className="h-7 w-7 fill-current" />
                  </div>
                  <h2 className="mt-3 text-lg font-extrabold text-white">
                    {completedMatches.length === 0
                      ? "Siap Mulai Ronde 1?"
                      : `Lanjut Ronde ${completedMatches.length + 1}`}
                  </h2>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Rotasi Fair Americano otomatis mengutamakan pemain dengan
                    jumlah main paling sedikit (termasuk yang baru datang telat)
                    dan meminimalkan ulangan partner.
                  </p>

                  <button
                    type="button"
                    disabled={
                      activePlayers.length < 4 || busyAction === "next-round"
                    }
                    onClick={handleStartNextRound}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D4FF00] py-4 text-sm font-extrabold text-[#0B1220] shadow-lg shadow-[#D4FF00]/20 transition hover:brightness-105 active:scale-[0.98] disabled:opacity-40"
                  >
                    <Shuffle className="h-4 w-4 stroke-[2.5]" />
                    {busyAction === "next-round"
                      ? "Mengacak Pasangan..."
                      : `Generate Ronde ${completedMatches.length + 1}`}
                  </button>

                  {activePlayers.length < 4 && (
                    <p className="mt-3 text-xs font-semibold text-amber-300">
                      Butuh minimal 4 pemain aktif (sekarang{" "}
                      {activePlayers.length}). Tambah di tab Pemain.
                    </p>
                  )}
                </div>
              )
            )}

            {/* Resting / Waiting Queue */}
            {restingPlayers.length > 0 && (
              <div className="rounded-2xl border border-[#253654] bg-[#131E32]/70 p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                    {activeMatch
                      ? `Antri / Istirahat (${restingPlayers.length})`
                      : `Pemain Aktif Siap Main (${restingPlayers.length})`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("players")}
                    className="text-xs font-semibold text-[#D4FF00] hover:underline"
                  >
                    + Tambah Telat
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {restingPlayers.map((sp) => {
                    const q = queueStats.get(sp.player_id);
                    return (
                      <div
                        key={sp.id}
                        className="flex items-center gap-1.5 rounded-xl border border-[#253654] bg-[#0B1220] px-3 py-1.5 text-xs"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{
                            backgroundColor:
                              sp.player?.avatar_color ?? "#38BDF8",
                          }}
                        />
                        <span className="font-semibold text-white">
                          {getPlayerName(sp.player_id)}
                        </span>
                        <span className="font-mono text-[11px] text-[#94A3B8]">
                          {q?.matchesPlayed ?? 0}x
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: KLASEMEN ================= */}
        {activeTab === "standings" && (
          <div className="space-y-4">
            {/* MVP Banner */}
            {(() => {
              const mvp = standings.find((s) => s.isMvp);
              if (!mvp) return null;
              return (
                <div className="rounded-2xl border border-[#D4FF00]/40 bg-gradient-to-r from-[#1A2842] via-[#17263D] to-[#131E32] p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#D4FF00] text-[#0B1220]">
                        <Crown className="h-6 w-6" />
                      </div>
                      <div>
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4FF00]">
                          MVP SEMENTARA
                        </p>
                        <p className="text-base font-extrabold text-white">
                          {mvp.name}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-2xl font-black tabular-nums text-[#D4FF00]">
                        {mvp.avgPoints.toFixed(1)}
                      </p>
                      <p className="text-[11px] text-[#94A3B8]">
                        Avg • {mvp.wins}W-{mvp.losses}L
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Sort toggle + MVP rule */}
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-[#94A3B8]">
                Syarat MVP: min. <strong className="text-white">{minMatchesForMvp}</strong> ronde
              </p>
              <div className="flex rounded-xl border border-[#253654] bg-[#131E32] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSortBy("avg")}
                  className={`rounded-lg px-2.5 py-1 font-bold transition ${
                    sortBy === "avg"
                      ? "bg-[#D4FF00] text-[#0B1220]"
                      : "text-[#94A3B8]"
                  }`}
                >
                  Avg Poin
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy("total")}
                  className={`rounded-lg px-2.5 py-1 font-bold transition ${
                    sortBy === "total"
                      ? "bg-[#D4FF00] text-[#0B1220]"
                      : "text-[#94A3B8]"
                  }`}
                >
                  Total
                </button>
              </div>
            </div>

            {/* Leaderboard table */}
            <div className="overflow-hidden rounded-2xl border border-[#253654] bg-[#131E32]">
              <div className="grid grid-cols-[2rem_1fr_3.4rem_3.4rem_3.4rem_2.6rem] items-center border-b border-[#253654] bg-[#0F182A] px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                <span>#</span>
                <span>Pemain</span>
                <span className="text-right">Avg</span>
                <span className="text-right">Pts</span>
                <span className="text-right">W-L</span>
                <span className="text-right">Main</span>
              </div>
              <div className="divide-y divide-[#1E2D45]">
                {displayedStandings.map((s, idx) => (
                  <div
                    key={s.playerId}
                    className="grid grid-cols-[2rem_1fr_3.4rem_3.4rem_3.4rem_2.6rem] items-center px-3 py-3 text-sm"
                  >
                    <span className="font-mono text-xs font-bold text-[#94A3B8]">
                      {s.matchesPlayed === 0
                        ? "-"
                        : idx === 0
                          ? "🥇"
                          : idx === 1
                            ? "🥈"
                            : idx === 2
                              ? "🥉"
                              : idx + 1}
                    </span>
                    <div className="min-w-0 pr-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-white">
                          {s.name}
                        </span>
                        {s.isMvp && (
                          <Crown className="h-3.5 w-3.5 shrink-0 text-[#D4FF00]" />
                        )}
                      </div>
                      {s.status !== "active" && (
                        <span className="text-[10px] text-[#94A3B8]">
                          {s.status === "paused" ? "Istirahat" : "Pulang"}
                        </span>
                      )}
                    </div>
                    <span className="text-right font-mono font-extrabold tabular-nums text-[#D4FF00]">
                      {s.matchesPlayed > 0 ? s.avgPoints.toFixed(1) : "-"}
                    </span>
                    <span className="text-right font-mono text-xs tabular-nums text-white">
                      {s.pointsFor}
                    </span>
                    <span className="text-right font-mono text-xs tabular-nums text-[#CBD5E1]">
                      {s.wins}-{s.losses}
                    </span>
                    <span className="text-right font-mono text-xs tabular-nums text-[#94A3B8]">
                      {s.matchesPlayed}x
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Copy WhatsApp Recap + End Session */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleCopyWhatsAppRecap}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] py-3.5 text-sm font-extrabold text-[#062413] shadow-lg transition hover:brightness-105 active:scale-[0.98]"
              >
                <ClipboardCopy className="h-4 w-4" />
                Copy Rekap Rapi ke WhatsApp
              </button>

              {session.status === "active" && (
                <button
                  type="button"
                  onClick={() => {
                    if (!requirePin()) return;
                    setEndSessionModalOpen(true);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#253654] bg-[#131E32] py-3 text-xs font-bold text-[#94A3B8] transition hover:border-amber-400/40 hover:text-amber-300"
                >
                  <Flag className="h-4 w-4" />
                  Akhiri Sesi & Simpan ke Hall of Fame
                </button>
              )}

              <button
                type="button"
                onClick={() => setDeleteSessionModalOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/5 py-3 text-xs font-bold text-rose-300/80 transition hover:border-rose-500/50 hover:bg-rose-500/15 hover:text-rose-200"
              >
                <Trash2 className="h-4 w-4" />
                Hapus Sesi (Master PIN Admin)
              </button>
            </div>
          </div>
        )}

        {/* ================= TAB 3: PEMAIN ================= */}
        {activeTab === "players" && (
          <div className="space-y-4">
            {/* Add Late Joiner Box */}
            <div className="rounded-2xl border border-[#253654] bg-[#131E32] p-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <UserPlus className="h-4 w-4 text-[#D4FF00]" />
                Tambah Pemain Telat
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Pemain yang baru datang otomatis diprioritaskan di ronde
                berikutnya.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddPlayer(newPlayerName);
                }}
                className="mt-3 flex gap-2"
              >
                <input
                  type="text"
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  placeholder="Ketik nama pemain baru..."
                  className="flex-1 rounded-xl border border-[#253654] bg-[#0B1220] px-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#D4FF00] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newPlayerName.trim() || busyAction === "add-player"}
                  className="rounded-xl bg-[#D4FF00] px-4 text-xs font-extrabold text-[#0B1220] transition active:scale-95 disabled:opacity-40"
                >
                  Tambah
                </button>
              </form>

              {availableDirectoryPlayers.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1.5 text-[11px] font-semibold text-[#64748B]">
                    Atau tap member PAPAFADHEL:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {availableDirectoryPlayers.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleAddPlayer(p.name)}
                        className="rounded-full border border-[#253654] bg-[#0B1220] px-3 py-1 text-xs font-semibold text-[#CBD5E1] transition hover:border-[#D4FF00] hover:text-[#D4FF00]"
                      >
                        + {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Session Roster with Status Controls */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Daftar Pemain Sesi ({sessionPlayers.length})
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {activePlayers.length} aktif
                </p>
              </div>

              {sessionPlayers.map((sp) => {
                const q = queueStats.get(sp.player_id);
                return (
                  <div
                    key={sp.id}
                    className="flex flex-col gap-2.5 rounded-2xl border border-[#253654] bg-[#131E32] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            sp.player?.avatar_color ?? "#38BDF8",
                        }}
                      />
                      <div>
                        <p className="text-sm font-bold text-white">
                          {getPlayerName(sp.player_id)}
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">
                          Main {q?.matchesPlayed ?? 0}x
                          {sp.joined_at_round > 1
                            ? ` • Gabung R${sp.joined_at_round}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#0B1220] p-1 text-[11px] font-bold">
                      {(
                        [
                          { id: "active", label: "Aktif" },
                          { id: "paused", label: "Istirahat" },
                          { id: "left", label: "Pulang" },
                        ] as const
                      ).map((opt) => {
                        const selected = sp.status === opt.id;
                        const activeColor =
                          opt.id === "active"
                            ? "bg-[#D4FF00] text-[#0B1220]"
                            : opt.id === "paused"
                              ? "bg-amber-400 text-[#0B1220]"
                              : "bg-rose-500 text-white";
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              handleStatusChange(sp.player_id, opt.id)
                            }
                            className={`rounded-lg px-2.5 py-1.5 transition ${
                              selected
                                ? activeColor
                                : "text-[#94A3B8] hover:text-white"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= TAB 4: RIWAYAT ================= */}
        {activeTab === "history" && (
          <div className="space-y-3">
            {completedMatches.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#253654] bg-[#131E32]/50 p-8 text-center text-xs text-[#94A3B8]">
                Belum ada pertandingan yang selesai di sesi ini.
              </div>
            ) : (
              completedMatches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-[#253654] bg-[#131E32] p-4"
                >
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="rounded-md bg-[#1A2842] px-2 py-0.5 font-mono text-[11px] font-bold text-[#94A3B8]">
                      RONDE {m.round_number}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (!requirePin()) return;
                          setEditingHistoryMatch(m);
                        }}
                        aria-label={`Edit skor ronde ${m.round_number}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A2842] text-[#94A3B8] hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === `del-${m.id}`}
                        onClick={() => handleDeleteMatch(m.id)}
                        aria-label={`Hapus ronde ${m.round_number}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A2842] text-[#94A3B8] hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                    <div className="text-left">
                      <p
                        className={`text-sm font-bold ${
                          m.score_a > m.score_b
                            ? "text-[#38BDF8]"
                            : "text-[#CBD5E1]"
                        }`}
                      >
                        {getPlayerName(m.team_a_p1)} &{" "}
                        {getPlayerName(m.team_a_p2)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#0B1220] px-3 py-1.5 font-mono text-lg font-extrabold tabular-nums">
                      <span className="text-[#38BDF8]">{m.score_a}</span>
                      <span className="mx-1.5 text-[#475569]">-</span>
                      <span className="text-[#FB7185]">{m.score_b}</span>
                    </div>

                    <div className="text-right">
                      <p
                        className={`text-sm font-bold ${
                          m.score_b > m.score_a
                            ? "text-[#FB7185]"
                            : "text-[#CBD5E1]"
                        }`}
                      >
                        {getPlayerName(m.team_b_p1)} &{" "}
                        {getPlayerName(m.team_b_p2)}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* Bottom Navigation Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#253654] bg-[#0B1220]/95 backdrop-blur-md pb-safe">
        <div className="mx-auto grid max-w-2xl grid-cols-4 px-2 pt-1.5">
          {(
            [
              { key: "court", label: "Court", icon: Play },
              { key: "standings", label: "Klasemen", icon: Trophy },
              { key: "players", label: "Pemain", icon: Users },
              { key: "history", label: "Riwayat", icon: History },
            ] as const
          ).map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-bold transition ${
                  active ? "text-[#D4FF00]" : "text-[#64748B] hover:text-[#CBD5E1]"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4">
          <div className="flex items-center gap-2 rounded-full border border-[#D4FF00]/30 bg-[#131E32]/95 px-4 py-2.5 text-xs font-bold text-white shadow-2xl backdrop-blur-md">
            <Check className="h-4 w-4 text-[#D4FF00]" />
            <span>{toast}</span>
          </div>
        </div>
      )}

      {/* Full Screen Courtside Scoreboard */}
      {fullScreenOpen && activeMatch && (
        <FullScreenScoreboard
          roundNumber={activeMatch.round_number}
          targetPoints={session.target_points}
          teamANames={[
            getPlayerName(activeMatch.team_a_p1),
            getPlayerName(activeMatch.team_a_p2),
          ]}
          teamBNames={[
            getPlayerName(activeMatch.team_b_p1),
            getPlayerName(activeMatch.team_b_p2),
          ]}
          scoreA={activeMatch.score_a}
          scoreB={activeMatch.score_b}
          canEdit={canEdit}
          onChangeScore={handleLiveScoreChange}
          onFinishMatch={() => handleCompleteActiveMatch()}
          onOpenQuickScore={() => {
            if (!requirePin()) return;
            setQuickScoreOpen(true);
          }}
          onRequestUnlock={() => {
            setPinError(null);
            setPinModalOpen(true);
          }}
          onClose={() => setFullScreenOpen(false)}
        />
      )}

      {/* Quick Score Modal (Active Match) */}
      {activeMatch && (
        <QuickScoreModal
          key={`${activeMatch.id}-${activeMatch.score_a}-${quickScoreOpen}`}
          open={quickScoreOpen}
          onClose={() => setQuickScoreOpen(false)}
          targetPoints={session.target_points}
          teamANames={[
            getPlayerName(activeMatch.team_a_p1),
            getPlayerName(activeMatch.team_a_p2),
          ]}
          teamBNames={[
            getPlayerName(activeMatch.team_b_p1),
            getPlayerName(activeMatch.team_b_p2),
          ]}
          initialScoreA={activeMatch.score_a}
          onSubmit={async (a, b) => {
            await handleCompleteActiveMatch(a, b);
          }}
        />
      )}

      {/* Quick Score Modal (Edit History Match) */}
      {editingHistoryMatch && (
        <QuickScoreModal
          key={`edit-${editingHistoryMatch.id}`}
          open={Boolean(editingHistoryMatch)}
          onClose={() => setEditingHistoryMatch(null)}
          targetPoints={session.target_points}
          teamANames={[
            getPlayerName(editingHistoryMatch.team_a_p1),
            getPlayerName(editingHistoryMatch.team_a_p2),
          ]}
          teamBNames={[
            getPlayerName(editingHistoryMatch.team_b_p1),
            getPlayerName(editingHistoryMatch.team_b_p2),
          ]}
          initialScoreA={editingHistoryMatch.score_a}
          onSubmit={async (a, b) => {
            const currentPin = requirePin();
            if (!currentPin) return;
            await rpcUpdateMatchScore({
              matchId: editingHistoryMatch.id,
              pin: currentPin,
              scoreA: a,
              scoreB: b,
              status: "completed",
            });
            await refreshSession();
            showToast(`Skor Ronde ${editingHistoryMatch.round_number} diperbarui.`);
          }}
        />
      )}

      {/* Swap Players Modal */}
      {activeMatch && (
        <SwapPlayersModal
          open={swapModalOpen}
          onClose={() => setSwapModalOpen(false)}
          activePlayers={activePlayers}
          getPlayerName={getPlayerName}
          initialTeamA={[activeMatch.team_a_p1, activeMatch.team_a_p2]}
          initialTeamB={[activeMatch.team_b_p1, activeMatch.team_b_p2]}
          onSave={async (teamA, teamB) => {
            const currentPin = requirePin();
            if (!currentPin) return;
            await rpcUpdateMatchLineup({
              matchId: activeMatch.id,
              pin: currentPin,
              teamA,
              teamB,
            });
            await refreshSession();
            showToast("Pemain di lapangan diperbarui.");
          }}
        />
      )}

      {/* PIN Unlock Modal */}
      <ModalDialog
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title="Buka Mode Pencatat Skor"
        subtitle="Masukkan PIN sesi agar kamu bisa bantu input skor atau acak ronde dari HP-mu"
      >
        <form onSubmit={handleUnlockSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
              <KeyRound className="h-3.5 w-3.5 text-[#D4FF00]" />
              PIN Sesi (4 Digit)
            </label>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              required
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="••••"
              className="w-full rounded-xl border border-[#253654] bg-[#0B1220] px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.4em] text-[#D4FF00] focus:border-[#D4FF00] focus:outline-none"
            />
          </div>

          {pinError && (
            <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
              {pinError}
            </p>
          )}

          <button
            type="submit"
            disabled={verifyingPin}
            className="w-full rounded-xl bg-[#D4FF00] py-3.5 text-sm font-extrabold text-[#0B1220] transition active:scale-[0.98] disabled:opacity-50"
          >
            {verifyingPin ? "Memeriksa PIN..." : "Buka Akses Skor"}
          </button>
        </form>
      </ModalDialog>

      {/* End Session Confirmation Modal */}
      <ModalDialog
        open={endSessionModalOpen}
        onClose={() => setEndSessionModalOpen(false)}
        title="Akhiri Sesi Padel?"
        subtitle="MVP sesi akan dicatat otomatis ke Hall of Fame PAPAFADHEL"
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[#CBD5E1]">
            Pastikan semua match sudah selesai dicatat. Setelah ditutup, kamu
            tetap bisa menyalin rekap WhatsApp atau membuka kembali sesi ini
            kapan saja.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => setEndSessionModalOpen(false)}
              className="rounded-xl border border-[#253654] bg-[#1A2842] py-3 text-xs font-bold text-white"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={busyAction === "session-status"}
              onClick={handleToggleSessionStatus}
              className="rounded-xl bg-[#D4FF00] py-3 text-xs font-extrabold text-[#0B1220]"
            >
              Ya, Akhiri Sesi
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Delete Session Confirmation Modal (Master PIN Admin) */}
      <DeleteSessionModal
        open={deleteSessionModalOpen}
        onClose={() => setDeleteSessionModalOpen(false)}
        sessionId={session.id}
        sessionTitle={session.title}
        onDeleted={() => {
          router.push("/");
          router.refresh();
        }}
      />
    </div>
  );
}

function SwapPlayersModal({
  open,
  onClose,
  activePlayers,
  getPlayerName,
  initialTeamA,
  initialTeamB,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  activePlayers: SessionPlayer[];
  getPlayerName: (id: string) => string;
  initialTeamA: [string, string];
  initialTeamB: [string, string];
  onSave: (teamA: [string, string], teamB: [string, string]) => Promise<void>;
}) {
  const [slots, setSlots] = useState<[string, string, string, string]>([
    initialTeamA[0],
    initialTeamA[1],
    initialTeamB[0],
    initialTeamB[1],
  ]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setSlots([
        initialTeamA[0],
        initialTeamA[1],
        initialTeamB[0],
        initialTeamB[1],
      ]);
    }
  }, [open, initialTeamA, initialTeamB]);

  const hasDuplicates = new Set(slots).size !== 4;

  const handleConfirm = async () => {
    if (hasDuplicates) return;
    setSaving(true);
    try {
      await onSave([slots[0], slots[1]], [slots[2], slots[3]]);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const labels = [
    { idx: 0, label: "Tim A — Pemain 1", color: "text-[#38BDF8]" },
    { idx: 1, label: "Tim A — Pemain 2", color: "text-[#38BDF8]" },
    { idx: 2, label: "Tim B — Pemain 1", color: "text-[#FB7185]" },
    { idx: 3, label: "Tim B — Pemain 2", color: "text-[#FB7185]" },
  ];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Tukar Pemain di Lapangan"
      subtitle="Sesuaikan komposisi 4 pemain secara manual"
    >
      <div className="space-y-3">
        {labels.map(({ idx, label, color }) => (
          <div key={idx}>
            <label className={`mb-1 block text-xs font-bold ${color}`}>
              {label}
            </label>
            <select
              value={slots[idx]}
              onChange={(e) => {
                const next = [...slots] as [string, string, string, string];
                next[idx] = e.target.value;
                setSlots(next);
              }}
              className="w-full rounded-xl border border-[#253654] bg-[#0B1220] px-3 py-2.5 text-sm font-semibold text-white focus:border-[#D4FF00] focus:outline-none"
            >
              {activePlayers.map((sp) => (
                <option key={sp.player_id} value={sp.player_id}>
                  {getPlayerName(sp.player_id)}
                </option>
              ))}
            </select>
          </div>
        ))}

        {hasDuplicates && (
          <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
            4 posisi harus diisi oleh 4 pemain yang berbeda.
          </p>
        )}

        <button
          type="button"
          disabled={hasDuplicates || saving}
          onClick={handleConfirm}
          className="mt-2 w-full rounded-xl bg-[#D4FF00] py-3 text-sm font-extrabold text-[#0B1220] disabled:opacity-40"
        >
          {saving ? "Menyimpan..." : "Simpan Komposisi"}
        </button>
      </div>
    </ModalDialog>
  );
}

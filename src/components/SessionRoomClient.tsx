"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import NumberFlow from "@number-flow/react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  ChevronRight,
  ClipboardCopy,
  Crown,
  Edit3,
  HelpCircle,
  History,
  Lock,
  Maximize2,
  MoreHorizontal,
  PanelLeft,
  Play,
  QrCode,
  RotateCcw,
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
  getNextUpPreview,
  getPlayerQueueStats,
  lineupSignature,
} from "@/lib/americano";
import { computeSessionStandings } from "@/lib/standings";
import { fireMvpConfetti } from "@/lib/confetti";
import { formatPlayerName, getInitials } from "@/lib/format";
import { getServeState, type TeamSide } from "@/lib/serve";
import {
  computeMatchHighlights,
  getSessionLockState,
} from "@/lib/session-lock";
import { playVictoryChime } from "@/lib/sound";
import { formatWhatsAppRecap } from "@/lib/whatsapp";
import {
  fetchSessionBundleByCode,
  getSupabaseClient,
} from "@/lib/supabase";
import {
  AuthRequiredError,
  apiAddSessionPlayer,
  apiCreateMatch,
  apiDeleteMatch,
  apiGetSessionAuth,
  apiLockSession,
  apiSetSessionPlayerStatus,
  apiSetSessionStatus,
  apiUnlockSession,
  apiUpdateMatchLineup,
  apiUpdateMatchScore,
} from "@/lib/api-client";
import { createScoreUpdateQueue } from "@/lib/score-queue";
import { applyMatchRealtimeEvent } from "@/lib/realtime-patch";
import { purgeLegacyLocalStoragePins } from "@/lib/pin-storage";
import { ModalDialog } from "./ModalDialog";
import { ScoringInfoModal } from "./ScoringInfoModal";
import { SessionRecapHero } from "./SessionRecapHero";
import { PinUnlockSheet } from "./session/PinUnlockSheet";
import { AnimatedBottomTabs } from "./ui/animated-tabs";
import { LeaderboardPodium } from "./ui/leaderboard-podium";

const QuickScoreModal = dynamic(
  () => import("./QuickScoreModal").then((m) => m.QuickScoreModal),
  { ssr: false }
);
const SessionSettingsSheet = dynamic(
  () =>
    import("./session/SessionSettingsSheet").then(
      (m) => m.SessionSettingsSheet
    ),
  { ssr: false }
);
const SwapPlayersModal = dynamic(
  () => import("./session/SwapPlayersModal").then((m) => m.SwapPlayersModal),
  { ssr: false }
);

const AdminReopenModal = dynamic(
  () => import("./AdminReopenModal").then((m) => m.AdminReopenModal),
  { ssr: false }
);
const AdminResetPinModal = dynamic(
  () => import("./AdminResetPinModal").then((m) => m.AdminResetPinModal),
  { ssr: false }
);
const DeleteSessionModal = dynamic(
  () => import("./DeleteSessionModal").then((m) => m.DeleteSessionModal),
  { ssr: false }
);
const FullScreenScoreboard = dynamic(
  () => import("./FullScreenScoreboard").then((m) => m.FullScreenScoreboard),
  { ssr: false }
);
const PlayerStatsModal = dynamic(
  () => import("./PlayerStatsModal").then((m) => m.PlayerStatsModal),
  { ssr: false }
);
const ShareSessionQrModal = dynamic(
  () => import("./ShareSessionQrModal").then((m) => m.ShareSessionQrModal),
  { ssr: false }
);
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
  initialPlayerPriorAvg?: Record<string, number>;
  initialPlayerPriorMatches?: Record<string, number>;
}

type TabKey = "court" | "standings" | "players" | "history";

export function SessionRoomClient({
  initialSession,
  initialAllPlayers,
  initialSessionPlayers,
  initialMatches,
  initialPlayerPriorAvg = {},
  initialPlayerPriorMatches = {},
}: SessionRoomClientProps) {
  const router = useRouter();
  const [session, setSession] = useState<Session>(initialSession);
  const [allPlayers, setAllPlayers] = useState<Player[]>(initialAllPlayers);
  const [sessionPlayers, setSessionPlayers] = useState<SessionPlayer[]>(
    initialSessionPlayers
  );
  const [matches, setMatches] = useState<Match[]>(initialMatches);

  const [activeTab, setActiveTab] = useState<TabKey>(() =>
    initialSession.status === "completed" ? "standings" : "court"
  );
  const [landscapeNavOpen, setLandscapeNavOpen] = useState(false);

  const handleTabChange = useCallback((nextTab: TabKey) => {
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0 });
    }
  }, []);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [sessionPin, setSessionPin] = useState<string | null>(null);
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
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [scoringInfoOpen, setScoringInfoOpen] = useState(false);
  const [statsPlayerId, setStatsPlayerId] = useState<string | null>(null);
  const [shareQrOpen, setShareQrOpen] = useState(false);
  const [endSessionModalOpen, setEndSessionModalOpen] = useState(false);
  const [adminReopenModalOpen, setAdminReopenModalOpen] = useState(false);
  const [adminResetPinOpen, setAdminResetPinOpen] = useState(false);
  const [deleteSessionModalOpen, setDeleteSessionModalOpen] = useState(false);

  const [sortBy, setSortBy] = useState<"avg" | "total">("avg");
  const [firstServerByMatch, setFirstServerByMatch] = useState<{
    matchId: string | null;
    side: TeamSide;
  }>({ matchId: null, side: "A" });
  const [swappedSides, setSwappedSides] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [recentShuffles, setRecentShuffles] = useState<string[]>([]);

  const inlinePointerRef = useRef<{
    team: "A" | "B";
    x: number;
    y: number;
    pointerId: number;
  } | null>(null);
  const busyLockRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const sessionIdRef = useRef(initialSession.id);

  useEffect(() => {
    sessionIdRef.current = session.id;
  }, [session.id]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const showToast = useCallback(
    (msg: string, type: "success" | "error" = "success") => {
      if (type === "error") {
        toast.error(msg);
      } else {
        toast.success(msg);
      }
    },
    []
  );

  const refreshSeqRef = useRef(0);
  const hasSubscribedOnceRef = useRef(false);
  const lastConfirmedMatchesRef = useRef<Match[]>(initialMatches);
  const scoreQueueRef = useRef<ReturnType<typeof createScoreUpdateQueue> | null>(
    null
  );
  const getScoreQueue = useCallback(() => {
    if (!scoreQueueRef.current) {
      scoreQueueRef.current = createScoreUpdateQueue(
        async ({ matchId, scoreA, scoreB, status }) => {
          await apiUpdateMatchScore({
            sessionId: sessionIdRef.current,
            matchId,
            scoreA,
            scoreB,
            status,
          });
        }
      );
    }
    return scoreQueueRef.current;
  }, []);

  const refreshSession = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    try {
      const bundle = await fetchSessionBundleByCode(session.code, {
        includePriorAvg: false,
      });
      if (!mountedRef.current || seq !== refreshSeqRef.current) return;
      if (bundle.session) {
        setSession(bundle.session);
        setAllPlayers(bundle.allPlayers);
        setSessionPlayers(bundle.sessionPlayers);
        lastConfirmedMatchesRef.current = bundle.matches;
        const queue = scoreQueueRef.current;
        setMatches((prev) =>
          bundle.matches.map((serverMatch) => {
            if (queue?.hasPending(serverMatch.id)) {
              const local = prev.find((m) => m.id === serverMatch.id);
              if (local) {
                return {
                  ...serverMatch,
                  score_a: local.score_a,
                  score_b: local.score_b,
                };
              }
            }
            return serverMatch;
          })
        );
      }
    } catch {
      // Silent background sync retry
    }
  }, [session.code]);

  useEffect(() => {
    purgeLegacyLocalStoragePins();
    let active = true;
    apiGetSessionAuth(session.id)
      .then(({ unlocked, pin }) => {
        if (active) {
          setIsUnlocked(unlocked);
          setSessionPin(pin);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [session.id]);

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
        (payload) => {
          const rtPayload = {
            eventType: payload.eventType,
            new: payload.new as Partial<Match> | null,
            old: payload.old as Partial<Match> | null,
          };
          lastConfirmedMatchesRef.current = applyMatchRealtimeEvent(
            lastConfirmedMatchesRef.current,
            rtPayload
          );
          setMatches((prev) =>
            applyMatchRealtimeEvent(prev, rtPayload, {
              isScorePending: (id) =>
                scoreQueueRef.current?.hasPending(id) ?? false,
            })
          );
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
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          if (hasSubscribedOnceRef.current) {
            refreshSession();
          } else {
            hasSubscribedOnceRef.current = true;
          }
        }
      });

    const handleReconnect = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        refreshSession();
      }
    };
    window.addEventListener("online", handleReconnect);
    document.addEventListener("visibilitychange", handleReconnect);

    return () => {
      window.removeEventListener("online", handleReconnect);
      document.removeEventListener("visibilitychange", handleReconnect);
      supabase.removeChannel(channel);
    };
  }, [session.id, refreshSession]);

  const playersMap = useMemo(() => {
    const map = new Map(allPlayers.map((p) => [p.id, p]));
    for (const sp of sessionPlayers) {
      if (sp.player && !map.has(sp.player_id)) {
        map.set(sp.player_id, sp.player);
      }
    }
    return map;
  }, [allPlayers, sessionPlayers]);

  const mergedPlayers = useMemo(
    () => Array.from(playersMap.values()),
    [playersMap]
  );

  const getPlayerName = useCallback(
    (playerId: string) => playersMap.get(playerId)?.name ?? "Pemain",
    [playersMap]
  );

  const activeMatch = useMemo(
    () => matches.find((m) => m.status === "playing") ?? null,
    [matches]
  );

  const firstServer: TeamSide =
    activeMatch && firstServerByMatch.matchId === activeMatch.id
      ? firstServerByMatch.side
      : "A";

  const setFirstServer = useCallback(
    (next: TeamSide | ((prev: TeamSide) => TeamSide)) => {
      const matchId = activeMatch?.id ?? null;
      setFirstServerByMatch((prev) => {
        const currentSide = prev.matchId === matchId ? prev.side : "A";
        const resolved = typeof next === "function" ? next(currentSide) : next;
        return { matchId, side: resolved };
      });
    },
    [activeMatch?.id]
  );

  // Structural match snapshot ignores in-progress score_a/score_b so live +1 taps
  // never re-run combinatorial matchmaking preview, queue stats, or standings.
  const structuralMatchesKey = useMemo(
    () =>
      JSON.stringify(
        matches.map((m) =>
          m.status === "playing" ? { ...m, score_a: 0, score_b: 0 } : m
        )
      ),
    [matches]
  );

  const structuralMatches = useMemo(
    () => JSON.parse(structuralMatchesKey) as Match[],
    [structuralMatchesKey]
  );

  const completedMatches = useMemo(
    () =>
      structuralMatches
        .filter((m) => m.status === "completed")
        .sort((a, b) => b.round_number - a.round_number),
    [structuralMatches]
  );

  const nextRoundNumberForSeed = useMemo(
    () =>
      structuralMatches.reduce((max, m) => Math.max(max, m.round_number), 0) +
      1,
    [structuralMatches]
  );

  const activePlayers = useMemo(
    () => sessionPlayers.filter((sp) => sp.status === "active"),
    [sessionPlayers]
  );

  const queueStats = useMemo(
    () => getPlayerQueueStats(sessionPlayers, structuralMatches),
    [sessionPlayers, structuralMatches]
  );

  const nextUpPreview = useMemo(
    () =>
      getNextUpPreview(sessionPlayers, structuralMatches, {
        seedKey: `${session.id}:${nextRoundNumberForSeed}`,
        targetPoints: session.target_points,
        playerPriorAvg: initialPlayerPriorAvg,
        playerPriorMatches: initialPlayerPriorMatches,
      }),
    [
      sessionPlayers,
      structuralMatches,
      session.id,
      nextRoundNumberForSeed,
      session.target_points,
      initialPlayerPriorAvg,
      initialPlayerPriorMatches,
    ]
  );

  const { standings, minMatchesForMvp } = useMemo(
    () =>
      computeSessionStandings(sessionPlayers, playersMap, completedMatches),
    [sessionPlayers, playersMap, completedMatches]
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

  const lockState = useMemo(() => getSessionLockState(session), [session]);
  const matchHighlights = useMemo(
    () => computeMatchHighlights(completedMatches),
    [completedMatches]
  );
  const isCompleted = session.status === "completed";
  const effectiveTab: TabKey =
    isCompleted && (activeTab === "court" || activeTab === "players")
      ? "standings"
      : activeTab;

  const canEdit = isUnlocked && !lockState.isLocked;

  const requirePin = (): boolean => {
    if (lockState.isLocked) {
      showToast(
        "Sesi sudah terkunci (lewat H+1). Buka paksa lewat menu Admin.",
        "error"
      );
      return false;
    }
    if (isUnlocked) return true;
    setPinError(null);
    setPinModalOpen(true);
    return false;
  };

  const handleMutationError = (err: unknown, fallback: string) => {
    if (err instanceof AuthRequiredError) {
      setIsUnlocked(false);
      setSessionPin(null);
      setPinError(err.message);
      setPinModalOpen(true);
      showToast(err.message, "error");
      return;
    }
    showToast(err instanceof Error ? err.message : fallback, "error");
  };

  const handleUnlockPin = async (rawPin: string) => {
    const submittedPin = rawPin.trim();
    if (submittedPin.length < 4 || verifyingPin) return;
    setPinError(null);
    setVerifyingPin(true);
    try {
      await apiUnlockSession(session.id, submittedPin);
      setIsUnlocked(true);
      setSessionPin(submittedPin);
      setPinInput("");
      setPinModalOpen(false);
      showToast("Mode Pencatat aktif");
    } catch (err) {
      setPinInput("");
      setPinError(err instanceof Error ? err.message : "Gagal verifikasi PIN.");
    } finally {
      setVerifyingPin(false);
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
      showToast("Rekap WA tersalin");
    } catch {
      showToast("Gagal menyalin rekap", "error");
    }
  };

  const handleStartNextRound = async () => {
    if (busyLockRef.current || !requirePin()) return;

    const nextRoundNumber =
      matches.reduce((max, m) => Math.max(max, m.round_number), 0) + 1;

    const proposed = generateNextAmericanoMatch(sessionPlayers, matches, {
      seedKey: `${session.id}:${nextRoundNumber}`,
      targetPoints: session.target_points,
      playerPriorAvg: initialPlayerPriorAvg,
      playerPriorMatches: initialPlayerPriorMatches,
    });
    if (!proposed) {
      showToast("Minimal 4 pemain aktif", "error");
      return;
    }

    busyLockRef.current = "next-round";
    setBusyAction("next-round");
    try {
      await apiCreateMatch({
        sessionId: session.id,
        roundNumber: nextRoundNumber,
        courtNumber: 1,
        teamA: proposed.teamA,
        teamB: proposed.teamB,
      });
      setRecentShuffles([proposed.signature]);
      await refreshSession();
      showToast(`Ronde ${nextRoundNumber} siap`);
    } catch (err) {
      handleMutationError(err, "Gagal membuat ronde");
    } finally {
      busyLockRef.current = null;
      setBusyAction(null);
    }
  };

  const handleReshuffleActiveMatch = async () => {
    if (busyLockRef.current || !requirePin() || !activeMatch) return;

    const pastMatches = matches.filter((m) => m.id !== activeMatch.id);
    const currentSig = lineupSignature(
      [activeMatch.team_a_p1, activeMatch.team_a_p2],
      [activeMatch.team_b_p1, activeMatch.team_b_p2]
    );
    const excluded = Array.from(new Set([...recentShuffles, currentSig]));

    const proposed = generateNextAmericanoMatch(sessionPlayers, pastMatches, {
      excludeSignatures: excluded,
      targetPoints: session.target_points,
      playerPriorAvg: initialPlayerPriorAvg,
      playerPriorMatches: initialPlayerPriorMatches,
    });
    if (!proposed) {
      showToast("Tidak cukup pemain aktif", "error");
      return;
    }

    busyLockRef.current = "reshuffle";
    setBusyAction("reshuffle");
    try {
      await apiUpdateMatchLineup({
        sessionId: session.id,
        matchId: activeMatch.id,
        teamA: proposed.teamA,
        teamB: proposed.teamB,
      });
      setRecentShuffles((prev) => [...prev.slice(-5), proposed.signature]);
      await refreshSession();
      showToast("Komposisi diacak ulang");
    } catch (err) {
      handleMutationError(err, "Gagal acak ulang");
    } finally {
      busyLockRef.current = null;
      setBusyAction(null);
    }
  };

  const handleLiveScoreChange = async (nextA: number, nextB: number) => {
    if (!requirePin() || !activeMatch) return;
    if (nextA < 0 || nextB < 0 || nextA + nextB > session.target_points) {
      return;
    }

    const matchId = activeMatch.id;
    setMatches((prev) =>
      prev.map((m) =>
        m.id === matchId ? { ...m, score_a: nextA, score_b: nextB } : m
      )
    );

    try {
      await getScoreQueue().enqueue({
        matchId,
        scoreA: nextA,
        scoreB: nextB,
      });
      if (!mountedRef.current) return;
      lastConfirmedMatchesRef.current = lastConfirmedMatchesRef.current.map(
        (m) =>
          m.id === matchId ? { ...m, score_a: nextA, score_b: nextB } : m
      );
    } catch (err) {
      if (!mountedRef.current) return;
      const confirmedMatch = lastConfirmedMatchesRef.current.find(
        (m) => m.id === matchId
      );
      if (confirmedMatch) {
        setMatches((prev) =>
          prev.map((m) =>
            m.id === matchId
              ? {
                  ...m,
                  score_a: confirmedMatch.score_a,
                  score_b: confirmedMatch.score_b,
                }
              : m
          )
        );
      }
      handleMutationError(err, "Gagal update skor");
      await refreshSession();
    }
  };

  const handleCompleteActiveMatch = async (
    scoreA?: number,
    scoreB?: number
  ): Promise<boolean> => {
    if (busyLockRef.current || !requirePin() || !activeMatch) return false;

    const matchId = activeMatch.id;
    const roundNumber = activeMatch.round_number;
    const finalA = scoreA ?? activeMatch.score_a;
    const finalB = scoreB ?? activeMatch.score_b;

    busyLockRef.current = "complete-match";
    setBusyAction("complete-match");
    try {
      await getScoreQueue().enqueue({
        matchId,
        scoreA: finalA,
        scoreB: finalB,
        status: "completed",
      });
      if (!mountedRef.current) return true;
      setFullScreenOpen(false);
      await refreshSession();
      showToast(`Ronde ${roundNumber} selesai (${finalA}–${finalB})`);
      return true;
    } catch (err) {
      if (mountedRef.current) {
        handleMutationError(err, "Gagal menyimpan skor");
      }
      return false;
    } finally {
      busyLockRef.current = null;
      setBusyAction(null);
    }
  };

  const handleAddPlayer = async (nameToAdd: string) => {
    if (busyLockRef.current || !requirePin()) return;
    const clean = formatPlayerName(nameToAdd);
    if (!clean) return;

    const currentRound =
      matches.reduce((max, m) => Math.max(max, m.round_number), 0) + 1;

    busyLockRef.current = "add-player";
    setBusyAction("add-player");
    try {
      await apiAddSessionPlayer({
        sessionId: session.id,
        name: clean,
        joinedAtRound: currentRound,
      });
      setNewPlayerName("");
      await refreshSession();
      showToast(`${clean} masuk antrian`);
    } catch (err) {
      handleMutationError(err, "Gagal menambah pemain");
    } finally {
      busyLockRef.current = null;
      setBusyAction(null);
    }
  };

  const handleStatusChange = async (
    playerId: string,
    status: PlayerSessionStatus
  ) => {
    if (!requirePin()) return;

    const prevSnapshot = sessionPlayers;
    setSessionPlayers((prev) =>
      prev.map((sp) => (sp.player_id === playerId ? { ...sp, status } : sp))
    );

    try {
      await apiSetSessionPlayerStatus({
        sessionId: session.id,
        playerId,
        status,
      });
      const label =
        status === "active"
          ? "Aktif"
          : status === "paused"
            ? "Istirahat"
            : "Pulang";
      showToast(`${getPlayerName(playerId)} • ${label}`);
    } catch (err) {
      setSessionPlayers(prevSnapshot);
      handleMutationError(err, "Gagal ubah status");
      await refreshSession();
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    if (!requirePin()) return;

    setBusyAction(`del-${matchId}`);
    try {
      await apiDeleteMatch(session.id, matchId);
      await refreshSession();
      showToast("Match dihapus");
    } catch (err) {
      handleMutationError(err, "Gagal menghapus match");
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleSessionStatus = async () => {
    if (busyLockRef.current || !requirePin()) return;

    const nextStatus = session.status === "active" ? "completed" : "active";
    busyLockRef.current = "session-status";
    setBusyAction("session-status");
    try {
      await apiSetSessionStatus(session.id, nextStatus);
      setEndSessionModalOpen(false);
      setSettingsModalOpen(false);
      await refreshSession();
      if (nextStatus === "completed") {
        setActiveTab("standings");
        void fireMvpConfetti();
        playVictoryChime();
      }
      showToast(
        nextStatus === "completed" ? "Sesi selesai • MVP tercatat!" : "Sesi dibuka kembali"
      );
    } catch (err) {
      handleMutationError(err, "Gagal ubah status sesi");
    } finally {
      busyLockRef.current = null;
      setBusyAction(null);
    }
  };

  const onInlinePointerDown = (
    team: "A" | "B",
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if ((e.target as HTMLElement).closest("button")) return;
    if (inlinePointerRef.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    inlinePointerRef.current = {
      team,
      x: e.clientX,
      y: e.clientY,
      pointerId: e.pointerId,
    };
  };

  const onInlinePointerUp = (
    team: "A" | "B",
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const start = inlinePointerRef.current;
    if (!start || start.team !== team || start.pointerId !== e.pointerId) return;
    inlinePointerRef.current = null;
    if (!activeMatch) return;

    const dx = Math.abs(e.clientX - start.x);
    const dy = e.clientY - start.y;

    if (dy >= 38 && dy > dx * 1.2) {
      if (team === "A" && activeMatch.score_a > 0) {
        handleLiveScoreChange(activeMatch.score_a - 1, activeMatch.score_b);
      } else if (team === "B" && activeMatch.score_b > 0) {
        handleLiveScoreChange(activeMatch.score_a, activeMatch.score_b - 1);
      }
      return;
    }

    if (dx < 16 && Math.abs(dy) < 16) {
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
    <div className="court-backdrop mx-auto flex min-h-dvh w-full max-w-xl flex-col pb-24 landscape-nav:max-w-none landscape-nav:pb-6 landscape-nav:pl-[env(safe-area-inset-left)] landscape-nav:pr-[env(safe-area-inset-right)]">
      {/* Minimal Crisp Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#070B14]/90 px-3 py-3 backdrop-blur-md pt-safe sm:px-4 landscape-compact:py-1.5">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-1.5 sm:gap-2 landscape-wide:max-w-5xl">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
            <Link
              href="/"
              aria-label="Kembali ke beranda"
              className="touch-hit flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#0F1624] text-[#8B9BB4] transition hover:text-white landscape-compact:h-8 landscape-compact:w-8"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => setLandscapeNavOpen((prev) => !prev)}
              aria-label="Buka menu navigasi"
              aria-expanded={landscapeNavOpen}
              className={`touch-hit hidden h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition landscape-nav:flex landscape-wide:hidden landscape-compact:h-8 ${
                landscapeNavOpen
                  ? "border-[#D4FF00]/40 bg-[#D4FF00]/12 text-[#D4FF00]"
                  : "border-white/10 bg-[#0F1624] text-[#CBD5E1] hover:border-white/25 hover:text-white"
              }`}
            >
              <PanelLeft className="h-3.5 w-3.5" />
              <span>
                {effectiveTab === "court"
                  ? "Court"
                  : effectiveTab === "standings"
                    ? "Klasemen"
                    : effectiveTab === "players"
                      ? "Pemain"
                      : "Riwayat"}
              </span>
            </button>
            <div className="min-w-0 flex-1 landscape-compact:flex landscape-compact:items-baseline landscape-compact:gap-2.5 landscape-wide:block">
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    session.status === "active"
                      ? "animate-pulse bg-[#D4FF00]"
                      : "bg-[#64748B]"
                  }`}
                />
                <h1 className="truncate text-sm font-black tracking-tight text-white sm:text-base">
                  {session.title}
                </h1>
              </div>
              <p className="truncate font-mono text-[10px] uppercase tracking-normal text-[#94A3B8] sm:tracking-wider landscape-wide:tracking-normal">
                {session.target_points} PTS •{" "}
                {isCompleted
                  ? `${sessionPlayers.length} PEMAIN`
                  : `${activePlayers.length} AKTIF`}{" "}
                • {completedMatches.length}
                <span className="hidden min-[390px]:inline landscape-wide:hidden xl:inline">
                  {" "}
                  RONDE
                </span>
                <span className="min-[390px]:hidden landscape-wide:inline xl:hidden">
                  R
                </span>
              </p>
            </div>
          </div>

          {/* 1-tap inline segmented tabs on wide landscape / tablet / desktop */}
          <nav
            aria-label="Navigasi sesi"
            className="hidden shrink-0 items-center gap-0.5 rounded-full border border-white/10 bg-[#0F1624] p-1 landscape-wide:flex lg:gap-1"
          >
            {(isCompleted
              ? ([
                  { key: "standings", label: "Klasemen", icon: Trophy },
                  { key: "history", label: "Riwayat", icon: History },
                ] as const)
              : ([
                  { key: "court", label: "Court", icon: Play },
                  { key: "standings", label: "Klasemen", icon: Trophy },
                  { key: "players", label: "Pemain", icon: Users },
                  { key: "history", label: "Riwayat", icon: History },
                ] as const)
            ).map(({ key, label, icon: Icon }) => {
              const active = effectiveTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleTabChange(key)}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold transition landscape-compact:py-1 lg:gap-1.5 lg:px-3 ${
                    active
                      ? "bg-[#D4FF00] text-[#070B14]"
                      : "text-[#8B9BB4] hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShareQrOpen(true)}
              aria-label="Bagikan & QR sesi"
              className="touch-hit flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#0F1624] text-[#CBD5E1] transition hover:border-[#D4FF00]/40 hover:text-[#D4FF00] landscape-compact:h-8 landscape-compact:w-8"
            >
              <QrCode className="h-4 w-4" />
            </button>

            {!isCompleted && (
              <button
                type="button"
                onClick={() => {
                  if (canEdit) {
                    showToast("Mode Pencatat aktif");
                  } else {
                    setPinError(null);
                    setPinModalOpen(true);
                  }
                }}
                aria-label={canEdit ? "Mode Pencatat aktif" : "Buka akses PIN Pencatat"}
                className={`flex h-9 items-center gap-1 rounded-full px-2.5 font-mono text-[11px] font-bold transition sm:gap-1.5 sm:px-3 landscape-compact:h-8 ${
                  canEdit
                    ? "border border-[#D4FF00]/35 bg-[#D4FF00]/12 text-[#D4FF00]"
                    : "border border-white/15 bg-[#0F1624] text-amber-300"
                }`}
              >
                {canEdit ? (
                  <>
                    <Unlock className="h-3 w-3 shrink-0" />
                    <span className="hidden min-[420px]:inline landscape-wide:hidden lg:inline">
                      PENCATAT
                    </span>
                    <span className="min-[420px]:hidden landscape-wide:inline lg:hidden">
                      EDIT
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3 shrink-0" />
                    <span>PIN</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              aria-label="Pengaturan sesi"
              className="touch-hit flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#0F1624] text-[#8B9BB4] transition hover:text-white landscape-compact:h-8 landscape-compact:w-8"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-5 landscape-wide:max-w-5xl landscape-compact:pt-3">
        {/* ================= TAB 1: COURT ================= */}
        {effectiveTab === "court" && (
          <div className="space-y-4 landscape-compact:space-y-2.5">
            {session.status === "completed" && (
              <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0F1624] px-4 py-3.5">
                <div>
                  <p className="text-sm font-bold text-white">Sesi Selesai</p>
                  <p className="text-xs text-[#8B9BB4]">
                    Rekap tersedia di tab Klasemen
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleSessionStatus}
                  className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/10"
                >
                  Buka Lagi
                </button>
              </div>
            )}

            <div
              className={
                restingPlayers.length > 0
                  ? "space-y-4 landscape-compact:space-y-2.5 landscape-wide:grid landscape-wide:grid-cols-[minmax(0,1.35fr)_minmax(0,0.85fr)] landscape-wide:items-start landscape-wide:gap-4 landscape-wide:space-y-0"
                  : "space-y-4 landscape-compact:space-y-2.5"
              }
            >
              <div className="space-y-4 landscape-compact:space-y-2.5">
                {activeMatch ? (
                  <>
                    {/* Match Top Strip */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex shrink-0 items-center gap-1.5 font-mono sm:gap-2">
                        <span className="whitespace-nowrap rounded-md bg-white/[0.08] px-2.5 py-1 text-xs font-black tracking-wider text-white">
                          R{String(activeMatch.round_number).padStart(2, "0")}
                        </span>
                        <span className="whitespace-nowrap text-xs font-bold tabular-nums text-[#8B9BB4]">
                          {activeMatch.score_a + activeMatch.score_b}/
                          {session.target_points}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setScoringInfoOpen(true)}
                          aria-label="Cara hitung skor"
                          title="Cara hitung skor & ganti servis"
                          className="touch-hit flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#0F1624] text-[#8B9BB4] transition hover:text-white"
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setSwappedSides((prev) => !prev)}
                          aria-label="Tukar sisi kiri dan kanan di layar ini"
                          title="Tukar sisi kiri/kanan di layar HP ini"
                          className={`touch-hit flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition ${
                            swappedSides
                              ? "border-[#D4FF00]/40 bg-[#D4FF00]/15 text-[#D4FF00]"
                              : "border-white/10 bg-[#0F1624] text-[#8B9BB4] hover:text-white"
                          }`}
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setFullScreenOpen(true)}
                          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#D4FF00] px-3 py-2 text-xs font-black uppercase tracking-wider text-[#070B14] transition hover:brightness-105 active:scale-95 sm:px-4"
                        >
                          <Maximize2 className="h-3.5 w-3.5 shrink-0" />
                          <span>Full Screen</span>
                        </button>
                      </div>
                    </div>

                    {/* First-server picker (only shown at 0-0 before match starts) */}
                    {activeMatch.score_a + activeMatch.score_b === 0 && (
                      <div className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#0F1624] px-3.5 py-2 landscape-compact:py-1.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#8B9BB4]">
                      Servis Pertama
                    </span>
                    <div className="flex gap-1 rounded-full bg-[#070B14] p-0.5 font-mono text-[11px]">
                      <button
                        type="button"
                        onClick={() => setFirstServer("A")}
                        className={`rounded-full px-3 py-1 font-black transition ${
                          firstServer === "A"
                            ? "bg-[#38BDF8] text-[#070B14]"
                            : "text-[#8B9BB4] hover:text-white"
                        }`}
                      >
                        TIM A
                      </button>
                      <button
                        type="button"
                        onClick={() => setFirstServer("B")}
                        className={`rounded-full px-3 py-1 font-black transition ${
                          firstServer === "B"
                            ? "bg-[#FB7185] text-[#070B14]"
                            : "text-[#8B9BB4] hover:text-white"
                        }`}
                      >
                        TIM B
                      </button>
                    </div>
                  </div>
                )}

                {/* Courtside Split Scoreboard Card */}
                {(() => {
                  const serve = getServeState(
                    activeMatch.score_a,
                    activeMatch.score_b,
                    session.target_points,
                    firstServer
                  );
                  const sides: TeamSide[] = swappedSides
                    ? ["B", "A"]
                    : ["A", "B"];

                  return (
                    <div
                      className="relative grid grid-cols-2 overflow-hidden rounded-3xl border border-white/10 bg-[#0F1624] select-none"
                      style={{ touchAction: "pan-x" }}
                    >
                      {/* Center Net Divider */}
                      <div className="pointer-events-none absolute inset-y-4 left-1/2 z-10 w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-white/20 to-transparent" />

                      {sides.map((team, idx) => {
                        const isA = team === "A";
                        const p1 = isA
                          ? activeMatch.team_a_p1
                          : activeMatch.team_b_p1;
                        const p2 = isA
                          ? activeMatch.team_a_p2
                          : activeMatch.team_b_p2;
                        const score = isA
                          ? activeMatch.score_a
                          : activeMatch.score_b;
                        const isServing =
                          !serve.isComplete && serve.servingTeam === team;

                        return (
                          <div
                            key={team}
                            onPointerDown={(e) => onInlinePointerDown(team, e)}
                            onPointerUp={(e) => onInlinePointerUp(team, e)}
                            onPointerCancel={(e) => {
                              if (
                                inlinePointerRef.current?.pointerId ===
                                e.pointerId
                              ) {
                                inlinePointerRef.current = null;
                              }
                            }}
                            className={`relative flex cursor-pointer flex-col items-center justify-between bg-gradient-to-b to-transparent px-3 pb-4 pt-5 text-center transition landscape-compact:pb-2.5 landscape-compact:pt-3 ${
                              isA
                                ? "from-[#38BDF8]/[0.12] active:bg-[#38BDF8]/20"
                                : "from-[#FB7185]/[0.12] active:bg-[#FB7185]/20"
                            }`}
                          >
                            <div className="w-full">
                              <span
                                className={`font-mono text-[10px] font-black uppercase tracking-[0.22em] ${
                                  isA ? "text-[#38BDF8]" : "text-[#FB7185]"
                                }`}
                              >
                                TIM {team}
                              </span>
                              <p className="mt-1.5 truncate text-sm font-extrabold text-white">
                                {getPlayerName(p1)}
                              </p>
                              <p className="truncate text-sm font-extrabold text-white/90">
                                {getPlayerName(p2)}
                              </p>
                            </div>

                            {/* Serve Badge + Dots (read-only once match starts) */}
                            <div className="mt-2.5 flex h-6 items-center justify-center landscape-compact:mt-1.5">
                              {isServing ? (
                                <span className="pointer-events-none inline-flex items-center gap-1.5 rounded-full border border-[#D4FF00]/40 bg-[#D4FF00]/12 px-2.5 py-0.5 font-mono text-[10px] font-black text-[#D4FF00]">
                                  <span>
                                    {serve.isFinalPoint ? "FINAL" : "SERVIS"}
                                  </span>
                                  <span className="flex items-center gap-0.5">
                                    {Array.from(
                                      { length: serve.servesInThisTurn },
                                      (_, dotIdx) => (
                                        <span
                                          key={dotIdx}
                                          className={`h-1.5 w-1.5 rounded-full ${
                                            dotIdx < serve.serveNumberInTurn
                                              ? "bg-[#D4FF00]"
                                              : "bg-[#D4FF00]/25"
                                          }`}
                                        />
                                      )
                                    )}
                                  </span>
                                </span>
                              ) : (
                                <span className="pointer-events-none font-mono text-[9px] uppercase tracking-widest text-white/20">
                                  RECEIVE
                                </span>
                              )}
                            </div>

                            <p className="my-3.5 font-mono text-7xl font-black leading-none tabular-nums text-white landscape-compact:my-1.5 landscape-compact:text-5xl">
                              <NumberFlow value={score} willChange />
                            </p>

                            <div
                              className={`flex w-full items-center justify-between px-1 ${
                                idx === 1 ? "flex-row-reverse" : ""
                              }`}
                            >
                              <button
                                type="button"
                                disabled={score === 0}
                                onClick={() =>
                                  isA
                                    ? handleLiveScoreChange(
                                        activeMatch.score_a - 1,
                                        activeMatch.score_b
                                      )
                                    : handleLiveScoreChange(
                                        activeMatch.score_a,
                                        activeMatch.score_b - 1
                                      )
                                }
                                aria-label={`Kurangi skor Tim ${team}`}
                                className="touch-hit flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-[#8B9BB4] hover:text-white disabled:opacity-25"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                              <span
                                className={`font-mono text-[10px] ${
                                  isA
                                    ? "text-[#38BDF8]/70"
                                    : "text-[#FB7185]/70"
                                }`}
                              >
                                TAP +1 • ↓ -1
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* Slim Progress Bar */}
                <div className="h-1 overflow-hidden rounded-full bg-white/[0.08]">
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

                {/* Compact Tool Strip + Finish CTA (single row in landscape) */}
                <div className="space-y-2.5 landscape-nav:flex landscape-nav:items-stretch landscape-nav:gap-2 landscape-nav:space-y-0">
                  <div className="grid grid-cols-3 gap-2 landscape-nav:shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (!requirePin()) return;
                        setQuickScoreOpen(true);
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0F1624] py-3 text-xs font-bold text-[#CBD5E1] transition hover:border-white/20 hover:text-white landscape-nav:px-3 landscape-compact:py-2"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[#D4FF00]" />
                      <span>Quick 21</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction === "reshuffle"}
                      onClick={handleReshuffleActiveMatch}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0F1624] py-3 text-xs font-bold text-[#CBD5E1] transition hover:border-white/20 hover:text-white disabled:opacity-40 landscape-nav:px-3 landscape-compact:py-2"
                    >
                      <Shuffle className="h-3.5 w-3.5 text-[#38BDF8]" />
                      <span>Acak</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!requirePin()) return;
                        setSwapModalOpen(true);
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0F1624] py-3 text-xs font-bold text-[#CBD5E1] transition hover:border-white/20 hover:text-white landscape-nav:px-3 landscape-compact:py-2"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5 text-[#FB7185]" />
                      <span>Tukar</span>
                    </button>
                  </div>

                  {/* Finish CTA */}
                  <button
                    type="button"
                    disabled={busyAction === "complete-match"}
                    onClick={() => handleCompleteActiveMatch()}
                    className={`flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-sm font-black uppercase tracking-wider transition active:scale-[0.99] disabled:opacity-50 landscape-nav:flex-1 landscape-compact:py-2.5 ${
                      activeMatch.score_a + activeMatch.score_b >=
                      session.target_points
                        ? "bg-[#D4FF00] text-[#070B14] shadow-lg shadow-[#D4FF00]/20"
                        : "border border-white/10 bg-[#162033] text-white hover:bg-white/15"
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {activeMatch.score_a + activeMatch.score_b >=
                    session.target_points
                      ? `Selesai Ronde ${activeMatch.round_number} (${activeMatch.score_a}–${activeMatch.score_b})`
                      : `Simpan Skor (${activeMatch.score_a}–${activeMatch.score_b})`}
                  </button>
                </div>
              </>
            ) : (
              session.status === "active" && (
                <div className="rounded-3xl border border-white/10 bg-[#0F1624] p-6 text-center">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#D4FF00]">
                    NEXT MATCH
                  </p>
                  <h2 className="mt-1.5 text-2xl font-black tracking-tight text-white">
                    Ronde {completedMatches.length + 1}
                  </h2>

                  {nextUpPreview && (
                    <div className="mt-4 rounded-2xl border border-white/[0.08] bg-[#070B14] p-3 text-left">
                      <p className="mb-2 text-center font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#94A3B8]">
                        Prediksi 4 Pemain
                      </p>
                      <div className="grid grid-cols-2 gap-1.5 landscape-nav:grid-cols-4">
                        {nextUpPreview.nextPlayers.map((np) => {
                          const p = playersMap.get(np.playerId);
                          return (
                            <div
                              key={np.playerId}
                              className="flex items-center justify-between gap-1.5 rounded-xl border border-white/[0.08] bg-[#0F1624] px-2.5 py-2"
                            >
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{
                                    backgroundColor:
                                      p?.avatar_color ?? "#38BDF8",
                                  }}
                                />
                                <span className="truncate text-xs font-bold text-white">
                                  {getPlayerName(np.playerId)}
                                </span>
                              </div>
                              <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#94A3B8]">
                                {np.matchesPlayed}x
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={
                      activePlayers.length < 4 || busyAction === "next-round"
                    }
                    onClick={handleStartNextRound}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D4FF00] py-4 text-sm font-black uppercase tracking-wider text-[#070B14] transition hover:brightness-105 active:scale-[0.98] disabled:opacity-40"
                  >
                    <Shuffle className="h-4 w-4 stroke-[2.5]" />
                    {busyAction === "next-round"
                      ? "Mengacak..."
                      : `Mulai Ronde ${completedMatches.length + 1}`}
                  </button>

                  {activePlayers.length < 4 && (
                    <p className="mt-3 text-xs font-semibold text-amber-300">
                      Butuh minimal 4 pemain aktif ({activePlayers.length}/4).
                    </p>
                  )}
                </div>
              )
            )}
              </div>

            {/* Next Up Preview & Waiting Bench */}
            {activeMatch && nextUpPreview && restingPlayers.length > 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0F1624]/80 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#D4FF00]" />
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#CBD5E1]">
                      Next Up • Ronde {nextUpPreview.nextRoundNumber}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTabChange("players")}
                    className="font-mono text-[11px] font-bold text-[#D4FF00] hover:underline"
                  >
                    + Telat
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 landscape-nav:grid-cols-4 landscape-wide:grid-cols-2">
                  {nextUpPreview.nextPlayers.map((np) => {
                    const p = playersMap.get(np.playerId);
                    const isEntering = !np.isOnCourtNow;
                    return (
                      <div
                        key={np.playerId}
                        className={`rounded-xl border px-3 py-2.5 transition ${
                          isEntering
                            ? "border-[#D4FF00]/30 bg-[#D4FF00]/[0.06]"
                            : "border-white/[0.08] bg-[#070B14]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{
                                backgroundColor: p?.avatar_color ?? "#38BDF8",
                              }}
                            />
                            <span className="truncate text-xs font-extrabold text-white">
                              {getPlayerName(np.playerId)}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#94A3B8]">
                            {np.matchesPlayed}x
                          </span>
                        </div>
                        <div className="mt-1.5">
                          <span
                            className={`inline-flex rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide ${
                              isEntering
                                ? "bg-[#D4FF00]/15 text-[#D4FF00]"
                                : "bg-[#38BDF8]/12 text-[#38BDF8]"
                            }`}
                          >
                            {np.reasonLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {nextUpPreview.waitingBench.length > 0 && (
                  <div className="mt-3 border-t border-white/[0.06] pt-2.5">
                    <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#94A3B8]">
                      Antre Berikutnya ({nextUpPreview.waitingBench.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {nextUpPreview.waitingBench.map((wp) => {
                        const p = playersMap.get(wp.playerId);
                        return (
                          <div
                            key={wp.playerId}
                            className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#070B14] px-2.5 py-1 text-xs"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{
                                backgroundColor: p?.avatar_color ?? "#38BDF8",
                              }}
                            />
                            <span className="font-bold text-white">
                              {getPlayerName(wp.playerId)}
                            </span>
                            <span className="font-mono text-[10px] tabular-nums text-[#94A3B8]">
                              {wp.matchesPlayed}x
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              restingPlayers.length > 0 && (
                <div className="rounded-2xl border border-white/[0.06] bg-[#0F1624]/70 p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#94A3B8]">
                      {activeMatch
                        ? "Bench / Antri"
                        : nextUpPreview && nextUpPreview.waitingBench.length > 0
                          ? "Antre Berikutnya"
                          : "Siap Main"}{" "}
                      (
                      {!activeMatch &&
                      nextUpPreview &&
                      nextUpPreview.waitingBench.length > 0
                        ? nextUpPreview.waitingBench.length
                        : restingPlayers.length}
                      )
                    </span>
                    <button
                      type="button"
                      onClick={() => handleTabChange("players")}
                      className="font-mono text-[11px] font-bold text-[#D4FF00] hover:underline"
                    >
                      + Telat
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(!activeMatch &&
                    nextUpPreview &&
                    nextUpPreview.waitingBench.length > 0
                      ? nextUpPreview.waitingBench.map((wp) => ({
                          id: wp.playerId,
                          playerId: wp.playerId,
                          color:
                            playersMap.get(wp.playerId)?.avatar_color ??
                            "#38BDF8",
                          matchesPlayed: wp.matchesPlayed,
                        }))
                      : restingPlayers.map((sp) => ({
                          id: sp.id,
                          playerId: sp.player_id,
                          color: sp.player?.avatar_color ?? "#38BDF8",
                          matchesPlayed:
                            queueStats.get(sp.player_id)?.matchesPlayed ?? 0,
                        }))
                    ).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#070B14] px-3 py-1 text-xs"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-bold text-white">
                          {getPlayerName(item.playerId)}
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-[#94A3B8]">
                          {item.matchesPlayed}x
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )
            )}
            </div>
          </div>
        )}

        {/* ================= TAB 2: KLASEMEN ================= */}
        {effectiveTab === "standings" && (
          <div className="space-y-4">
            {/* Completed Session Recap Hero */}
            {isCompleted && (
              <SessionRecapHero
                playedAt={session.played_at}
                targetPoints={session.target_points}
                totalPlayers={sessionPlayers.length}
                completedRounds={completedMatches.length}
                lockState={lockState}
                highlights={matchHighlights}
                getPlayerName={getPlayerName}
                onCopyWhatsApp={handleCopyWhatsAppRecap}
                onOpenShareQr={() => setShareQrOpen(true)}
              />
            )}
            {/* Official Top 3 Podium (always ranked by official AVG; falls back to MVP strip when < 3 ranked players) */}
            {(() => {
              const officialRanked = standings.filter((s) => s.matchesPlayed > 0);
              if (officialRanked.length >= 3) {
                return (
                  <LeaderboardPodium
                    entries={officialRanked.slice(0, 3).map((s) => ({
                      id: s.playerId,
                      name: s.name,
                      avatarColor: s.avatarColor,
                      primaryValue: s.avgPoints.toFixed(1),
                      primaryLabel: "AVG",
                      subLabel: `${s.wins}W–${s.losses}L • ${s.matchesPlayed}GP`,
                      badgeText: s.isMvp ? "MVP" : undefined,
                    }))}
                  />
                );
              }
              const mvp = standings.find((s) => s.isMvp);
              if (!mvp) return null;
              return (
                <div className="relative overflow-hidden rounded-2xl border border-[#D4FF00]/30 bg-[#0F1624] p-4">
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-[#D4FF00]" />
                  <div className="flex items-center justify-between pl-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D4FF00] text-[#070B14]">
                        <Crown className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4FF00]">
                          MVP SESI
                        </p>
                        <p className="text-base font-black text-white">
                          {mvp.name}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-2xl font-black tabular-nums text-[#D4FF00]">
                        {mvp.avgPoints.toFixed(1)}
                      </p>
                      <p className="font-mono text-[10px] text-[#8B9BB4]">
                        {mvp.wins}W–{mvp.losses}L • {mvp.matchesPlayed}GP
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Table Sort Bar (placed right above table so AVG | TOTAL clearly sorts the table only) */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setScoringInfoOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0F1624] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#8B9BB4] transition hover:border-white/25 hover:text-white"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#D4FF00]" />
                <span>Cara Hitung Poin</span>
              </button>
              <div className="flex rounded-full border border-white/10 bg-[#0F1624] p-0.5 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={() => setSortBy("avg")}
                  className={`rounded-full px-3 py-1 font-bold transition ${
                    sortBy === "avg"
                      ? "bg-[#D4FF00] text-[#070B14]"
                      : "text-[#8B9BB4]"
                  }`}
                >
                  AVG
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy("total")}
                  className={`rounded-full px-3 py-1 font-bold transition ${
                    sortBy === "total"
                      ? "bg-[#D4FF00] text-[#070B14]"
                      : "text-[#8B9BB4]"
                  }`}
                >
                  TOTAL
                </button>
              </div>
            </div>

            {/* Standings Table */}
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0F1624]">
              <div className="grid grid-cols-[1.85rem_1fr_2.85rem_2.45rem_2.75rem_2rem] items-center border-b border-white/[0.06] px-3 py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] sm:grid-cols-[2.25rem_1fr_3.3rem_3rem_3.2rem_2.4rem] sm:px-3.5">
                <span>RK</span>
                <span>PLAYER</span>
                <span className="text-right">AVG</span>
                <span className="text-right">PTS</span>
                <span className="text-right">W–L</span>
                <span className="text-right">GP</span>
              </div>
              <div className="divide-y divide-white/[0.05]">
                {displayedStandings.map((s, idx) => {
                  const rankStr =
                    s.matchesPlayed === 0
                      ? "—"
                      : String(idx + 1).padStart(2, "0");
                  const rankColor =
                    s.matchesPlayed === 0
                      ? "text-[#64748B]"
                      : idx === 0
                        ? "text-[#D4FF00]"
                        : idx === 1
                          ? "text-slate-200"
                          : idx === 2
                            ? "text-amber-400"
                            : "text-[#94A3B8]";

                  const rowContent = (
                    <>
                      <span
                        className={`font-mono text-xs font-black tabular-nums ${rankColor}`}
                      >
                        {rankStr}
                      </span>
                      <div className="min-w-0 pr-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-bold text-white">
                            {s.name}
                          </span>
                          {s.isMvp && (
                            <Crown className="h-3.5 w-3.5 shrink-0 text-[#D4FF00]" />
                          )}
                          {s.matchesPlayed > 0 && (
                            <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-[#64748B] sm:block" />
                          )}
                        </div>
                        {s.status !== "active" && (
                          <span className="font-mono text-[10px] uppercase text-[#94A3B8]">
                            {s.status === "paused" ? "Istirahat" : "Pulang"}
                          </span>
                        )}
                      </div>
                      <span className="text-right font-mono font-extrabold tabular-nums text-white">
                        {s.matchesPlayed > 0 ? s.avgPoints.toFixed(1) : "—"}
                      </span>
                      <span className="text-right font-mono text-xs tabular-nums text-[#8B9BB4]">
                        {s.pointsFor}
                      </span>
                      <span className="text-right font-mono text-xs tabular-nums text-[#CBD5E1]">
                        {s.wins}–{s.losses}
                      </span>
                      <span className="text-right font-mono text-xs tabular-nums text-[#94A3B8]">
                        {s.matchesPlayed}
                      </span>
                    </>
                  );

                  if (s.matchesPlayed > 0) {
                    return (
                      <button
                        key={s.playerId}
                        type="button"
                        onClick={() => setStatsPlayerId(s.playerId)}
                        className="grid w-full grid-cols-[1.85rem_1fr_2.85rem_2.45rem_2.75rem_2rem] items-center px-3 py-3 text-left text-sm transition hover:bg-white/[0.04] active:bg-white/[0.06] sm:grid-cols-[2.25rem_1fr_3.3rem_3rem_3.2rem_2.4rem] sm:px-3.5"
                      >
                        {rowContent}
                      </button>
                    );
                  }

                  return (
                    <div
                      key={s.playerId}
                      className="grid grid-cols-[1.85rem_1fr_2.85rem_2.45rem_2.75rem_2rem] items-center px-3 py-3 text-sm sm:grid-cols-[2.25rem_1fr_3.3rem_3rem_3.2rem_2.4rem] sm:px-3.5"
                    >
                      {rowContent}
                    </div>
                  );
                })}
              </div>
              {standings.some((s) => s.matchesPlayed > 0) && (
                <p className="border-t border-white/[0.05] px-3.5 py-2 text-center font-mono text-[10px] text-[#94A3B8]">
                  Tap nama pemain untuk detail partner &amp; head-to-head sesi ini
                </p>
              )}
            </div>

            {/* Copy WhatsApp Recap (shown on bottom only for live sessions; completed sessions have it in Recap Hero) */}
            {!isCompleted && (
              <button
                type="button"
                onClick={handleCopyWhatsAppRecap}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] py-3.5 text-sm font-black tracking-wide text-[#062413] transition hover:brightness-105 active:scale-[0.98]"
              >
                <ClipboardCopy className="h-4 w-4" />
                Copy Rekap WhatsApp
              </button>
            )}
          </div>
        )}

        {/* ================= TAB 3: PEMAIN ================= */}
        {effectiveTab === "players" && (
          <div className="space-y-4">
            {/* Add Late Joiner */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0F1624] p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                <UserPlus className="h-4 w-4 text-[#D4FF00]" />
                <span>Tambah Pemain Telat</span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddPlayer(newPlayerName);
                }}
                className="mt-3 flex gap-2"
              >
                <input
                  type="text"
                  autoCapitalize="words"
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  placeholder="Nama pemain..."
                  className="flex-1 rounded-xl border border-white/10 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#D4FF00] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newPlayerName.trim() || busyAction === "add-player"}
                  className="rounded-xl bg-[#D4FF00] px-4 text-xs font-black uppercase tracking-wider text-[#070B14] transition active:scale-95 disabled:opacity-40"
                >
                  Tambah
                </button>
              </form>

              {availableDirectoryPlayers.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {availableDirectoryPlayers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={busyAction === "add-player"}
                      onClick={() => handleAddPlayer(p.name)}
                      className="rounded-full border border-white/10 bg-[#070B14] px-3 py-1 text-xs font-semibold text-[#CBD5E1] transition hover:border-[#D4FF00] hover:text-[#D4FF00] disabled:opacity-40"
                    >
                      + {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Roster */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                <span>Roster ({sessionPlayers.length})</span>
                <span>{activePlayers.length} aktif</span>
              </div>

              {sessionPlayers.map((sp) => {
                const q = queueStats.get(sp.player_id);
                const name = getPlayerName(sp.player_id);
                return (
                  <div
                    key={sp.id}
                    className="flex flex-col gap-2.5 rounded-2xl border border-white/[0.08] bg-[#0F1624] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-[#070B14]"
                        style={{
                          backgroundColor:
                            sp.player?.avatar_color ?? "#38BDF8",
                        }}
                      >
                        {getInitials(name)}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-white">{name}</p>
                        <p className="font-mono text-[10px] text-[#64748B]">
                          {q?.matchesPlayed ?? 0} GP
                          {sp.joined_at_round > 1
                            ? ` • JOIN R${sp.joined_at_round}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#070B14] p-1 text-[11px] font-bold">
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
                            ? "bg-[#D4FF00] text-[#070B14]"
                            : opt.id === "paused"
                              ? "bg-amber-400 text-[#070B14]"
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
                                : "text-[#8B9BB4] hover:text-white"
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
        {effectiveTab === "history" && (
          <div className="space-y-2.5 landscape-nav:grid landscape-nav:grid-cols-2 landscape-nav:gap-2.5 landscape-nav:space-y-0">
            {completedMatches.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.06] bg-[#0F1624]/60 p-8 text-center text-xs text-[#94A3B8] landscape-nav:col-span-2">
                Belum ada pertandingan selesai.
              </div>
            ) : (
              completedMatches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#0F1624] p-3.5 sm:p-4"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-mono text-[11px] font-bold text-[#94A3B8]">
                      R{String(m.round_number).padStart(2, "0")}
                    </span>
                    {!lockState.isLocked && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (!requirePin()) return;
                            setEditingHistoryMatch(m);
                          }}
                          aria-label={`Edit skor ronde ${m.round_number}`}
                          className="touch-hit flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-[#94A3B8] hover:text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === `del-${m.id}`}
                          onClick={() => handleDeleteMatch(m.id)}
                          aria-label={`Hapus ronde ${m.round_number}`}
                          className="touch-hit flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-[#94A3B8] hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 sm:gap-3">
                    <p
                      className={`text-left text-xs font-bold leading-snug sm:text-sm ${
                        m.score_a > m.score_b
                          ? "text-[#38BDF8]"
                          : "text-[#CBD5E1]"
                      }`}
                    >
                      {getPlayerName(m.team_a_p1)} &{" "}
                      {getPlayerName(m.team_a_p2)}
                    </p>

                    <div className="rounded-xl bg-[#070B14] px-2.5 py-1.5 font-mono text-sm font-black tabular-nums sm:px-3 sm:text-base">
                      <span className="text-[#38BDF8]">{m.score_a}</span>
                      <span className="mx-1 text-[#64748B] sm:mx-1.5">–</span>
                      <span className="text-[#FB7185]">{m.score_b}</span>
                    </div>

                    <p
                      className={`text-right text-xs font-bold leading-snug sm:text-sm ${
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
              ))
            )}
          </div>
        )}
      </main>

      {/* Animated Bottom Navigation (slide-over left drawer in landscape) */}
      <AnimatedBottomTabs
        activeKey={effectiveTab}
        onChange={handleTabChange}
        landscapeOpen={landscapeNavOpen}
        onLandscapeClose={() => setLandscapeNavOpen(false)}
        items={
          isCompleted
            ? ([
                { key: "standings", label: "Klasemen", icon: Trophy },
                { key: "history", label: "Riwayat", icon: History },
              ] as const)
            : ([
                { key: "court", label: "Court", icon: Play },
                { key: "standings", label: "Klasemen", icon: Trophy },
                { key: "players", label: "Pemain", icon: Users },
                { key: "history", label: "Riwayat", icon: History },
              ] as const)
        }
      />

      {/* Share & QR Modal */}
      <ShareSessionQrModal
        open={shareQrOpen}
        onClose={() => setShareQrOpen(false)}
        sessionTitle={session.title}
        sessionCode={session.code}
        targetPoints={session.target_points}
      />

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
          firstServer={firstServer}
          swappedSides={swappedSides}
          onToggleFirstServer={() =>
            setFirstServer((prev) => (prev === "A" ? "B" : "A"))
          }
          onToggleSwappedSides={() => setSwappedSides((prev) => !prev)}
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
          key={`quick-${activeMatch.id}`}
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
          onSubmit={async (a, b) => handleCompleteActiveMatch(a, b)}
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
            if (!requirePin()) return false;
            try {
              await apiUpdateMatchScore({
                sessionId: session.id,
                matchId: editingHistoryMatch.id,
                scoreA: a,
                scoreB: b,
                status: "completed",
              });
              await refreshSession();
              showToast(`Skor R${editingHistoryMatch.round_number} diperbarui`);
              return true;
            } catch (err) {
              handleMutationError(err, "Gagal memperbarui skor");
              throw err;
            }
          }}
        />
      )}

      {/* Swap Players Modal */}
      {activeMatch && (
        <SwapPlayersModal
          key={`swap-${activeMatch.id}`}
          open={swapModalOpen}
          onClose={() => setSwapModalOpen(false)}
          activePlayers={activePlayers}
          getPlayerName={getPlayerName}
          initialTeamA={[activeMatch.team_a_p1, activeMatch.team_a_p2]}
          initialTeamB={[activeMatch.team_b_p1, activeMatch.team_b_p2]}
          onSave={async (teamA, teamB) => {
            if (!requirePin()) return false;
            try {
              await apiUpdateMatchLineup({
                sessionId: session.id,
                matchId: activeMatch.id,
                teamA,
                teamB,
              });
              await refreshSession();
              showToast("Pemain diperbarui");
              return true;
            } catch (err) {
              handleMutationError(err, "Gagal memperbarui pemain");
              throw err;
            }
          }}
        />
      )}

      {/* Session Settings Menu Sheet (Hidden Admin & Session Controls) */}
      <SessionSettingsSheet
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        session={session}
        lockState={lockState}
        canEdit={canEdit}
        sessionPin={sessionPin}
        onOpenShareQr={() => setShareQrOpen(true)}
        onOpenScoringInfo={() => setScoringInfoOpen(true)}
        onLockScorer={async () => {
          await apiLockSession(session.id).catch(() => {});
          setIsUnlocked(false);
          setSessionPin(null);
          setSettingsModalOpen(false);
          showToast("Kembali ke Mode Nonton");
        }}
        onToggleSessionStatusAction={() => {
          setSettingsModalOpen(false);
          window.requestAnimationFrame(() => {
            if (!requirePin()) return;
            if (session.status === "active") {
              setEndSessionModalOpen(true);
            } else {
              handleToggleSessionStatus();
            }
          });
        }}
        onOpenAdminReopen={() => setAdminReopenModalOpen(true)}
        onOpenAdminResetPin={() => setAdminResetPinOpen(true)}
        onOpenDeleteSession={() => setDeleteSessionModalOpen(true)}
      />

      {/* PIN Unlock Sheet */}
      <PinUnlockSheet
        open={pinModalOpen}
        onClose={() => {
          setPinModalOpen(false);
          setPinInput("");
          setPinError(null);
        }}
        pinInput={pinInput}
        onPinInputChange={(val) => {
          setPinInput(val);
          if (pinError) setPinError(null);
        }}
        pinError={pinError}
        verifyingPin={verifyingPin}
        onSubmitPin={handleUnlockPin}
      />

      {/* End Session Confirmation Modal */}
      <ModalDialog
        open={endSessionModalOpen}
        onClose={() => setEndSessionModalOpen(false)}
        title="Akhiri Sesi?"
        subtitle="MVP sesi dicatat otomatis ke Leaderboard All-Time"
      >
        <div className="space-y-4">
          {(() => {
            const mvp = standings.find((s) => s.isMvp);
            if (!mvp) return null;
            return (
              <div className="flex items-center justify-between rounded-xl border border-[#D4FF00]/30 bg-[#D4FF00]/[0.07] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D4FF00] text-[#070B14]">
                    <Crown className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#D4FF00]">
                      Calon MVP Sesi
                    </p>
                    <p className="text-sm font-black text-white">{mvp.name}</p>
                  </div>
                </div>
                <div className="text-right font-mono">
                  <p className="text-lg font-black text-[#D4FF00]">
                    {mvp.avgPoints.toFixed(1)}
                  </p>
                  <p className="text-[10px] text-[#8B9BB4]">
                    {mvp.wins}W–{mvp.losses}L
                  </p>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => setEndSessionModalOpen(false)}
              className="rounded-xl border border-white/10 bg-[#162033] py-3 text-xs font-bold text-white"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={busyAction === "session-status"}
              onClick={handleToggleSessionStatus}
              className="rounded-xl bg-[#D4FF00] py-3 text-xs font-black uppercase tracking-wider text-[#070B14]"
            >
              Akhiri Sesi
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Scoring Info Modal (Casual Indonesian) */}
      <ScoringInfoModal
        open={scoringInfoOpen}
        onClose={() => setScoringInfoOpen(false)}
        targetPoints={session.target_points}
      />

      {/* Session-Scoped Player Profile Stats Modal */}
      <PlayerStatsModal
        open={statsPlayerId !== null}
        onClose={() => setStatsPlayerId(null)}
        playerId={statsPlayerId}
        players={mergedPlayers}
        matches={matches}
        sessions={[session]}
        scopeLabel={`Sesi: ${session.title}`}
        onSelectPlayer={setStatsPlayerId}
      />

      {/* Admin Reset Session PIN Modal */}
      <AdminResetPinModal
        open={adminResetPinOpen}
        onClose={() => setAdminResetPinOpen(false)}
        sessionId={session.id}
        sessionTitle={session.title}
        onReset={async (newPin) => {
          try {
            await apiUnlockSession(session.id, newPin);
            setIsUnlocked(true);
            setSessionPin(newPin);
          } catch {
            setIsUnlocked(false);
            setSessionPin(null);
          }
        }}
      />

      {/* Admin Force-Reopen Modal (Master PIN escape hatch for locked sessions) */}
      <AdminReopenModal
        open={adminReopenModalOpen}
        onClose={() => setAdminReopenModalOpen(false)}
        sessionId={session.id}
        sessionTitle={session.title}
        onReopened={async () => {
          await refreshSession();
          setActiveTab("court");
        }}
      />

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

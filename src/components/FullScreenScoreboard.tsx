"use client";

import { useEffect, useRef, useState } from "react";
import NumberFlow from "@number-flow/react";
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  Lock,
  Maximize2,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { getServeState, type TeamSide } from "@/lib/serve";
import {
  getSoundMuted,
  playScoreSound,
  playServeSwitchSound,
  setSoundMuted,
} from "@/lib/sound";

interface FullScreenScoreboardProps {
  roundNumber: number;
  targetPoints: number;
  teamANames: [string, string];
  teamBNames: [string, string];
  scoreA: number;
  scoreB: number;
  canEdit: boolean;
  firstServer: TeamSide;
  swappedSides: boolean;
  onToggleFirstServer: () => void;
  onToggleSwappedSides: () => void;
  onChangeScore: (nextA: number, nextB: number) => void;
  onFinishMatch: () => void;
  onOpenQuickScore: () => void;
  onRequestUnlock: () => void;
  onClose: () => void;
}

type LayoutMode = "auto" | "vertical" | "horizontal";

export function FullScreenScoreboard({
  roundNumber,
  targetPoints,
  teamANames,
  teamBNames,
  scoreA,
  scoreB,
  canEdit,
  firstServer,
  swappedSides,
  onToggleFirstServer,
  onToggleSwappedSides,
  onChangeScore,
  onFinishMatch,
  onOpenQuickScore,
  onRequestUnlock,
  onClose,
}: FullScreenScoreboardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prevTotalRef = useRef<number>(scoreA + scoreB);
  const feedbackCounterRef = useRef<number>(0);
  const switchBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("auto");
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [soundMuted, setSoundMutedState] = useState<boolean>(() =>
    getSoundMuted()
  );
  const [switchBanner, setSwitchBanner] = useState<{
    team: TeamSide;
    total: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    team: TeamSide;
    delta: 1 | -1;
    key: number;
  } | null>(null);
  const [dragOffset, setDragOffset] = useState<{ A: number; B: number }>({
    A: 0,
    B: 0,
  });

  const pointerStartRef = useRef<{
    team: TeamSide;
    x: number;
    y: number;
    pointerId: number;
  } | null>(null);

  const totalPoints = scoreA + scoreB;
  const isComplete = totalPoints >= targetPoints;
  const serve = getServeState(scoreA, scoreB, targetPoints, firstServer);

  const visibleSwitchBannerTeam =
    !isComplete && serve.isSwitchPoint && switchBanner?.total === totalPoints
      ? switchBanner.team
      : null;

  // Trigger brief "GANTI SERVIS" banner whenever total advances onto a switch boundary
  useEffect(() => {
    const prev = prevTotalRef.current;
    prevTotalRef.current = totalPoints;

    if (isComplete || totalPoints < prev || !serve.isSwitchPoint) {
      if (switchBannerTimerRef.current) {
        clearTimeout(switchBannerTimerRef.current);
        switchBannerTimerRef.current = null;
      }
      return;
    }

    if (totalPoints > prev && serve.isSwitchPoint) {
      if (switchBannerTimerRef.current) {
        clearTimeout(switchBannerTimerRef.current);
      }
      setSwitchBanner({ team: serve.servingTeam, total: totalPoints });
      playServeSwitchSound();
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate([25, 45, 25]);
      }
      switchBannerTimerRef.current = setTimeout(() => {
        setSwitchBanner(null);
        switchBannerTimerRef.current = null;
      }, 2400);
    }
  }, [totalPoints, serve.isSwitchPoint, serve.servingTeam, isComplete]);

  // Ensure switch banner timer and native fullscreen are cleaned up on unmount
  useEffect(() => {
    return () => {
      if (switchBannerTimerRef.current) {
        clearTimeout(switchBannerTimerRef.current);
      }
      if (typeof document !== "undefined" && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  // Screen Wake Lock so the courtside phone never dims/sleeps
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    let requesting = false;
    let cancelled = false;
    const requestWakeLock = async () => {
      if (cancelled || requesting || (wakeLock && !wakeLock.released)) return;
      requesting = true;
      try {
        if ("wakeLock" in navigator) {
          const sentinel = await navigator.wakeLock.request("screen");
          if (cancelled) {
            sentinel.release().catch(() => {});
            return;
          }
          if (wakeLock && wakeLock !== sentinel && !wakeLock.released) {
            wakeLock.release().catch(() => {});
          }
          wakeLock = sentinel;
        }
      } catch {
        // Optional progressive enhancement
      } finally {
        requesting = false;
      }
    };
    requestWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && !cancelled) {
        requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      wakeLock?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleNativeFullscreen = async () => {
    try {
      if (
        !document.fullscreenElement &&
        containerRef.current?.requestFullscreen
      ) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // iOS Safari fallback handled by fixed inset-0
    }
  };

  const triggerFeedback = (team: TeamSide, delta: 1 | -1) => {
    feedbackCounterRef.current += 1;
    setFeedback({ team, delta, key: feedbackCounterRef.current });
    playScoreSound(team, delta);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(delta === 1 ? 15 : [10, 25, 10]);
    }
  };

  const toggleSoundMute = () => {
    setSoundMutedState((prev) => {
      const next = !prev;
      setSoundMuted(next);
      return next;
    });
  };

  const applyDelta = (team: TeamSide, delta: 1 | -1) => {
    if (!canEdit) {
      onRequestUnlock();
      return;
    }

    if (delta === 1) {
      if (totalPoints >= targetPoints) return;
      if (team === "A") {
        onChangeScore(scoreA + 1, scoreB);
      } else {
        onChangeScore(scoreA, scoreB + 1);
      }
      triggerFeedback(team, 1);
    } else {
      if (team === "A") {
        if (scoreA <= 0) return;
        onChangeScore(scoreA - 1, scoreB);
      } else {
        if (scoreB <= 0) return;
        onChangeScore(scoreA, scoreB - 1);
      }
      triggerFeedback(team, -1);
    }
  };

  const exitFullscreenThen = async (callback: () => void) => {
    if (typeof document !== "undefined" && document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
    callback();
  };

  const handlePointerDown = (
    team: TeamSide,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if ((e.target as HTMLElement).closest("button")) return;
    if (pointerStartRef.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerStartRef.current = {
      team,
      x: e.clientX,
      y: e.clientY,
      pointerId: e.pointerId,
    };
  };

  const handlePointerMove = (
    team: TeamSide,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const start = pointerStartRef.current;
    if (!start || start.team !== team || start.pointerId !== e.pointerId) return;
    const dy = e.clientY - start.y;
    if (dy > 8) {
      setDragOffset((prev) => ({ ...prev, [team]: Math.min(dy, 72) }));
    } else {
      setDragOffset((prev) => ({ ...prev, [team]: 0 }));
    }
  };

  const handlePointerUp = (
    team: TeamSide,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const start = pointerStartRef.current;
    if (!start || start.team !== team || start.pointerId !== e.pointerId) return;

    const dx = Math.abs(e.clientX - start.x);
    const dy = e.clientY - start.y;

    pointerStartRef.current = null;
    setDragOffset((prev) => ({ ...prev, [team]: 0 }));

    if (dy >= 42 && dy > dx * 1.2) {
      applyDelta(team, -1);
      return;
    }

    if (dx < 18 && Math.abs(dy) < 18) {
      applyDelta(team, 1);
    }
  };

  const handlePointerCancel = (team: TeamSide) => {
    pointerStartRef.current = null;
    setDragOffset((prev) => ({ ...prev, [team]: 0 }));
  };

  const cycleLayout = () => {
    setLayoutMode((prev) =>
      prev === "auto"
        ? "horizontal"
        : prev === "horizontal"
          ? "vertical"
          : "auto"
    );
  };

  const flexDirectionClass =
    layoutMode === "horizontal"
      ? "flex-row"
      : layoutMode === "vertical"
        ? "flex-col"
        : "flex-col landscape:flex-row";

  const layoutLabel =
    layoutMode === "auto"
      ? "Auto"
      : layoutMode === "horizontal"
        ? "Horizontal"
        : "Vertikal";

  const panelOrder: TeamSide[] = swappedSides ? ["B", "A"] : ["A", "B"];
  const hasFooterBar = totalPoints === 0 || isComplete;

  const scoreFontClass = hasFooterBar
    ? layoutMode === "horizontal"
      ? "text-[clamp(3.6rem,20vw,13rem)] landscape:text-[clamp(4rem,23dvh,12.5rem)]"
      : layoutMode === "vertical"
        ? "text-[clamp(4rem,15.5dvh,11.5rem)] landscape:text-[clamp(2.8rem,14dvh,7.5rem)]"
        : "text-[clamp(4rem,15.5dvh,11.5rem)] landscape:text-[clamp(4rem,23dvh,12.5rem)]"
    : layoutMode === "horizontal"
      ? "text-[clamp(4rem,22vw,14.5rem)] landscape:text-[clamp(5.2rem,30dvh,15rem)]"
      : layoutMode === "vertical"
        ? "text-[clamp(4.8rem,19dvh,13rem)] landscape:text-[clamp(3.2rem,16dvh,8.5rem)]"
        : "text-[clamp(4.8rem,19dvh,13rem)] landscape:text-[clamp(5.2rem,30dvh,15rem)]";

  const renderPanel = (team: TeamSide, isFirstPanel: boolean) => {
    const isA = team === "A";
    const names = isA ? teamANames : teamBNames;
    const score = isA ? scoreA : scoreB;
    const isServing = !serve.isComplete && serve.servingTeam === team;
    const offset = dragOffset[team];

    const panelSafePadClass =
      layoutMode === "horizontal"
        ? isFirstPanel
          ? "pl-safe pr-3"
          : "pl-3 pr-safe"
        : layoutMode === "vertical"
          ? "px-safe"
          : isFirstPanel
            ? "px-safe landscape:pl-safe landscape:pr-4"
            : "px-safe landscape:pl-4 landscape:pr-safe";

    const undoPosClass = isFirstPanel
      ? hasFooterBar
        ? "bottom-3 left-[max(0.75rem,env(safe-area-inset-left))]"
        : layoutMode === "horizontal"
          ? "bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))]"
          : layoutMode === "vertical"
            ? "bottom-3 left-[max(0.75rem,env(safe-area-inset-left))]"
            : "bottom-3 left-[max(0.75rem,env(safe-area-inset-left))] landscape:bottom-[max(0.75rem,env(safe-area-inset-bottom))]"
      : hasFooterBar
        ? "bottom-3 right-[max(0.75rem,env(safe-area-inset-right))]"
        : "bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))]";

    return (
      <div
        key={team}
        onPointerDown={(e) => handlePointerDown(team, e)}
        onPointerMove={(e) => handlePointerMove(team, e)}
        onPointerUp={(e) => handlePointerUp(team, e)}
        onPointerCancel={() => handlePointerCancel(team)}
        className={`relative flex min-h-0 flex-1 cursor-pointer flex-col items-center overflow-hidden pt-4 pb-3 transition-colors active:brightness-110 ${panelSafePadClass} ${
          isA
            ? "bg-gradient-to-br from-[#0C2D48] via-[#0A2239] to-[#071526]"
            : "bg-gradient-to-br from-[#3D1225] via-[#2D0E1D] to-[#1A0913]"
        }`}
      >
        {/* Top team accent bar */}
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-1.5 ${
            isA ? "bg-[#38BDF8]" : "bg-[#FB7185]"
          }`}
        />

        {/* Swipe down visual indicator */}
        {offset > 12 && (
          <div
            className="pointer-events-none absolute top-4 flex items-center gap-1 rounded-full bg-rose-500/90 px-3 py-1 text-xs font-extrabold text-white shadow-lg"
            style={{ transform: `translateY(${offset * 0.35}px)` }}
          >
            <ChevronDown className="h-4 w-4" />
            {offset >= 42 ? "Lepas untuk -1" : "Geser bawah untuk -1"}
          </div>
        )}

        {/* Tap feedback pulse */}
        {feedback?.team === team && (
          <div
            key={feedback.key}
            className={`pointer-events-none absolute right-5 top-5 rounded-full px-3 py-1 font-mono text-sm font-black ${
              feedback.delta === 1
                ? isA
                  ? "bg-[#38BDF8] text-[#071526]"
                  : "bg-[#FB7185] text-[#1A0913]"
                : "bg-amber-400 text-[#070B14]"
            }`}
          >
            {feedback.delta === 1 ? "+1" : "-1"}
          </div>
        )}

        {/* Centered inner stack (my-auto prevents upward top clipping when vertical height is tight) */}
        <div className="my-auto flex w-full max-w-full flex-col items-center">
          {/* Team label + names */}
          <div className="pointer-events-none w-full max-w-full px-2 text-center">
            <p
              className={`text-xs font-extrabold uppercase tracking-[0.2em] ${
                isA ? "text-[#38BDF8]" : "text-[#FB7185]"
              }`}
            >
              TIM {team}
            </p>
            {layoutMode === "horizontal" ? (
              <div className="mt-1 flex max-w-full flex-col items-center justify-center gap-0.5 text-sm font-bold leading-tight text-white/95 sm:flex-row sm:gap-1.5 sm:text-lg landscape-compact:text-sm">
                <span className="max-w-full min-w-0 truncate">{names[0]}</span>
                <span
                  className={`hidden shrink-0 sm:inline ${
                    isA ? "text-[#38BDF8]/70" : "text-[#FB7185]/70"
                  }`}
                >
                  &amp;
                </span>
                <span className="max-w-full min-w-0 truncate text-white/90 sm:text-white/95">
                  <span
                    className={`sm:hidden ${
                      isA ? "text-[#38BDF8]/70" : "text-[#FB7185]/70"
                    }`}
                  >
                    &amp;{" "}
                  </span>
                  {names[1]}
                </span>
              </div>
            ) : (
              <div className="mt-1 flex max-w-full items-center justify-center gap-1.5 text-base font-bold leading-snug text-white/95 landscape-compact:text-sm sm:text-xl">
                <span className="min-w-0 truncate">{names[0]}</span>
                <span
                  className={`shrink-0 ${
                    isA ? "text-[#38BDF8]/70" : "text-[#FB7185]/70"
                  }`}
                >
                  &amp;
                </span>
                <span className="min-w-0 truncate">{names[1]}</span>
              </div>
            )}
          </div>

          {/* Serve Indicator Badge + 5-dot counter (locked once score > 0) */}
          <div className="mt-1.5 flex h-6 items-center justify-center sm:mt-2 sm:h-7 landscape-compact:mt-1 landscape-compact:h-6">
            {isServing ? (
              totalPoints === 0 ? (
                <button
                  type="button"
                  onClick={onToggleFirstServer}
                  title="Tap untuk ganti tim servis pertama (terkunci setelah poin pertama)"
                  className="flex items-center gap-2 rounded-full border border-[#D4FF00]/50 bg-[#D4FF00]/15 px-3 py-0.5 text-[11px] font-black tracking-wider text-[#D4FF00] transition hover:bg-[#D4FF00]/25"
                >
                  <span>SERVIS AWAL</span>
                  <span className="flex items-center gap-1">
                    {Array.from({ length: serve.servesInThisTurn }, (_, idx) => (
                      <span
                        key={idx}
                        className={`h-1.5 w-1.5 rounded-full ${
                          idx < serve.serveNumberInTurn
                            ? "bg-[#D4FF00]"
                            : "bg-[#D4FF00]/30"
                        }`}
                      />
                    ))}
                  </span>
                </button>
              ) : (
                <div className="pointer-events-none flex items-center gap-2 rounded-full border border-[#D4FF00]/45 bg-[#D4FF00]/15 px-3 py-0.5 text-[11px] font-black tracking-wider text-[#D4FF00]">
                  <span>{serve.isFinalPoint ? "FINAL SERVE" : "SERVIS"}</span>
                  <span className="flex items-center gap-1">
                    {Array.from({ length: serve.servesInThisTurn }, (_, idx) => (
                      <span
                        key={idx}
                        className={`h-1.5 w-1.5 rounded-full ${
                          idx < serve.serveNumberInTurn
                            ? "bg-[#D4FF00]"
                            : "bg-[#D4FF00]/30"
                        }`}
                      />
                    ))}
                  </span>
                </div>
              )
            ) : (
              <span className="pointer-events-none text-[10px] font-semibold uppercase tracking-widest text-white/20">
                RECEIVE
              </span>
            )}
          </div>

          {/* Massive Score Number */}
          <div
            className={`pointer-events-none my-0.5 font-mono font-extrabold leading-none tabular-nums text-white transition-transform ${scoreFontClass} ${
              isA
                ? "drop-shadow-[0_6px_24px_rgba(56,189,248,0.35)]"
                : "drop-shadow-[0_6px_24px_rgba(251,113,133,0.35)]"
            }`}
            style={{
              transform: `translateY(${offset * 0.25}px)`,
            }}
          >
            <NumberFlow value={score} willChange />
          </div>

          <div
            className={`pointer-events-none flex items-center gap-2.5 text-[11px] font-medium ${
              isA ? "text-[#7DD3FC]/75" : "text-[#FDA4AF]/75"
            } ${hasFooterBar ? "landscape-compact:hidden" : ""}`}
          >
            <span>Tap +1</span>
            <span>•</span>
            <span>Slide ↓ -1</span>
          </div>
        </div>

        {/* Fallback minus button (44x44 touch target) */}
        <button
          type="button"
          onClick={() => applyDelta(team, -1)}
          disabled={score === 0}
          aria-label={`Kurangi skor Tim ${team}`}
          className={`absolute ${undoPosClass} flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-black/30 text-white/75 transition hover:bg-black/50 hover:text-white active:scale-95 disabled:opacity-25`}
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex h-dvh w-dvw select-none flex-col bg-[#070B14] text-white"
      style={{ touchAction: "none" }}
    >
      {/* Top floating bar */}
      <div className="z-20 flex items-center justify-between gap-2 border-b border-white/10 bg-[#070B14]/92 px-safe py-2 backdrop-blur-md pt-safe landscape-compact:py-1.5">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-[#D4FF00]/15 px-2.5 py-1 font-mono text-xs font-extrabold tracking-wide text-[#D4FF00]">
            R{String(roundNumber).padStart(2, "0")}
          </span>
          <span className="font-mono text-xs font-bold tabular-nums text-[#8B9BB4]">
            {totalPoints}/{targetPoints}
          </span>
          {!canEdit && (
            <button
              type="button"
              onClick={() => void exitFullscreenThen(onRequestUnlock)}
              className="flex items-center gap-1 rounded-lg bg-amber-500/20 px-2 py-1 text-[11px] font-bold text-amber-300"
            >
              <Lock className="h-3 w-3" />
              PIN
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Flip Left/Right Sides button */}
          <button
            type="button"
            onClick={onToggleSwappedSides}
            aria-label="Tukar sisi tampilan Tim A dan Tim B"
            title="Tukar sisi tampilan Tim A & Tim B di layar ini"
            className={`touch-hit flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition ${
              swappedSides
                ? "bg-[#D4FF00]/20 text-[#D4FF00]"
                : "bg-white/10 text-white/90 hover:bg-white/20"
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Tukar Sisi</span>
          </button>

          <button
            type="button"
            onClick={cycleLayout}
            aria-label={`Ganti orientasi papan skor (saat ini ${layoutLabel})`}
            title="Ganti orientasi papan skor"
            className="touch-hit flex h-9 items-center gap-1 rounded-lg bg-white/10 px-2.5 text-xs font-semibold text-white/90 transition hover:bg-white/20"
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span className="hidden min-[380px]:inline">{layoutLabel}</span>
          </button>

          <button
            type="button"
            onClick={toggleSoundMute}
            title={soundMuted ? "Aktifkan suara skor" : "Bisukan suara skor"}
            aria-label={soundMuted ? "Aktifkan suara skor" : "Bisukan suara skor"}
            className={`touch-hit flex h-9 w-9 items-center justify-center rounded-lg transition ${
              soundMuted
                ? "bg-white/5 text-white/40 hover:bg-white/15 hover:text-white/80"
                : "bg-white/10 text-[#D4FF00] hover:bg-white/20"
            }`}
          >
            {soundMuted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void exitFullscreenThen(onOpenQuickScore)}
            aria-label="Buka Quick Score"
            title="Quick Score 21"
            className="touch-hit flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white/90 transition hover:bg-white/20"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggleNativeFullscreen}
            aria-label={
              isNativeFullscreen
                ? "Keluar dari Fullscreen Browser"
                : "Masuk ke Fullscreen Browser"
            }
            title="Fullscreen Browser"
            className="touch-hit hidden h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white/90 transition hover:bg-white/20 sm:flex"
          >
            {isNativeFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Full Screen Scoreboard"
            className="touch-hit flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white/90 transition hover:bg-rose-500/30 hover:text-rose-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Split Score Panels */}
      <div
        className={`relative flex min-h-0 flex-1 overflow-hidden ${flexDirectionClass}`}
      >
        {renderPanel(panelOrder[0], true)}

        {/* Divider */}
        <div
          className={`z-10 shrink-0 bg-white/15 ${
            layoutMode === "horizontal"
              ? "h-full w-1"
              : layoutMode === "vertical"
                ? "h-1 w-full"
                : "h-1 w-full landscape:h-full landscape:w-1"
          }`}
        />

        {renderPanel(panelOrder[1], false)}

        {/* Switch Serve Flash Pill */}
        {visibleSwitchBannerTeam && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-4">
            <div className="flex items-center gap-2 rounded-full border border-[#D4FF00]/60 bg-[#070B14]/95 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#D4FF00] shadow-[0_8px_32px_rgba(0,0,0,0.65)] backdrop-blur-md sm:text-sm">
              <ArrowLeftRight className="h-4 w-4" />
              <span>
                {serve.isFinalPoint
                  ? `FINAL POINT • SERVIS TIM ${visibleSwitchBannerTeam}`
                  : `GANTI SERVIS → TIM ${visibleSwitchBannerTeam}`}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Dedicated Non-Overlapping Footer Bar (0-0 first-server picker OR 21-point finish CTA) */}
      {hasFooterBar && (
        <div className="z-20 shrink-0 border-t border-white/10 bg-[#070B14]/95 px-safe py-2.5 pb-safe backdrop-blur-md landscape-compact:py-1.5">
          {totalPoints === 0 ? (
            <div className="mx-auto flex w-fit items-center gap-2 rounded-full border border-white/15 bg-[#0F1624] px-3 py-1 text-xs">
              <span className="pl-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#8B9BB4]">
                Servis Pertama:
              </span>
              <button
                type="button"
                onClick={() => {
                  if (firstServer !== "A") onToggleFirstServer();
                }}
                className={`rounded-full px-3 py-1 font-mono text-[11px] font-black transition ${
                  firstServer === "A"
                    ? "bg-[#38BDF8] text-[#070B14]"
                    : "text-[#8B9BB4] hover:text-white"
                }`}
              >
                TIM A
              </button>
              <button
                type="button"
                onClick={() => {
                  if (firstServer !== "B") onToggleFirstServer();
                }}
                className={`rounded-full px-3 py-1 font-mono text-[11px] font-black transition ${
                  firstServer === "B"
                    ? "bg-[#FB7185] text-[#070B14]"
                    : "text-[#8B9BB4] hover:text-white"
                }`}
              >
                TIM B
              </button>
            </div>
          ) : (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={
                  canEdit
                    ? onFinishMatch
                    : () => void exitFullscreenThen(onRequestUnlock)
                }
                className="flex w-full max-w-md items-center justify-center gap-2 rounded-2xl bg-[#D4FF00] px-6 py-3.5 text-sm font-black tracking-wide text-[#070B14] shadow-[0_8px_28px_rgba(212,255,0,0.35)] transition hover:brightness-105 active:scale-[0.98] landscape-compact:py-2.5 sm:text-base"
              >
                <CheckCircle2 className="h-5 w-5" />
                SIMPAN SKOR ({scoreA} – {scoreB}) & LANJUT
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

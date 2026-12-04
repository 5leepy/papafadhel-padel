"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Lock,
  Maximize2,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  X,
} from "lucide-react";

interface FullScreenScoreboardProps {
  roundNumber: number;
  targetPoints: number;
  teamANames: [string, string];
  teamBNames: [string, string];
  scoreA: number;
  scoreB: number;
  canEdit: boolean;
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
  onChangeScore,
  onFinishMatch,
  onOpenQuickScore,
  onRequestUnlock,
  onClose,
}: FullScreenScoreboardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("auto");
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [feedback, setFeedback] = useState<{
    team: "A" | "B";
    delta: 1 | -1;
    key: number;
  } | null>(null);
  const [dragOffset, setDragOffset] = useState<{ A: number; B: number }>({
    A: 0,
    B: 0,
  });

  const pointerStartRef = useRef<{
    team: "A" | "B";
    x: number;
    y: number;
    pointerId: number;
  } | null>(null);

  const totalPoints = scoreA + scoreB;
  const isComplete = totalPoints >= targetPoints;

  // Screen Wake Lock so the courtside phone never dims/sleeps
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    const requestWakeLock = async () => {
      try {
        if ("wakeLock" in navigator) {
          wakeLock = await navigator.wakeLock.request("screen");
        }
      } catch {
        // Wake Lock is optional progressive enhancement
      }
    };
    requestWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      wakeLock?.release().catch(() => {});
    };
  }, []);

  // Track native fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleNativeFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // iOS Safari doesn't support requestFullscreen on div; CSS fixed inset-0 handles it
    }
  };

  const triggerFeedback = (team: "A" | "B", delta: 1 | -1) => {
    setFeedback({ team, delta, key: Date.now() });
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(delta === 1 ? 15 : [10, 25, 10]);
    }
  };

  const applyDelta = (team: "A" | "B", delta: 1 | -1) => {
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

  const handlePointerDown = (
    team: "A" | "B",
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    // Ignore clicks on inner buttons
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerStartRef.current = {
      team,
      x: e.clientX,
      y: e.clientY,
      pointerId: e.pointerId,
    };
  };

  const handlePointerMove = (
    team: "A" | "B",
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
    team: "A" | "B",
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const start = pointerStartRef.current;
    if (!start || start.team !== team || start.pointerId !== e.pointerId) return;

    const dx = Math.abs(e.clientX - start.x);
    const dy = e.clientY - start.y;

    pointerStartRef.current = null;
    setDragOffset((prev) => ({ ...prev, [team]: 0 }));

    // Slide down >= 42px => -1 point
    if (dy >= 42 && dy > dx * 1.2) {
      applyDelta(team, -1);
      return;
    }

    // Crisp tap (small movement) => +1 point
    if (dx < 18 && Math.abs(dy) < 18) {
      applyDelta(team, 1);
    }
  };

  const handlePointerCancel = (team: "A" | "B") => {
    pointerStartRef.current = null;
    setDragOffset((prev) => ({ ...prev, [team]: 0 }));
  };

  const cycleLayout = () => {
    setLayoutMode((prev) =>
      prev === "auto" ? "horizontal" : prev === "horizontal" ? "vertical" : "auto"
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

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex h-dvh w-dvw select-none flex-col bg-[#070C16] text-white"
      style={{ touchAction: "none" }}
    >
      {/* Top floating bar */}
      <div className="z-20 flex items-center justify-between gap-2 border-b border-white/10 bg-[#0B1220]/90 px-3 py-2 backdrop-blur-md pt-safe">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-[#D4FF00]/15 px-2.5 py-1 text-xs font-extrabold tracking-wide text-[#D4FF00]">
            RONDE {roundNumber}
          </span>
          <span className="font-mono text-xs font-bold tabular-nums text-[#94A3B8]">
            {totalPoints} / {targetPoints}
          </span>
          {!canEdit && (
            <button
              type="button"
              onClick={onRequestUnlock}
              className="flex items-center gap-1 rounded-lg bg-amber-500/20 px-2 py-1 text-[11px] font-bold text-amber-300"
            >
              <Lock className="h-3 w-3" />
              Buka PIN
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleLayout}
            title="Ganti orientasi papan skor"
            className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white/90 transition hover:bg-white/20"
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>{layoutLabel}</span>
          </button>

          <button
            type="button"
            onClick={onOpenQuickScore}
            title="Quick Score 21"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white/90 transition hover:bg-white/20"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggleNativeFullscreen}
            title="Fullscreen Browser"
            className="hidden h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white/90 transition hover:bg-white/20 sm:flex"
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
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white/90 transition hover:bg-rose-500/30 hover:text-rose-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Split Score Panels */}
      <div className={`relative flex flex-1 overflow-hidden ${flexDirectionClass}`}>
        {/* TEAM A PANEL */}
        <div
          onPointerDown={(e) => handlePointerDown("A", e)}
          onPointerMove={(e) => handlePointerMove("A", e)}
          onPointerUp={(e) => handlePointerUp("A", e)}
          onPointerCancel={() => handlePointerCancel("A")}
          className="relative flex flex-1 cursor-pointer flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#0C2D48] via-[#0A2239] to-[#071526] p-4 transition-colors active:brightness-110"
        >
          {/* Subtle top accent bar */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-[#38BDF8]" />

          {/* Swipe down visual indicator */}
          {dragOffset.A > 12 && (
            <div
              className="pointer-events-none absolute top-4 flex items-center gap-1 rounded-full bg-rose-500/90 px-3 py-1 text-xs font-extrabold text-white shadow-lg"
              style={{ transform: `translateY(${dragOffset.A * 0.35}px)` }}
            >
              <ChevronDown className="h-4 w-4" />
              {dragOffset.A >= 42 ? "Lepas untuk -1" : "Geser bawah untuk -1"}
            </div>
          )}

          {/* Feedback pulse */}
          {feedback?.team === "A" && (
            <div
              key={feedback.key}
              className={`pointer-events-none absolute right-5 top-5 rounded-full px-3 py-1 font-mono text-sm font-black ${
                feedback.delta === 1
                  ? "bg-[#38BDF8] text-[#071526]"
                  : "bg-rose-500 text-white"
              }`}
            >
              {feedback.delta === 1 ? "+1" : "-1"}
            </div>
          )}

          <div className="pointer-events-none text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#38BDF8]">
              TIM A
            </p>
            <p className="mt-1 text-base font-bold text-white/95 sm:text-xl">
              {teamANames[0]} <span className="text-[#38BDF8]/70">&</span>{" "}
              {teamANames[1]}
            </p>
          </div>

          <div
            className="pointer-events-none my-2 font-mono font-extrabold leading-none tabular-nums text-white drop-shadow-[0_6px_24px_rgba(56,189,248,0.35)] transition-transform"
            style={{
              fontSize: "clamp(5.5rem, 24vmin, 15rem)",
              transform: `translateY(${dragOffset.A * 0.25}px)`,
            }}
          >
            {scoreA}
          </div>

          <div className="pointer-events-none flex items-center gap-3 text-[11px] font-medium text-[#7DD3FC]/75">
            <span>Tap layar +1</span>
            <span>•</span>
            <span>Slide ↓ -1</span>
          </div>

          {/* Small fallback minus button for accessibility / mouse users */}
          <button
            type="button"
            onClick={() => applyDelta("A", -1)}
            disabled={scoreA === 0}
            aria-label="Kurangi skor Tim A"
            className="absolute bottom-3 left-3 flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-black/25 text-white/70 transition hover:bg-black/45 hover:text-white disabled:opacity-25"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {/* Divider */}
        <div className="z-10 h-1 w-full bg-white/15 landscape:h-full landscape:w-1" />

        {/* TEAM B PANEL */}
        <div
          onPointerDown={(e) => handlePointerDown("B", e)}
          onPointerMove={(e) => handlePointerMove("B", e)}
          onPointerUp={(e) => handlePointerUp("B", e)}
          onPointerCancel={() => handlePointerCancel("B")}
          className="relative flex flex-1 cursor-pointer flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#3D1225] via-[#2D0E1D] to-[#1A0913] p-4 transition-colors active:brightness-110"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-[#FB7185]" />

          {dragOffset.B > 12 && (
            <div
              className="pointer-events-none absolute top-4 flex items-center gap-1 rounded-full bg-rose-500/90 px-3 py-1 text-xs font-extrabold text-white shadow-lg"
              style={{ transform: `translateY(${dragOffset.B * 0.35}px)` }}
            >
              <ChevronDown className="h-4 w-4" />
              {dragOffset.B >= 42 ? "Lepas untuk -1" : "Geser bawah untuk -1"}
            </div>
          )}

          {feedback?.team === "B" && (
            <div
              key={feedback.key}
              className={`pointer-events-none absolute right-5 top-5 rounded-full px-3 py-1 font-mono text-sm font-black ${
                feedback.delta === 1
                  ? "bg-[#FB7185] text-[#1A0913]"
                  : "bg-amber-400 text-[#0B1220]"
              }`}
            >
              {feedback.delta === 1 ? "+1" : "-1"}
            </div>
          )}

          <div className="pointer-events-none text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#FB7185]">
              TIM B
            </p>
            <p className="mt-1 text-base font-bold text-white/95 sm:text-xl">
              {teamBNames[0]} <span className="text-[#FB7185]/70">&</span>{" "}
              {teamBNames[1]}
            </p>
          </div>

          <div
            className="pointer-events-none my-2 font-mono font-extrabold leading-none tabular-nums text-white drop-shadow-[0_6px_24px_rgba(251,113,133,0.35)] transition-transform"
            style={{
              fontSize: "clamp(5.5rem, 24vmin, 15rem)",
              transform: `translateY(${dragOffset.B * 0.25}px)`,
            }}
          >
            {scoreB}
          </div>

          <div className="pointer-events-none flex items-center gap-3 text-[11px] font-medium text-[#FDA4AF]/75">
            <span>Tap layar +1</span>
            <span>•</span>
            <span>Slide ↓ -1</span>
          </div>

          <button
            type="button"
            onClick={() => applyDelta("B", -1)}
            disabled={scoreB === 0}
            aria-label="Kurangi skor Tim B"
            className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-black/25 text-white/70 transition hover:bg-black/45 hover:text-white disabled:opacity-25"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {/* Complete 21-point CTA floating banner */}
        {isComplete && (
          <div className="pointer-events-none absolute inset-x-0 bottom-5 z-30 flex justify-center px-4 pb-safe">
            <button
              type="button"
              onClick={canEdit ? onFinishMatch : onRequestUnlock}
              className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-[#D4FF00] px-6 py-4 text-sm font-black tracking-wide text-[#0B1220] shadow-[0_12px_36px_rgba(212,255,0,0.45)] transition hover:brightness-105 active:scale-95 sm:text-base"
            >
              <CheckCircle2 className="h-5 w-5" />
              SIMPAN SKOR ({scoreA} - {scoreB}) & LANJUT RONDE
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

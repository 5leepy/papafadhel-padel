import type { Match, Session } from "./types";

export const SESSION_LOCK_HOURS = 24;
const SESSION_LOCK_MS = SESSION_LOCK_HOURS * 60 * 60 * 1000;

export interface SessionLockState {
  isCompleted: boolean;
  isLocked: boolean;
  inGracePeriod: boolean;
  lockDeadline: Date | null;
}

export function getSessionLockState(
  session: Pick<Session, "status" | "completed_at" | "played_at">,
  nowMs: number = Date.now()
): SessionLockState {
  if (session.status !== "completed") {
    return {
      isCompleted: false,
      isLocked: false,
      inGracePeriod: false,
      lockDeadline: null,
    };
  }

  const anchorIso = session.completed_at ?? session.played_at;
  const anchorMs = anchorIso ? new Date(anchorIso).getTime() : NaN;
  if (Number.isNaN(anchorMs)) {
    return {
      isCompleted: true,
      isLocked: true,
      inGracePeriod: false,
      lockDeadline: null,
    };
  }

  const lockDeadlineMs = anchorMs + SESSION_LOCK_MS;
  const isLocked = nowMs > lockDeadlineMs;

  return {
    isCompleted: true,
    isLocked,
    inGracePeriod: !isLocked,
    lockDeadline: new Date(lockDeadlineMs),
  };
}

export function formatLockDeadline(deadline: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(deadline);
}

export interface SessionMatchHighlights {
  biggestWin: {
    match: Match;
    margin: number;
    winnerSide: "A" | "B";
  } | null;
  closestMatch: {
    match: Match;
    margin: number;
  } | null;
}

export function computeMatchHighlights(
  matches: Match[]
): SessionMatchHighlights {
  const completed = matches.filter((m) => m.status === "completed");
  if (completed.length === 0) {
    return { biggestWin: null, closestMatch: null };
  }

  let biggest: { match: Match; margin: number; winnerSide: "A" | "B" } | null =
    null;
  for (const m of completed) {
    const margin = Math.abs(m.score_a - m.score_b);
    if (margin === 0) continue;
    if (!biggest || margin > biggest.margin) {
      biggest = {
        match: m,
        margin,
        winnerSide: m.score_a > m.score_b ? "A" : "B",
      };
    }
  }

  let closest: { match: Match; margin: number } | null = null;
  if (completed.length >= 2) {
    for (const m of completed) {
      if (biggest && m.id === biggest.match.id) continue;
      const margin = Math.abs(m.score_a - m.score_b);
      if (!closest || margin < closest.margin) {
        closest = { match: m, margin };
      }
    }
  }

  return { biggestWin: biggest, closestMatch: closest };
}

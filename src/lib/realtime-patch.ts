import type { Match } from "./types";

export interface MatchRealtimePayload {
  eventType: "INSERT" | "UPDATE" | "DELETE" | string;
  new?: Partial<Match> | null;
  old?: Partial<Match> | null;
}

export interface ApplyMatchRealtimeOptions {
  isScorePending?: (matchId: string) => boolean;
}

function compareMatches(a: Match, b: Match): number {
  if (a.round_number !== b.round_number) return a.round_number - b.round_number;
  if (a.court_number !== b.court_number) return a.court_number - b.court_number;
  return (a.created_at ?? "").localeCompare(b.created_at ?? "");
}

function isCompleteMatchRecord(m: Partial<Match>): m is Match {
  return (
    typeof m.id === "string" &&
    typeof m.round_number === "number" &&
    typeof m.team_a_p1 === "string" &&
    typeof m.team_a_p2 === "string" &&
    typeof m.team_b_p1 === "string" &&
    typeof m.team_b_p2 === "string"
  );
}

/**
 * Applies a Supabase Realtime postgres_changes event for `matches` directly
 * to local state without triggering a full session bundle re-fetch.
 */
export function applyMatchRealtimeEvent(
  current: Match[],
  payload: MatchRealtimePayload,
  options?: ApplyMatchRealtimeOptions
): Match[] {
  if (payload.eventType === "DELETE") {
    const deletedId = payload.old?.id;
    if (!deletedId) return current;
    return current.filter((m) => m.id !== deletedId);
  }

  const incoming = payload.new;
  if (!incoming || !incoming.id) return current;

  if (payload.eventType === "INSERT") {
    if (!isCompleteMatchRecord(incoming)) return current;
    const exists = current.some((m) => m.id === incoming.id);
    const next = exists
      ? current.map((m) => (m.id === incoming.id ? incoming : m))
      : [...current, incoming];
    return next.sort(compareMatches);
  }

  if (payload.eventType === "UPDATE") {
    const exists = current.some((m) => m.id === incoming.id);
    if (!exists) {
      if (!isCompleteMatchRecord(incoming)) return current;
      return [...current, incoming].sort(compareMatches);
    }
    const preserveLocalScore = options?.isScorePending?.(incoming.id) ?? false;
    return current
      .map((m) => {
        if (m.id !== incoming.id) return m;
        if (preserveLocalScore) {
          return {
            ...m,
            ...incoming,
            score_a: m.score_a,
            score_b: m.score_b,
          };
        }
        return { ...m, ...incoming };
      })
      .sort(compareMatches);
  }

  return current;
}

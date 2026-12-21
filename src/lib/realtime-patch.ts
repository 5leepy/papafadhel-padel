import type { Match } from "./types";

export interface MatchRealtimePayload {
  eventType: "INSERT" | "UPDATE" | "DELETE" | string;
  new?: Partial<Match> | null;
  old?: Partial<Match> | null;
}

/**
 * Applies a Supabase Realtime postgres_changes event for `matches` directly
 * to local state without triggering a full session bundle re-fetch.
 */
export function applyMatchRealtimeEvent(
  current: Match[],
  payload: MatchRealtimePayload
): Match[] {
  if (payload.eventType === "DELETE") {
    const deletedId = payload.old?.id;
    if (!deletedId) return current;
    return current.filter((m) => m.id !== deletedId);
  }

  const incoming = payload.new as Match | undefined | null;
  if (!incoming || !incoming.id) return current;

  if (payload.eventType === "INSERT") {
    const exists = current.some((m) => m.id === incoming.id);
    const next = exists
      ? current.map((m) => (m.id === incoming.id ? incoming : m))
      : [...current, incoming];
    return next.sort((a, b) => a.round_number - b.round_number);
  }

  if (payload.eventType === "UPDATE") {
    const exists = current.some((m) => m.id === incoming.id);
    if (!exists) {
      return [...current, incoming].sort(
        (a, b) => a.round_number - b.round_number
      );
    }
    return current
      .map((m) => (m.id === incoming.id ? { ...m, ...incoming } : m))
      .sort((a, b) => a.round_number - b.round_number);
  }

  return current;
}

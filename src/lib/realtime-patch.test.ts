import { describe, expect, it } from "vitest";
import { applyMatchRealtimeEvent } from "./realtime-patch";
import type { Match } from "./types";

function makeMatch(id: string, round: number, scoreA = 0, scoreB = 0): Match {
  return {
    id,
    session_id: "s1",
    round_number: round,
    court_number: 1,
    team_a_p1: "p1",
    team_a_p2: "p2",
    team_b_p1: "p3",
    team_b_p2: "p4",
    score_a: scoreA,
    score_b: scoreB,
    status: "playing",
    created_at: "2026-12-21T10:00:00Z",
    completed_at: null,
  };
}

describe("applyMatchRealtimeEvent", () => {
  it("inserts a new match and keeps matches sorted by round_number ascending", () => {
    const existing = [makeMatch("m1", 1, 12, 9)];
    const inserted = makeMatch("m2", 2, 0, 0);
    const next = applyMatchRealtimeEvent(existing, {
      eventType: "INSERT",
      new: inserted,
    });
    expect(next.map((m) => m.id)).toEqual(["m1", "m2"]);
  });

  it("updates an existing match in place without duplicating it", () => {
    const existing = [makeMatch("m1", 1, 5, 4)];
    const updated = makeMatch("m1", 1, 11, 10);
    const next = applyMatchRealtimeEvent(existing, {
      eventType: "UPDATE",
      new: updated,
    });
    expect(next).toHaveLength(1);
    expect(next[0].score_a).toBe(11);
    expect(next[0].score_b).toBe(10);
  });

  it("removes a match on DELETE", () => {
    const existing = [makeMatch("m1", 1), makeMatch("m2", 2)];
    const next = applyMatchRealtimeEvent(existing, {
      eventType: "DELETE",
      old: { id: "m1" },
    });
    expect(next.map((m) => m.id)).toEqual(["m2"]);
  });
});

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

  it("preserves optimistic local scores on UPDATE when match has pending score while merging lineup/status", () => {
    const existing = [makeMatch("m1", 1, 15, 6)];
    const serverEcho: Match = {
      ...makeMatch("m1", 1, 13, 6),
      team_a_p2: "p9", // lineup swapped from another device
    };
    const next = applyMatchRealtimeEvent(
      existing,
      { eventType: "UPDATE", new: serverEcho },
      { isScorePending: (id) => id === "m1" }
    );
    expect(next).toHaveLength(1);
    expect(next[0].score_a).toBe(15);
    expect(next[0].score_b).toBe(6);
    expect(next[0].team_a_p2).toBe("p9");
  });

  it("sorts deterministically by round_number then court_number then created_at", () => {
    const c2: Match = {
      ...makeMatch("m-c2", 1, 0, 0),
      court_number: 2,
      created_at: "2026-12-21T10:00:00Z",
    };
    const c1: Match = {
      ...makeMatch("m-c1", 1, 0, 0),
      court_number: 1,
      created_at: "2026-12-21T10:01:00Z",
    };
    const next = applyMatchRealtimeEvent([c2], {
      eventType: "INSERT",
      new: c1,
    });
    expect(next.map((m) => m.id)).toEqual(["m-c1", "m-c2"]);
  });

  it("ignores malformed UPDATE for unknown match missing required fields", () => {
    const existing = [makeMatch("m1", 1, 5, 4)];
    const next = applyMatchRealtimeEvent(existing, {
      eventType: "UPDATE",
      new: { id: "m-partial", score_a: 3 },
    });
    expect(next).toEqual(existing);
  });
});

import { describe, expect, it } from "vitest";
import {
  computeMatchHighlights,
  getSessionLockState,
} from "./session-lock";
import type { Match } from "./types";

function makeMatch(
  id: string,
  round: number,
  scoreA: number,
  scoreB: number,
  status: "playing" | "completed" = "completed"
): Match {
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
    status,
    created_at: "2026-12-04T14:00:00Z",
    completed_at: status === "completed" ? "2026-12-04T14:15:00Z" : null,
  };
}

describe("getSessionLockState", () => {
  const baseTime = new Date("2026-12-04T16:00:00Z").getTime();

  it("returns unlocked for active sessions", () => {
    const state = getSessionLockState(
      { status: "active", completed_at: null, played_at: "2026-12-04T14:00:00Z" },
      baseTime + 48 * 3600 * 1000
    );
    expect(state.isCompleted).toBe(false);
    expect(state.isLocked).toBe(false);
    expect(state.inGracePeriod).toBe(false);
    expect(state.lockDeadline).toBeNull();
  });

  it("returns inGracePeriod within 24h of completed_at", () => {
    const state = getSessionLockState(
      {
        status: "completed",
        completed_at: "2026-12-04T16:00:00Z",
        played_at: "2026-12-04T14:00:00Z",
      },
      baseTime + 12 * 3600 * 1000
    );
    expect(state.isCompleted).toBe(true);
    expect(state.isLocked).toBe(false);
    expect(state.inGracePeriod).toBe(true);
    expect(state.lockDeadline?.toISOString()).toBe("2026-12-05T16:00:00.000Z");
  });

  it("returns isLocked after 24h of completed_at", () => {
    const state = getSessionLockState(
      {
        status: "completed",
        completed_at: "2026-12-04T16:00:00Z",
        played_at: "2026-12-04T14:00:00Z",
      },
      baseTime + 24 * 3600 * 1000 + 1000
    );
    expect(state.isCompleted).toBe(true);
    expect(state.isLocked).toBe(true);
    expect(state.inGracePeriod).toBe(false);
  });

  it("fails closed (locked) when a completed session has invalid/missing timestamps", () => {
    const state = getSessionLockState(
      {
        status: "completed",
        completed_at: null,
        played_at: "invalid-date",
      },
      baseTime
    );
    expect(state.isCompleted).toBe(true);
    expect(state.isLocked).toBe(true);
    expect(state.inGracePeriod).toBe(false);
    expect(state.lockDeadline).toBeNull();
  });
});

describe("computeMatchHighlights", () => {
  it("identifies biggest win and closest match distinctly", () => {
    const matches = [
      makeMatch("m1", 1, 12, 9),
      makeMatch("m2", 2, 17, 4),
      makeMatch("m3", 3, 10, 11),
      makeMatch("m4", 4, 5, 2, "playing"),
    ];
    const h = computeMatchHighlights(matches);
    expect(h.biggestWin?.match.id).toBe("m2");
    expect(h.biggestWin?.margin).toBe(13);
    expect(h.biggestWin?.winnerSide).toBe("A");
    expect(h.closestMatch?.match.id).toBe("m3");
    expect(h.closestMatch?.margin).toBe(1);
  });

  it("returns null closestMatch when only 1 completed match exists", () => {
    const h = computeMatchHighlights([makeMatch("m1", 1, 14, 7)]);
    expect(h.biggestWin?.match.id).toBe("m1");
    expect(h.closestMatch).toBeNull();
  });
});

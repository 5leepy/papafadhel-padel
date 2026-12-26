import { describe, expect, it } from "vitest";
import { computePlayerProfileStats } from "./player-stats";
import type { Match, Player, Session } from "./types";

function makePlayer(id: string, name: string, color = "#38BDF8"): Player {
  return {
    id,
    name,
    avatar_color: color,
    created_at: "2026-12-01T00:00:00Z",
  };
}

function makeSession(id: string, playedAt: string, title = "Mabar"): Session {
  return {
    id,
    code: `pf-${id}`,
    title,
    played_at: playedAt,
    mode: "americano",
    target_points: 21,
    courts_count: 1,
    status: "completed",
    completed_at: playedAt,
    created_at: playedAt,
  };
}

function makeMatch(
  id: string,
  sessionId: string,
  round: number,
  teamA: [string, string],
  teamB: [string, string],
  scoreA: number,
  scoreB: number,
  status: "completed" | "playing" = "completed"
): Match {
  return {
    id,
    session_id: sessionId,
    round_number: round,
    court_number: 1,
    team_a_p1: teamA[0],
    team_a_p2: teamA[1],
    team_b_p1: teamB[0],
    team_b_p2: teamB[1],
    score_a: scoreA,
    score_b: scoreB,
    status,
    created_at: `2026-12-10T10:0${round}:00Z`,
    completed_at: status === "completed" ? `2026-12-10T10:0${round}:30Z` : null,
  };
}

describe("computePlayerProfileStats", () => {
  const players = [
    makePlayer("p1", "Fadhel", "#D4FF00"),
    makePlayer("p2", "Budi", "#38BDF8"),
    makePlayer("p3", "Caca", "#FB7185"),
    makePlayer("p4", "Deni", "#A78BFA"),
    makePlayer("p5", "Eko", "#34D399"),
  ];

  it("returns null for unknown player", () => {
    const res = computePlayerProfileStats({
      playerId: "missing",
      players,
      matches: [],
      sessions: [],
    });
    expect(res).toBeNull();
  });

  it("computes overall stats, bestScore, pointDiff, avgPoints, winRate ignoring playing matches", () => {
    const sessions = [makeSession("s1", "2026-12-10T12:00:00Z")];
    const matches = [
      makeMatch("m1", "s1", 1, ["p1", "p2"], ["p3", "p4"], 14, 7),
      makeMatch("m2", "s1", 2, ["p3", "p4"], ["p1", "p2"], 12, 9),
      makeMatch("m3", "s1", 3, ["p1", "p5"], ["p2", "p3"], 20, 1, "playing"),
    ];

    const stats = computePlayerProfileStats({
      playerId: "p1",
      players,
      matches,
      sessions,
    })!;

    expect(stats.matchesPlayed).toBe(2);
    expect(stats.wins).toBe(1);
    expect(stats.losses).toBe(1);
    expect(stats.draws).toBe(0);
    expect(stats.totalPoints).toBe(23);
    expect(stats.pointsAgainst).toBe(19);
    expect(stats.pointDiff).toBe(4);
    expect(stats.avgPoints).toBe(11.5);
    expect(stats.winRate).toBe(50);
    expect(stats.bestScore).toBe(14);
    expect(stats.sessionsPlayed).toBe(1);
  });

  it("prefers best partner with >= 2 matches over 1-match fluke", () => {
    const sessions = [makeSession("s1", "2026-12-10T12:00:00Z")];
    const matches = [
      // p2 partner: 2 matches, avg 14.0
      makeMatch("m1", "s1", 1, ["p1", "p2"], ["p3", "p4"], 15, 6),
      makeMatch("m2", "s1", 2, ["p1", "p2"], ["p3", "p5"], 13, 8),
      // p5 partner: 1 match fluke, avg 18.0
      makeMatch("m3", "s1", 3, ["p1", "p5"], ["p2", "p4"], 18, 3),
    ];

    const stats = computePlayerProfileStats({
      playerId: "p1",
      players,
      matches,
      sessions,
    })!;

    expect(stats.bestPartner?.partnerId).toBe("p2");
    expect(stats.bestPartner?.matches).toBe(2);
    expect(stats.bestPartner?.avgPoints).toBe(14);
    // List still sorts by avgPoints DESC overall
    expect(stats.partners[0].partnerId).toBe("p5");
  });

  it("falls back to 1-match partner when none have >= 2 matches", () => {
    const sessions = [makeSession("s1", "2026-12-10T12:00:00Z")];
    const matches = [
      makeMatch("m1", "s1", 1, ["p1", "p2"], ["p3", "p4"], 11, 10),
      makeMatch("m2", "s1", 2, ["p1", "p5"], ["p2", "p3"], 15, 6),
    ];

    const stats = computePlayerProfileStats({
      playerId: "p1",
      players,
      matches,
      sessions,
    })!;

    expect(stats.bestPartner?.partnerId).toBe("p5");
    expect(stats.bestPartner?.matches).toBe(1);
  });

  it("returns null toughestRival when undefeated, else picks lowest winRate/avgPoints preferring >= 2 matches", () => {
    const sessions = [makeSession("s1", "2026-12-10T12:00:00Z")];
    const undefeated = computePlayerProfileStats({
      playerId: "p1",
      players,
      matches: [makeMatch("m1", "s1", 1, ["p1", "p2"], ["p3", "p4"], 14, 7)],
      sessions,
    })!;
    expect(undefeated.toughestRival).toBeNull();

    const mixedMatches = [
      // Lost to p3 twice (0% win, avg 7.5)
      makeMatch("m1", "s1", 1, ["p1", "p2"], ["p3", "p4"], 8, 13),
      makeMatch("m2", "s1", 2, ["p1", "p2"], ["p3", "p5"], 7, 14),
      // Lost to p4 once (0% win, avg 8.0), won once against p4? No, keep p5 1 match loss with lower avg 5
      makeMatch("m3", "s1", 3, ["p1", "p3"], ["p2", "p4"], 16, 5),
    ];
    const stats = computePlayerProfileStats({
      playerId: "p1",
      players,
      matches: mixedMatches,
      sessions,
    })!;

    // p3 has 2 matches (both lost), p4 has 2 matches (1L 1W = 50% win)
    expect(stats.toughestRival?.opponentId).toBe("p3");
    expect(stats.toughestRival?.winRate).toBe(0);
    expect(stats.toughestRival?.avgPoints).toBe(7.5);
  });

  it("computes chronological currentStreak (>= 2) and resets on draw", () => {
    const s1 = makeSession("s1", "2026-12-01T12:00:00Z");
    const s2 = makeSession("s2", "2026-12-05T12:00:00Z");

    const winStreak = computePlayerProfileStats({
      playerId: "p1",
      players,
      sessions: [s2, s1], // unsorted input
      matches: [
        makeMatch("m3", "s2", 1, ["p1", "p2"], ["p3", "p4"], 14, 7),
        makeMatch("m1", "s1", 1, ["p1", "p2"], ["p3", "p4"], 8, 13),
        makeMatch("m2", "s1", 2, ["p1", "p2"], ["p3", "p4"], 15, 6),
        makeMatch("m4", "s2", 2, ["p1", "p2"], ["p3", "p4"], 13, 8),
      ],
    })!;
    expect(winStreak.currentStreak).toEqual({ type: "W", count: 3 });

    const drawReset = computePlayerProfileStats({
      playerId: "p1",
      players,
      sessions: [s1],
      matches: [
        makeMatch("m1", "s1", 1, ["p1", "p2"], ["p3", "p4"], 14, 7),
        makeMatch("m2", "s1", 2, ["p1", "p2"], ["p3", "p4"], 14, 7),
        makeMatch("m3", "s1", 3, ["p1", "p2"], ["p3", "p4"], 10, 10),
      ],
    })!;
    expect(drawReset.currentStreak).toBeNull();
  });

  it("orders sessionTrend chronologically across sessions", () => {
    const s1 = makeSession("s1", "2026-12-01T12:00:00Z", "Sesi 1");
    const s2 = makeSession("s2", "2026-12-08T12:00:00Z", "Sesi 2");
    const s3 = makeSession("s3", "2026-12-15T12:00:00Z", "Sesi 3");

    const stats = computePlayerProfileStats({
      playerId: "p1",
      players,
      sessions: [s3, s1, s2],
      matches: [
        makeMatch("m1", "s3", 1, ["p1", "p2"], ["p3", "p4"], 15, 6),
        makeMatch("m2", "s1", 1, ["p1", "p2"], ["p3", "p4"], 9, 12),
        makeMatch("m3", "s2", 1, ["p1", "p2"], ["p3", "p4"], 12, 9),
      ],
    })!;

    expect(stats.sessionTrend.map((t) => t.sessionId)).toEqual(["s1", "s2", "s3"]);
    expect(stats.sessionTrend.map((t) => t.avgPoints)).toEqual([9, 12, 15]);
  });

  it("does not interleave rounds across two sessions on the same played_at date", () => {
    const morning: Session = {
      ...makeSession("s-morning", "2026-12-20", "Sesi Pagi"),
      created_at: "2026-12-20T07:00:00Z",
    };
    const night: Session = {
      ...makeSession("s-night", "2026-12-20", "Sesi Malam"),
      created_at: "2026-12-20T19:00:00Z",
    };

    // Morning: R1 Win, R2 Loss
    // Night:   R1 Win, R2 Win
    // True chronological order: Morning R1 (W), Morning R2 (L), Night R1 (W), Night R2 (W) -> W2 streak!
    // Buggy interleaved order:  Morning R1 (W), Night R1 (W), Morning R2 (L), Night R2 (W) -> no streak!
    const stats = computePlayerProfileStats({
      playerId: "p1",
      players,
      sessions: [night, morning],
      matches: [
        makeMatch("m1", "s-morning", 1, ["p1", "p2"], ["p3", "p4"], 14, 7),
        makeMatch("m2", "s-morning", 2, ["p1", "p2"], ["p3", "p4"], 7, 14),
        makeMatch("m3", "s-night", 1, ["p1", "p2"], ["p3", "p4"], 15, 6),
        makeMatch("m4", "s-night", 2, ["p1", "p2"], ["p3", "p4"], 13, 8),
      ],
    })!;

    expect(stats.currentStreak).toEqual({ type: "W", count: 2 });
    expect(stats.sessionTrend.map((t) => t.sessionId)).toEqual([
      "s-morning",
      "s-night",
    ]);
  });
});

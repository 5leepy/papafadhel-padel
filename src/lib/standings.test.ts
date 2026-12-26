import { describe, expect, it } from "vitest";
import { computeAllTimeStandings, computeSessionStandings } from "./standings";
import type { Match, Player, Session, SessionPlayer } from "./types";

function makePlayer(id: string, name: string): Player {
  return {
    id,
    name,
    avatar_color: "#38BDF8",
    created_at: "2026-12-01T00:00:00Z",
  };
}

function makeSessionPlayers(players: Player[]): SessionPlayer[] {
  return players.map((p, i) => ({
    id: `sp-${i}`,
    session_id: "s1",
    player_id: p.id,
    status: "active",
    joined_at_round: 1,
    created_at: "2026-12-01T00:00:00Z",
    player: p,
  }));
}

function makeMatch(
  id: string,
  round: number,
  teamA: [string, string],
  teamB: [string, string],
  scoreA: number,
  scoreB: number
): Match {
  return {
    id,
    session_id: "s1",
    round_number: round,
    court_number: 1,
    team_a_p1: teamA[0],
    team_a_p2: teamA[1],
    team_b_p1: teamB[0],
    team_b_p2: teamB[1],
    score_a: scoreA,
    score_b: scoreB,
    status: "completed",
    created_at: "2026-12-01T10:00:00Z",
    completed_at: "2026-12-01T10:15:00Z",
  };
}

describe("standings sorting precision & tie-breakers", () => {
  it("ranks higher unrounded avgPoints first even when both display as 9.92", () => {
    // p1 ("Andi"): 119 pts in 12 matches -> 9.9167 (displays 9.92), higher totalPoints if not careful
    // p2 ("Zaki"): 129 pts in 13 matches -> 9.9231 (displays 9.92) -> strictly higher avg!
    // Give both 0% winRate by making every match 9-12 / 10-11 so avgPoints is the sole differentiator,
    // and ensure p1 would wrongly win if rounded to 9.92 (alphabetically "Andi" < "Zaki" and better pointDiff if p2 lost more).
    const players = [
      makePlayer("p1", "Andi"),
      makePlayer("p2", "Zaki"),
      makePlayer("p3", "Caca"),
      makePlayer("p4", "Deni"),
      makePlayer("p5", "Eko"),
    ];
    const playersMap = new Map(players.map((p) => [p.id, p]));
    const sp = makeSessionPlayers(players);

    const matches: Match[] = [];
    // p1 plays 12 matches totaling 119 pts (11x10 + 1x9 = 119, all losses against 11/12)
    for (let i = 1; i <= 12; i++) {
      const score = i === 12 ? 9 : 10;
      matches.push(makeMatch(`a${i}`, i, ["p1", "p3"], ["p4", "p5"], score, 21 - score));
    }
    // p2 plays 13 matches totaling 129 pts (12x10 + 1x9 = 129, all losses against 11/12)
    for (let i = 1; i <= 13; i++) {
      const score = i === 13 ? 9 : 10;
      matches.push(makeMatch(`z${i}`, 12 + i, ["p2", "p3"], ["p4", "p5"], score, 21 - score));
    }

    const { standings } = computeSessionStandings(sp, playersMap, matches);
    const p1Idx = standings.findIndex((s) => s.playerId === "p1");
    const p2Idx = standings.findIndex((s) => s.playerId === "p2");

    expect(standings[p1Idx].avgPoints).toBe(9.92);
    expect(standings[p2Idx].avgPoints).toBe(9.92);
    expect(p2Idx).toBeLessThan(p1Idx);
  });

  it("prefers fewer losses (draw over loss) before alphabetical tie-break", () => {
    const players = [
      makePlayer("p1", "Andi"),
      makePlayer("p2", "Zaki"),
      makePlayer("p3", "Caca"),
      makePlayer("p4", "Deni"),
      makePlayer("p5", "Eko"),
    ];
    const playersMap = new Map(players.map((p) => [p.id, p]));
    const sp = makeSessionPlayers(players);

    // Target 20 (even):
    // Andi ("p1"): 1W (12-8), 1L (8-12) -> 2 matches, 20 pts, 10.0 avg, 50% WR, diff 0, 1L 0D
    // Zaki ("p2"): 1W (10-10? no needs 1W + 1D): 1W (11-9) + 1D (9-9) -> 2 matches, 20 pts, 10.0 avg, 50% WR, diff +2?
    // Keep pointDiff identical (0):
    // Andi: 11-9 (+2) and 9-11 (-2) -> 20 pts, diff 0, 1W 0D 1L
    // Zaki: 10-10 (0) and 10-10 (0) -> 0W; instead 3 matches each:
    // Andi: 12-8 (W), 9-11 (L), 9-11 (L) -> 30 pts, 30 against (diff 0), 1W 0D 2L
    // Zaki: 10-10 (D), 10-10 (D), 10-10 (D) -> 0W; instead:
    // Andi: 14-6 (W), 8-12 (L), 8-12 (L) -> 30 pts, diff 0, 1W 0D 2L (33.3% WR)
    // Zaki: 12-8 (W), 10-10 (D), 8-12 (L) -> 30 pts, diff 0, 1W 1D 1L (33.3% WR) -> SAME avg, WR, diff, pts, FEWER losses!
    const matches: Match[] = [
      makeMatch("m1", 1, ["p1", "p3"], ["p4", "p5"], 14, 6),
      makeMatch("m2", 2, ["p1", "p3"], ["p4", "p5"], 8, 12),
      makeMatch("m3", 3, ["p1", "p3"], ["p4", "p5"], 8, 12),
      makeMatch("m4", 4, ["p2", "p3"], ["p4", "p5"], 12, 8),
      makeMatch("m5", 5, ["p2", "p3"], ["p4", "p5"], 10, 10),
      makeMatch("m6", 6, ["p2", "p3"], ["p4", "p5"], 8, 12),
    ];

    const { standings } = computeSessionStandings(sp, playersMap, matches);
    const andiIdx = standings.findIndex((s) => s.playerId === "p1");
    const zakiIdx = standings.findIndex((s) => s.playerId === "p2");

    expect(zakiIdx).toBeLessThan(andiIdx);
  });

  it("ranks all-time standings by unrounded avgPoints when display values round identically", () => {
    const players = [
      makePlayer("p1", "Andi"),
      makePlayer("p2", "Zaki"),
      makePlayer("p3", "Caca"),
      makePlayer("p4", "Deni"),
      makePlayer("p5", "Eko"),
    ];
    const sp = makeSessionPlayers(players);
    const sessions: Session[] = [
      {
        id: "s1",
        code: "pf-s1",
        title: "S1",
        played_at: "2026-12-01",
        mode: "americano",
        target_points: 21,
        courts_count: 1,
        status: "completed",
        completed_at: "2026-12-01T12:00:00Z",
        created_at: "2026-12-01T10:00:00Z",
      },
    ];
    const matches: Match[] = [];
    // p1 ("Andi"): 19 matches, 192 pts -> 192/19 = 10.1053 (rounds to 10.11), higher totalPoints (192)
    // p2 ("Zaki"):  9 matches,  91 pts ->  91/9  = 10.1111 (rounds to 10.11), strictly higher unrounded avg!
    // Give both 0% winRate (all scores 10 or 11? Use target 25 so 10-15 and 11-14 are both losses -> 0% WR, 0 MVP)
    for (let i = 1; i <= 19; i++) {
      const score = i <= 2 ? 11 : 10; // 2*11 + 17*10 = 192
      matches.push(makeMatch(`a${i}`, i, ["p1", "p3"], ["p4", "p5"], score, 25 - score));
    }
    for (let i = 1; i <= 9; i++) {
      const score = i === 1 ? 11 : 10; // 1*11 + 8*10 = 91
      matches.push(makeMatch(`z${i}`, 19 + i, ["p2", "p3"], ["p4", "p5"], score, 25 - score));
    }

    const allTime = computeAllTimeStandings(players, sessions, sp, matches);
    const p1Idx = allTime.findIndex((s) => s.playerId === "p1");
    const p2Idx = allTime.findIndex((s) => s.playerId === "p2");
    expect(allTime[p1Idx].avgPoints).toBe(10.11);
    expect(allTime[p2Idx].avgPoints).toBe(10.11);
    expect(p2Idx).toBeLessThan(p1Idx);
  });
});

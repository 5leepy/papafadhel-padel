import { describe, expect, it } from "vitest";
import { generateNextAmericanoMatch } from "./americano";
import { computeSessionStandings } from "./standings";
import { formatWhatsAppRecap } from "./whatsapp";
import { formatPlayerName } from "./format";
import { getServeState } from "./serve";
import type { Match, Player, Session, SessionPlayer } from "./types";

function makePlayers(count: number): {
  players: Player[];
  sessionPlayers: SessionPlayer[];
  playersMap: Map<string, Player>;
} {
  const players: Player[] = [];
  const sessionPlayers: SessionPlayer[] = [];
  const playersMap = new Map<string, Player>();

  for (let i = 1; i <= count; i++) {
    const id = `p${i}`;
    const p: Player = {
      id,
      name: `Player ${i}`,
      avatar_color: "#38BDF8",
      created_at: new Date().toISOString(),
    };
    players.push(p);
    playersMap.set(id, p);
    sessionPlayers.push({
      id: `sp${i}`,
      session_id: "s1",
      player_id: id,
      status: "active",
      joined_at_round: 1,
      created_at: new Date().toISOString(),
      player: p,
    });
  }
  return { players, sessionPlayers, playersMap };
}

describe("Fair Americano Rotation Engine", () => {
  it("rotates all 3 unique partnerships for 4 players across 3 rounds", () => {
    const { sessionPlayers } = makePlayers(4);
    const matches: Match[] = [];
    const seenPairs = new Set<string>();

    for (let round = 1; round <= 3; round++) {
      const proposed = generateNextAmericanoMatch(sessionPlayers, matches, {
        rng: () => 0.1,
      });
      expect(proposed).not.toBeNull();
      const pA = [...proposed!.teamA].sort().join("-");
      const pB = [...proposed!.teamB].sort().join("-");
      expect(seenPairs.has(pA)).toBe(false);
      expect(seenPairs.has(pB)).toBe(false);
      seenPairs.add(pA);
      seenPairs.add(pB);

      matches.push({
        id: `m${round}`,
        session_id: "s1",
        round_number: round,
        court_number: 1,
        team_a_p1: proposed!.teamA[0],
        team_a_p2: proposed!.teamA[1],
        team_b_p1: proposed!.teamB[0],
        team_b_p2: proposed!.teamB[1],
        score_a: 11,
        score_b: 10,
        status: "completed",
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      });
    }
    expect(seenPairs.size).toBe(6);
  });

  it("keeps match counts balanced (diff <= 1) across 6 players over 9 rounds", () => {
    const { sessionPlayers } = makePlayers(6);
    const matches: Match[] = [];
    const counts = new Map<string, number>();

    for (let round = 1; round <= 9; round++) {
      const proposed = generateNextAmericanoMatch(sessionPlayers, matches, {
        rng: () => 0.25,
      });
      expect(proposed).not.toBeNull();
      const four = [...proposed!.teamA, ...proposed!.teamB];
      for (const pid of four) {
        counts.set(pid, (counts.get(pid) ?? 0) + 1);
      }
      matches.push({
        id: `m${round}`,
        session_id: "s1",
        round_number: round,
        court_number: 1,
        team_a_p1: proposed!.teamA[0],
        team_a_p2: proposed!.teamA[1],
        team_b_p1: proposed!.teamB[0],
        team_b_p2: proposed!.teamB[1],
        score_a: 12,
        score_b: 9,
        status: "completed",
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      });
    }

    const vals = Array.from(counts.values());
    expect(Math.max(...vals) - Math.min(...vals)).toBeLessThanOrEqual(1);
    // 9 rounds * 4 players = 36 slots / 6 players = exactly 6 matches each!
    expect(vals.every((v) => v === 6)).toBe(true);
  });

  it("immediately prioritizes a late joiner added mid-session", () => {
    const { sessionPlayers } = makePlayers(5);
    const matches: Match[] = [];

    for (let round = 1; round <= 3; round++) {
      const proposed = generateNextAmericanoMatch(sessionPlayers, matches, {
        rng: () => 0.3,
      })!;
      matches.push({
        id: `m${round}`,
        session_id: "s1",
        round_number: round,
        court_number: 1,
        team_a_p1: proposed.teamA[0],
        team_a_p2: proposed.teamA[1],
        team_b_p1: proposed.teamB[0],
        team_b_p2: proposed.teamB[1],
        score_a: 13,
        score_b: 8,
        status: "completed",
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      });
    }

    // Late joiner arrives at round 4
    sessionPlayers.push({
      id: "sp_late",
      session_id: "s1",
      player_id: "p_late",
      status: "active",
      joined_at_round: 4,
      created_at: new Date().toISOString(),
    });

    const round4 = generateNextAmericanoMatch(sessionPlayers, matches, {
      rng: () => 0.3,
    })!;
    const round4Players = [...round4.teamA, ...round4.teamB];
    expect(round4Players).toContain("p_late");
  });

  it("excludes paused and left players from selection", () => {
    const { sessionPlayers } = makePlayers(6);
    sessionPlayers[0].status = "paused";
    sessionPlayers[1].status = "left";

    const proposed = generateNextAmericanoMatch(sessionPlayers, [], {
      rng: () => 0.4,
    })!;
    const four = [...proposed.teamA, ...proposed.teamB];
    expect(four).not.toContain("p1");
    expect(four).not.toContain("p2");
    expect(four).toHaveLength(4);
  });
});

describe("Standings (Avg Points + MVP Threshold) & WhatsApp Recap", () => {
  it("sorts by avgPoints and enforces MVP minimum matches for late joiners", () => {
    const { sessionPlayers, playersMap } = makePlayers(5);
    const matches: Match[] = [
      // Rounds 1-3: p1, p2, p3, p4 play 3 matches
      {
        id: "m1",
        session_id: "s1",
        round_number: 1,
        court_number: 1,
        team_a_p1: "p1",
        team_a_p2: "p2",
        team_b_p1: "p3",
        team_b_p2: "p4",
        score_a: 14,
        score_b: 7,
        status: "completed",
        created_at: "",
        completed_at: "",
      },
      {
        id: "m2",
        session_id: "s1",
        round_number: 2,
        court_number: 1,
        team_a_p1: "p1",
        team_a_p2: "p3",
        team_b_p1: "p2",
        team_b_p2: "p4",
        score_a: 13,
        score_b: 8,
        status: "completed",
        created_at: "",
        completed_at: "",
      },
      {
        id: "m3",
        session_id: "s1",
        round_number: 3,
        court_number: 1,
        team_a_p1: "p1",
        team_a_p2: "p4",
        team_b_p1: "p2",
        team_b_p2: "p3",
        score_a: 12,
        score_b: 9,
        status: "completed",
        created_at: "",
        completed_at: "",
      },
      // Round 4: p5 (late) plays only 1 match and scores 18!
      {
        id: "m4",
        session_id: "s1",
        round_number: 4,
        court_number: 1,
        team_a_p1: "p5",
        team_a_p2: "p1",
        team_b_p1: "p2",
        team_b_p2: "p3",
        score_a: 18,
        score_b: 3,
        status: "completed",
        created_at: "",
        completed_at: "",
      },
    ];

    const { standings, minMatchesForMvp } = computeSessionStandings(
      sessionPlayers,
      playersMap,
      matches
    );

    // maxMatches = 4 -> minMatchesForMvp = 2
    expect(minMatchesForMvp).toBe(2);
    // p5 has highest avg (18.0) so ranks #1 on avg, but is NOT MVP eligible (only 1 match)
    expect(standings[0].playerId).toBe("p5");
    expect(standings[0].isMvp).toBe(false);
    // p1 has 4 matches with avg 14.25 -> wins MVP!
    const p1 = standings.find((s) => s.playerId === "p1")!;
    expect(p1.isMvp).toBe(true);

    const session: Session = {
      id: "s1",
      code: "pf-test",
      title: "Mabar Jumat Malam",
      played_at: "2026-12-04T19:00:00+07:00",
      mode: "americano",
      target_points: 21,
      courts_count: 1,
      status: "active",
      completed_at: null,
      created_at: "",
    };
    const recap = formatWhatsAppRecap({
      session,
      standings,
      matches,
      minMatchesForMvp,
    });
    expect(recap).toContain("PAPAFADHEL — REKAP SESI");
    expect(recap).toContain("Mabar Jumat Malam");
    expect(recap).toContain("MVP SESI:* Player 1");
  });

  it("formats player names with smart Title Case", () => {
    expect(formatPlayerName("fadhel")).toBe("Fadhel");
    expect(formatPlayerName("  budi   santoso ")).toBe("Budi Santoso");
    expect(formatPlayerName("AJ")).toBe("AJ");
    expect(formatPlayerName("papa fadhel")).toBe("Papa Fadhel");
  });

  it("switches serve every 5 points in 21-point mode and returns to first server at point 20", () => {
    expect(getServeState(0, 0, 21, "A")).toMatchObject({
      servingTeam: "A",
      serveNumberInTurn: 1,
      servesInThisTurn: 5,
      isSwitchPoint: false,
    });
    expect(getServeState(3, 2, 21, "A")).toMatchObject({
      servingTeam: "B",
      serveNumberInTurn: 1,
      isSwitchPoint: true,
    });
    expect(getServeState(6, 4, 21, "A")).toMatchObject({
      servingTeam: "A",
      serveNumberInTurn: 1,
      isSwitchPoint: true,
    });
    expect(getServeState(8, 7, 21, "A")).toMatchObject({
      servingTeam: "B",
      serveNumberInTurn: 1,
      isSwitchPoint: true,
    });
    // Final deciding point (total = 20) returns to first server ("A")
    expect(getServeState(10, 10, 21, "A")).toMatchObject({
      servingTeam: "A",
      serveNumberInTurn: 1,
      servesInThisTurn: 1,
      isFinalPoint: true,
      isSwitchPoint: true,
    });
    // Swapped first server ("B")
    expect(getServeState(10, 10, 21, "B").servingTeam).toBe("B");
  });
});

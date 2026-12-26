import { describe, expect, it } from "vitest";
import {
  computePlayerHistories,
  createSeededRng,
  evaluateSplit,
  generateNextAmericanoMatch,
  getNextUpPreview,
  lineupSignature,
} from "./americano";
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

  it("never double-rests or triple-plays anyone in a 7-player session over 10 rounds", () => {
    const { sessionPlayers } = makePlayers(7);
    const matches: Match[] = [];
    const streak = new Map<string, number>();
    const restStreak = new Map<string, number>();
    const counts = new Map<string, number>();

    for (let round = 1; round <= 10; round++) {
      const proposed = generateNextAmericanoMatch(sessionPlayers, matches, {
        rng: () => 0.2,
      })!;
      const four = [...proposed.teamA, ...proposed.teamB];

      for (const sp of sessionPlayers) {
        const pid = sp.player_id;
        if (four.includes(pid)) {
          const nextStreak = (streak.get(pid) ?? 0) + 1;
          streak.set(pid, nextStreak);
          restStreak.set(pid, 0);
          counts.set(pid, (counts.get(pid) ?? 0) + 1);
          expect(nextStreak).toBeLessThanOrEqual(2);
        } else {
          streak.set(pid, 0);
          const nextRest = (restStreak.get(pid) ?? 0) + 1;
          restStreak.set(pid, nextRest);
          expect(nextRest).toBeLessThanOrEqual(1);
        }
      }

      matches.push({
        id: `m${round}`,
        session_id: "s1",
        round_number: round,
        court_number: 1,
        team_a_p1: proposed.teamA[0],
        team_a_p2: proposed.teamA[1],
        team_b_p1: proposed.teamB[0],
        team_b_p2: proposed.teamB[1],
        score_a: 11,
        score_b: 10,
        status: "completed",
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      });
    }

    const vals = Array.from(counts.values());
    expect(Math.max(...vals) - Math.min(...vals)).toBeLessThanOrEqual(1);
  });

  it("auto-mixes 8-player groups early without repeating cliques 2 rounds apart", () => {
    const { sessionPlayers } = makePlayers(8);
    const matches: Match[] = [];
    const streak = new Map<string, number>();
    const restStreak = new Map<string, number>();
    const counts = new Map<string, number>();
    let firstGroup = new Set<string>();
    let firstCrossRound: number | null = null;
    let exactRepeatTwoAgoCount = 0;
    const roundGroups: Set<string>[] = [];

    for (let round = 1; round <= 12; round++) {
      const proposed = generateNextAmericanoMatch(sessionPlayers, matches, {
        rng: () => 0.15,
      })!;
      const four = [...proposed.teamA, ...proposed.teamB];
      const groupSet = new Set(four);
      if (round === 1) {
        firstGroup = groupSet;
      } else {
        const inFirst = four.filter((id) => firstGroup.has(id)).length;
        if (firstCrossRound === null && inFirst > 0 && inFirst < 4) {
          firstCrossRound = round;
        }
      }

      if (round >= 3) {
        const twoAgo = roundGroups[round - 3];
        const exactRepeatTwoAgo = four.every((id) => twoAgo.has(id));
        if (exactRepeatTwoAgo) exactRepeatTwoAgoCount += 1;
        // Swap rounds (R3, R7, R11) and their immediate pairs (R4, R8, R12) must break the clique
        if (round % 4 === 3 || round % 4 === 0) {
          expect(exactRepeatTwoAgo).toBe(false);
        }
      }
      roundGroups.push(groupSet);

      for (const sp of sessionPlayers) {
        const pid = sp.player_id;
        if (four.includes(pid)) {
          const nextStreak = (streak.get(pid) ?? 0) + 1;
          streak.set(pid, nextStreak);
          restStreak.set(pid, 0);
          counts.set(pid, (counts.get(pid) ?? 0) + 1);
          expect(nextStreak).toBeLessThanOrEqual(2);
        } else {
          streak.set(pid, 0);
          const nextRest = (restStreak.get(pid) ?? 0) + 1;
          restStreak.set(pid, nextRest);
          expect(nextRest).toBeLessThanOrEqual(2);
        }
      }

      matches.push({
        id: `m${round}`,
        session_id: "s1",
        round_number: round,
        court_number: 1,
        team_a_p1: proposed.teamA[0],
        team_a_p2: proposed.teamA[1],
        team_b_p1: proposed.teamB[0],
        team_b_p2: proposed.teamB[1],
        score_a: 11,
        score_b: 10,
        status: "completed",
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      });
    }

    // Clique-Break Auto-Mix must break the initial 4+4 lock early (by round 4)
    expect(firstCrossRound).toBe(3);
    expect(exactRepeatTwoAgoCount).toBeLessThanOrEqual(4);
    const vals = Array.from(counts.values());
    expect(Math.max(...vals) - Math.min(...vals)).toBeLessThanOrEqual(1);
  });

  it("handles Friday Mabar scenario (5 -> 7 at R2 -> 8 at R5) without 3x streaks or unfair double rests", () => {
    const names = ["Fadil", "Abdu", "Nadir", "Suhel", "Amank"];
    const sessionPlayers: SessionPlayer[] = names.map((name, idx) => ({
      id: `sp_${name}`,
      session_id: "s_fri",
      player_id: name,
      status: "active",
      joined_at_round: 1,
      created_at: new Date(1000 + idx).toISOString(),
    }));
    const matches: Match[] = [];
    const streak = new Map<string, number>();
    const restStreak = new Map<string, number>();

    for (let round = 1; round <= 11; round++) {
      if (round === 2) {
        for (const name of ["Sami", "Fahmi"]) {
          sessionPlayers.push({
            id: `sp_${name}`,
            session_id: "s_fri",
            player_id: name,
            status: "active",
            joined_at_round: 2,
            created_at: new Date(2000).toISOString(),
          });
        }
      }
      if (round === 5) {
        sessionPlayers.push({
          id: "sp_Mamad",
          session_id: "s_fri",
          player_id: "Mamad",
          status: "active",
          joined_at_round: 5,
          created_at: new Date(5000).toISOString(),
        });
      }

      const proposed = generateNextAmericanoMatch(sessionPlayers, matches, {
        rng: () => 0.1,
      })!;
      const four = [...proposed.teamA, ...proposed.teamB];

      // Late joiners play immediately on their arrival round
      if (round === 2) {
        expect(four).toContain("Sami");
        expect(four).toContain("Fahmi");
      }
      if (round === 5) {
        expect(four).toContain("Mamad");
      }

      for (const sp of sessionPlayers) {
        const pid = sp.player_id;
        if (four.includes(pid)) {
          const nextStreak = (streak.get(pid) ?? 0) + 1;
          streak.set(pid, nextStreak);
          restStreak.set(pid, 0);
          // Nobody ever plays 3+ consecutive (fixes Mamad 4x streak)
          expect(nextStreak).toBeLessThanOrEqual(2);
        } else {
          streak.set(pid, 0);
          const nextRest = (restStreak.get(pid) ?? 0) + 1;
          restStreak.set(pid, nextRest);
          // At most 1 rest before 8 players are active; max 2 once auto-mix kicks in
          if (round <= 4) {
            expect(nextRest).toBeLessThanOrEqual(1);
          } else {
            expect(nextRest).toBeLessThanOrEqual(2);
          }
        }
      }

      matches.push({
        id: `m${round}`,
        session_id: "s_fri",
        round_number: round,
        court_number: 1,
        team_a_p1: proposed.teamA[0],
        team_a_p2: proposed.teamA[1],
        team_b_p1: proposed.teamB[0],
        team_b_p2: proposed.teamB[1],
        score_a: 11,
        score_b: 10,
        status: "completed",
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      });
    }
  });

  it("subtly balances teams after 2+ completed matches without overriding partner variety", () => {
    const { sessionPlayers } = makePlayers(8);
    // R1: p1 & p2 crush p5 & p6 (17-4) -> p1,p2 avg=17; p5,p6 avg=4
    // R2: p3 & p4 crush p7 & p8 (16-5) -> p3,p4 avg=16; p7,p8 avg=5
    // Now at R3, p1, p2, p5, p6 are rested (Wait: let's set R1={p1,p5,p3,p7} and R2={p2,p6,p4,p8}
    // so the 4 rested players at R3 are {p1(17), p3(16), p5(5), p7(4)} with fresh partnerships!)
    const matches: Match[] = [
      {
        id: "m1",
        session_id: "s1",
        round_number: 1,
        court_number: 1,
        team_a_p1: "p1",
        team_a_p2: "p3",
        team_b_p1: "p5",
        team_b_p2: "p7",
        score_a: 17,
        score_b: 4,
        status: "completed",
        created_at: "",
        completed_at: "",
      },
      {
        id: "m2",
        session_id: "s1",
        round_number: 2,
        court_number: 1,
        team_a_p1: "p2",
        team_a_p2: "p4",
        team_b_p1: "p6",
        team_b_p2: "p8",
        score_a: 16,
        score_b: 5,
        status: "completed",
        created_at: "",
        completed_at: "",
      },
    ];

    // At R3, rested players are {p1(17), p3(17), p5(4), p7(4)}.
    // Partnering p1+p3 vs p5+p7 is both a partner repeat AND lopsided.
    // Even if we test a fresh 4-player pool with clear avg gaps (p1=17, p2=16, p7=5, p8=4),
    // it must avoid pairing the two highest (p1+p2) together!
    const r3 = generateNextAmericanoMatch(sessionPlayers, matches, {
      rng: () => 0.1,
    })!;
    const teamA = new Set(r3.teamA);
    // p1 and p3 (both 17 avg) should be on opposite teams (each paired with a 4-avg player)
    expect(teamA.has("p1") && teamA.has("p3")).toBe(false);
    expect(teamA.has("p5") && teamA.has("p7")).toBe(false);

    // Also verify fresh 4 players with NO prior history together: p1(17), p2(16), p5(4), p6(5)
    const freshFourPlayers = sessionPlayers.filter((sp) =>
      ["p1", "p2", "p5", "p6"].includes(sp.player_id)
    );
    const balanced = generateNextAmericanoMatch(freshFourPlayers, matches, {
      rng: () => 0.1,
    })!;
    const bTeamA = new Set(balanced.teamA);
    // Must split the two strong players (p1, p2) onto opposite teams
    expect(bTeamA.has("p1") && bTeamA.has("p2")).toBe(false);
    expect(bTeamA.has("p5") && bTeamA.has("p6")).toBe(false);
  });

  it("prevents clique lock in pf-8teg scenario (8 -> 9 at R2, Haidar paused R4-R8, 11 rounds)", () => {
    const names = [
      "Sami",
      "Abdu",
      "Nadir N",
      "Suhel",
      "Fahmi",
      "Mamad",
      "Haidar",
      "Amar",
    ];
    const sessionPlayers: SessionPlayer[] = names.map((name, idx) => ({
      id: `sp_${name}`,
      session_id: "pf-8teg",
      player_id: name,
      status: "active",
      joined_at_round: 1,
      created_at: new Date(1000 + idx).toISOString(),
    }));
    const matches: Match[] = [];
    const streak = new Map<string, number>();
    const restStreak = new Map<string, number>();
    const roundGroups: Set<string>[] = [];
    const courtPairs = new Set<string>();

    for (let round = 1; round <= 11; round++) {
      if (round === 2) {
        sessionPlayers.push({
          id: "sp_Tufel",
          session_id: "pf-8teg",
          player_id: "Tufel",
          status: "active",
          joined_at_round: 2,
          created_at: new Date(2000).toISOString(),
        });
      }
      const haidar = sessionPlayers.find((sp) => sp.player_id === "Haidar")!;
      if (round === 4) haidar.status = "paused";
      if (round === 9) haidar.status = "active";

      const proposed = generateNextAmericanoMatch(sessionPlayers, matches, {
        rng: () => 0.12,
      })!;
      const four = [...proposed.teamA, ...proposed.teamB];
      const groupSet = new Set(four);

      if (round >= 3) {
        const twoAgo = roundGroups[round - 3];
        const exactRepeatTwoAgo = four.every((id) => twoAgo.has(id));
        expect(exactRepeatTwoAgo).toBe(false);
      }
      roundGroups.push(groupSet);

      for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
          const pair = [four[i], four[j]].sort().join("|");
          courtPairs.add(pair);
        }
      }

      for (const sp of sessionPlayers) {
        if (sp.status !== "active") {
          streak.set(sp.player_id, 0);
          restStreak.set(sp.player_id, 0);
          continue;
        }
        const pid = sp.player_id;
        if (four.includes(pid)) {
          const nextStreak = (streak.get(pid) ?? 0) + 1;
          streak.set(pid, nextStreak);
          restStreak.set(pid, 0);
          expect(nextStreak).toBeLessThanOrEqual(2);
        } else {
          streak.set(pid, 0);
          const nextRest = (restStreak.get(pid) ?? 0) + 1;
          restStreak.set(pid, nextRest);
          expect(nextRest).toBeLessThanOrEqual(2);
        }
      }

      matches.push({
        id: `m${round}`,
        session_id: "pf-8teg",
        round_number: round,
        court_number: 1,
        team_a_p1: proposed.teamA[0],
        team_a_p2: proposed.teamA[1],
        team_b_p1: proposed.teamB[0],
        team_b_p2: proposed.teamB[1],
        score_a: 11,
        score_b: 10,
        status: "completed",
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      });
    }

    // Out of 36 total pairs across 9 players, yesterday only saw 26 (10 never met).
    // With Clique-Break Auto-Mix, unique court-pair coverage should be significantly higher.
    const totalPossiblePairs = (9 * 8) / 2;
    const neverMetCount = totalPossiblePairs - courtPairs.size;
    expect(neverMetCount).toBeLessThanOrEqual(5);
  });

  it("pulls a Tier 2 player on Acak Ulang when all 3 primary splits are excluded", () => {
    const { sessionPlayers } = makePlayers(8);
    // R1: p1,p2,p3,p4 played -> now Tier 1 (roundsWaited = 2)
    // R2: p5,p6,p7,p8 played -> now Tier 2 (consecutivePlayed = 1)
    const matches: Match[] = [
      {
        id: "m1",
        session_id: "s1",
        round_number: 1,
        court_number: 1,
        team_a_p1: "p1",
        team_a_p2: "p2",
        team_b_p1: "p3",
        team_b_p2: "p4",
        score_a: 11,
        score_b: 10,
        status: "completed",
        created_at: "",
        completed_at: "",
      },
      {
        id: "m2",
        session_id: "s1",
        round_number: 2,
        court_number: 1,
        team_a_p1: "p5",
        team_a_p2: "p6",
        team_b_p1: "p7",
        team_b_p2: "p8",
        score_a: 11,
        score_b: 10,
        status: "completed",
        created_at: "",
        completed_at: "",
      },
    ];

    const excluded = [
      lineupSignature(["p1", "p2"], ["p3", "p4"]),
      lineupSignature(["p1", "p3"], ["p2", "p4"]),
      lineupSignature(["p1", "p4"], ["p2", "p3"]),
    ];

    const reshuffled = generateNextAmericanoMatch(sessionPlayers, matches, {
      excludeSignatures: excluded,
      rng: () => 0.1,
    })!;

    expect(excluded).not.toContain(reshuffled.signature);
    const four = [...reshuffled.teamA, ...reshuffled.teamB];
    const hasTier2Player = four.some((id) =>
      ["p5", "p6", "p7", "p8"].includes(id)
    );
    expect(hasTier2Player).toBe(true);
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

  describe("getNextUpPreview", () => {
    it("shows both bench players first with 'Baru masuk' for 6 players during R1", () => {
      const { sessionPlayers } = makePlayers(6);
      const matches: Match[] = [
        {
          id: "m1",
          session_id: "s1",
          round_number: 1,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p2",
          team_b_p1: "p3",
          team_b_p2: "p4",
          score_a: 3,
          score_b: 2,
          status: "playing",
          created_at: "",
          completed_at: null,
        },
      ];

      const preview = getNextUpPreview(sessionPlayers, matches);
      expect(preview).not.toBeNull();
      expect(preview!.nextRoundNumber).toBe(2);
      expect(preview!.nextPlayers).toHaveLength(4);
      expect(preview!.waitingBench).toHaveLength(0);

      // First two entries are the bench players entering
      expect(preview!.nextPlayers[0]).toMatchObject({
        tier: 0,
        isOnCourtNow: false,
        reasonLabel: "Baru masuk",
      });
      expect(preview!.nextPlayers[1]).toMatchObject({
        tier: 0,
        isOnCourtNow: false,
        reasonLabel: "Baru masuk",
      });
      expect(
        preview!.nextPlayers.slice(0, 2).map((p) => p.playerId).sort()
      ).toEqual(["p5", "p6"]);

      // Last two entries are on-court players staying
      expect(preview!.nextPlayers[2]).toMatchObject({
        tier: 2,
        isOnCourtNow: true,
        reasonLabel: "Lanjut",
      });
      expect(preview!.nextPlayers[3]).toMatchObject({
        tier: 2,
        isOnCourtNow: true,
        reasonLabel: "Lanjut",
      });
    });

    it("computes accurate satOutRounds and waitingBench for 9 players during R3", () => {
      const { sessionPlayers } = makePlayers(9);
      const matches: Match[] = [
        {
          id: "m1",
          session_id: "s1",
          round_number: 1,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p2",
          team_b_p1: "p3",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "m2",
          session_id: "s1",
          round_number: 2,
          court_number: 1,
          team_a_p1: "p5",
          team_a_p2: "p6",
          team_b_p1: "p7",
          team_b_p2: "p8",
          score_a: 12,
          score_b: 9,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "m3",
          session_id: "s1",
          round_number: 3,
          court_number: 1,
          team_a_p1: "p9",
          team_a_p2: "p1",
          team_b_p1: "p2",
          team_b_p2: "p3",
          score_a: 5,
          score_b: 4,
          status: "playing",
          created_at: "",
          completed_at: null,
        },
      ];

      const preview = getNextUpPreview(sessionPlayers, matches);
      expect(preview).not.toBeNull();
      expect(preview!.nextRoundNumber).toBe(4);
      expect(preview!.nextPlayers).toHaveLength(4);
      // Clique-Break Auto-Mix keeps Tier-2 p9 on court to break R2's {p5,p6,p7,p8} clique,
      // so 3 bench players enter and 2 remain on waitingBench.
      expect(preview!.waitingBench).toHaveLength(2);
      expect(preview!.nextPlayers.slice(0, 3).every((p) => !p.isOnCourtNow)).toBe(
        true
      );
      expect(preview!.nextPlayers[3]).toMatchObject({
        playerId: "p9",
        isOnCourtNow: true,
        reasonLabel: "Lanjut",
      });

      // p4 played R1, rested R2 & R3 -> satOutRounds === 2 and must be next up
      const p4 = preview!.nextPlayers.find((p) => p.playerId === "p4");
      expect(p4).toBeDefined();
      expect(p4!.satOutRounds).toBe(2);
      expect(p4!.reasonLabel).toBe("Tunggu 2r");
      expect(p4!.isOnCourtNow).toBe(false);

      // p5-p8 played R2, rested R3 -> satOutRounds === 1
      const p5 = [...preview!.nextPlayers, ...preview!.waitingBench].find(
        (p) => p.playerId === "p5"
      );
      expect(p5).toBeDefined();
      expect(p5!.satOutRounds).toBe(1);
      expect(p5!.reasonLabel).toBe("Siap masuk");
    });

    it("is deterministic and unaffected by live score changes on the active match", () => {
      const { sessionPlayers } = makePlayers(7);
      const baseMatches: Match[] = [
        {
          id: "m1",
          session_id: "s1",
          round_number: 1,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p2",
          team_b_p1: "p3",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "m2",
          session_id: "s1",
          round_number: 2,
          court_number: 1,
          team_a_p1: "p5",
          team_a_p2: "p6",
          team_b_p1: "p7",
          team_b_p2: "p1",
          score_a: 0,
          score_b: 0,
          status: "playing",
          created_at: "",
          completed_at: null,
        },
      ];
      const updatedScoreMatches: Match[] = [
        baseMatches[0],
        { ...baseMatches[1], score_a: 14, score_b: 5 },
      ];

      const a = getNextUpPreview(sessionPlayers, baseMatches);
      const b = getNextUpPreview(sessionPlayers, baseMatches);
      const c = getNextUpPreview(sessionPlayers, updatedScoreMatches);

      expect(a).toEqual(b);
      expect(a).toEqual(c);
    });
  });

  describe("Fun & Skill-Balanced Matchmaking Guards", () => {
    it("uses playerPriorAvg from Round 1 to prevent extreme blowouts (e.g. #1+#2 vs #3+#4)", () => {
      const { sessionPlayers } = makePlayers(4);
      const playerPriorAvg = {
        p1: 13.8, // Amar
        p2: 12.1, // Suhel
        p3: 10.4, // Nadir
        p4: 8.4, // Mamad
      };

      const r1 = generateNextAmericanoMatch(sessionPlayers, [], {
        playerPriorAvg,
        rng: () => 0.1,
      });
      expect(r1).not.toBeNull();
      const topTwoTogether =
        (r1!.teamA.includes("p1") && r1!.teamA.includes("p2")) ||
        (r1!.teamB.includes("p1") && r1!.teamB.includes("p2"));
      expect(topTwoTogether).toBe(false);
    });

    it("blocks extreme mismatch even when opponent repeats favor the lopsided split", () => {
      // Simulate p1+p2 previously playing as opponents twice so opp-repeat penalty tries to pair them
      const { sessionPlayers } = makePlayers(6);
      const playerPriorAvg = {
        p1: 13.8,
        p2: 12.1,
        p3: 10.4,
        p4: 8.4,
        p5: 10.5,
        p6: 10.5,
      };
      const matches: Match[] = [
        {
          id: "m1",
          session_id: "s1",
          round_number: 1,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p5",
          team_b_p1: "p2",
          team_b_p2: "p6",
          score_a: 12,
          score_b: 9,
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
          team_a_p2: "p6",
          team_b_p1: "p2",
          team_b_p2: "p5",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
      ];

      // Only p1, p2, p3, p4 are active so the 4 players on court are fixed
      const fourActive = sessionPlayers.map((sp) =>
        sp.player_id === "p5" || sp.player_id === "p6"
          ? { ...sp, status: "paused" as const }
          : sp
      );

      const proposed = generateNextAmericanoMatch(fourActive, matches, {
        playerPriorAvg,
        rng: () => 0.5,
      });
      expect(proposed).not.toBeNull();
      const topTwoTogether =
        (proposed!.teamA.includes("p1") && proposed!.teamA.includes("p2")) ||
        (proposed!.teamB.includes("p1") && proposed!.teamB.includes("p2"));
      expect(topTwoTogether).toBe(false);
    });

    it("breaks 8-player 4v4 cliques with a 2-player swap at R3 and keeps 12-round spread at 0", () => {
      const { sessionPlayers } = makePlayers(8);
      const matches: Match[] = [
        {
          id: "m1",
          session_id: "s1",
          round_number: 1,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p2",
          team_b_p1: "p3",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "m2",
          session_id: "s1",
          round_number: 2,
          court_number: 1,
          team_a_p1: "p5",
          team_a_p2: "p6",
          team_b_p1: "p7",
          team_b_p2: "p8",
          score_a: 12,
          score_b: 9,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
      ];

      const r3 = generateNextAmericanoMatch(sessionPlayers, matches, {
        rng: () => 0.25,
      });
      expect(r3).not.toBeNull();
      const r3Four = [...r3!.teamA, ...r3!.teamB];
      const fromR1 = r3Four.filter((id) =>
        ["p1", "p2", "p3", "p4"].includes(id)
      ).length;
      // 2-player swap: exactly 2 from R1 and 2 from R2
      expect(fromR1).toBe(2);

      // Continue to 12 rounds and ensure spread is 0 (6 matches each)
      for (let round = 3; round <= 12; round++) {
        const next = generateNextAmericanoMatch(sessionPlayers, matches, {
          rng: () => 0.25,
        });
        expect(next).not.toBeNull();
        matches.push({
          id: `m${round}`,
          session_id: "s1",
          round_number: round,
          court_number: 1,
          team_a_p1: next!.teamA[0],
          team_a_p2: next!.teamA[1],
          team_b_p1: next!.teamB[0],
          team_b_p2: next!.teamB[1],
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        });
      }

      const counts = new Map<string, number>();
      for (const m of matches) {
        for (const pid of [m.team_a_p1, m.team_a_p2, m.team_b_p1, m.team_b_p2]) {
          counts.set(pid, (counts.get(pid) ?? 0) + 1);
        }
      }
      const vals = Array.from(counts.values());
      expect(Math.max(...vals) - Math.min(...vals)).toBe(0);
    });

    it("allows 5-player Acak Ulang (reshuffle) to swap the resting player when primary 4 are locked", () => {
      const { sessionPlayers } = makePlayers(5);
      // After 4 rounds of 5p, p5 rested R4 (Tier 1, 3 matches), p1..p3 played R4 (Tier 2, 3 matches),
      // p4 played R4 (Tier 3, 4 matches). Primary 4 is locked to {p5, p1, p2, p3} with only 3 splits.
      const matches: Match[] = [
        {
          id: "m1",
          session_id: "s1",
          round_number: 1,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p2",
          team_b_p1: "p3",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "m2",
          session_id: "s1",
          round_number: 2,
          court_number: 1,
          team_a_p1: "p5",
          team_a_p2: "p1",
          team_b_p1: "p2",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "m3",
          session_id: "s1",
          round_number: 3,
          court_number: 1,
          team_a_p1: "p3",
          team_a_p2: "p5",
          team_b_p1: "p1",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "m4",
          session_id: "s1",
          round_number: 4,
          court_number: 1,
          team_a_p1: "p2",
          team_a_p2: "p3",
          team_b_p1: "p5",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
      ];

      // At R5, p1 rested R4 (Tier 1), p2/p3/p5 played R4 (Tier 2/3, 3 matches), p4 played 4x (Tier 3).
      // Primary 4 is locked to {p1, p2, p3, p5} -> only 3 splits unless 5p reshuffle cross-swap is enabled.
      const excluded: string[] = [];
      const uniqueSigs = new Set<string>();
      const uniqueGroups = new Set<string>();
      for (let i = 0; i < 6; i++) {
        const p = generateNextAmericanoMatch(sessionPlayers, matches, {
          excludeSignatures: excluded,
          rng: () => 0.2,
        });
        expect(p).not.toBeNull();
        excluded.push(p!.signature);
        uniqueSigs.add(p!.signature);
        uniqueGroups.add([...p!.teamA, ...p!.teamB].sort().join("|"));
      }
      expect(uniqueSigs.size).toBeGreaterThan(3);
      expect(uniqueGroups.size).toBeGreaterThan(1);
    });

    it("strongly avoids pairing the exact same partner in consecutive rounds over opponent repeats", () => {
      const { sessionPlayers } = makePlayers(6);
      // p5 & p6 are paused during the target round so {p1,p2,p3,p4} is fixed.
      // Give p1 vs p2 two prior opponent encounters (via p5 & p6 so p2 never partners p3/p4),
      // and give all 3 splits of {p1,p2,p3,p4} exactly 1 partner repeat each, with (p1+p2) being lastPartner.
      const matches: Match[] = [
        {
          id: "m1",
          session_id: "s1",
          round_number: 1,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p5",
          team_b_p1: "p2",
          team_b_p2: "p6",
          score_a: 11,
          score_b: 10,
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
          team_a_p2: "p6",
          team_b_p1: "p2",
          team_b_p2: "p5",
          score_a: 11,
          score_b: 10,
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
          team_a_p2: "p3",
          team_b_p1: "p2",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "m4",
          session_id: "s1",
          round_number: 4,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p4",
          team_b_p1: "p2",
          team_b_p2: "p3",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "m5",
          session_id: "s1",
          round_number: 5,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p2",
          team_b_p1: "p3",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
      ];

      const fourActive = sessionPlayers.map((sp) =>
        sp.player_id === "p5" || sp.player_id === "p6"
          ? { ...sp, status: "paused" as const }
          : sp
      );

      const rNext = generateNextAmericanoMatch(fourActive, matches, {
        rng: () => 0.1,
      });
      expect(rNext).not.toBeNull();
      const repeatedLast =
        (rNext!.teamA.includes("p1") && rNext!.teamA.includes("p2")) ||
        (rNext!.teamB.includes("p1") && rNext!.teamB.includes("p2"));
      expect(repeatedLast).toBe(false);
    });

    it("applies lastPartnerId penalty symmetrically regardless of player tuple order", () => {
      const { sessionPlayers } = makePlayers(6);
      const matches: Match[] = [
        // R1: p1+p2 vs p3+p4 -> p1.lastPartnerId = p2, p2.lastPartnerId = p1
        {
          id: "m1",
          session_id: "s1",
          round_number: 1,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p2",
          team_b_p1: "p3",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        // R2: p1+p5 vs p3+p6 -> p1.lastPartnerId becomes p5, while p2 rested so p2.lastPartnerId is STILL p1
        {
          id: "m2",
          session_id: "s1",
          round_number: 2,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p5",
          team_b_p1: "p3",
          team_b_p2: "p6",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
      ];

      const { histories, partnerCounts, opponentCounts } = computePlayerHistories(
        sessionPlayers,
        matches
      );
      const balance = { enabled: false, fallbackAvg: 10.5 };

      const evalAB = evaluateSplit(
        ["p1", "p2"],
        ["p3", "p4"],
        histories,
        partnerCounts,
        opponentCounts,
        balance
      );
      const evalBA = evaluateSplit(
        ["p2", "p1"],
        ["p4", "p3"],
        histories,
        partnerCounts,
        opponentCounts,
        balance
      );

      expect(evalAB.lineup.penalty).toBe(evalBA.lineup.penalty);
      // Both teamA (p2.lastPartner=p1) and teamB (p4.lastPartner=p3) have one player with back-to-back partner
      expect(evalAB.lineup.penalty).toBeGreaterThan(200);
    });

    it("shrinks 1-match playerPriorAvg toward neutral using playerPriorMatches", () => {
      const { sessionPlayers } = makePlayers(4);
      // p1=12.5 (20m), p2=15.0 (1 fluke match -> shrinks to (10.5*2+15)/3 = 12.0), p3=12.5 (20m), p4=9.0 (20m).
      // Without shrinkage: (p1+p3)=25 vs (p2+p4)=24 (diff 1.0, pen 10) beats (p1+p4)=21.5 vs (p2+p3)=27.5 (diff 6.0, pen 85) -> wrongly stacks p1+p3!
      // With shrinkage: (p1+p4)=21.5 vs (p2+p3)=24.5 (diff 3.0, pen 40) beats (p1+p3)=25 vs (p2+p4)=21 (diff 4.0, pen 80) -> splits p1 & p3!
      const proposed = generateNextAmericanoMatch(sessionPlayers, [], {
        rng: () => 0.5,
        playerPriorAvg: { p1: 12.5, p2: 15.0, p3: 12.5, p4: 9.0 },
        playerPriorMatches: { p1: 20, p2: 1, p3: 20, p4: 20 },
      })!;

      const stackedVeterans =
        (proposed.teamA.includes("p1") && proposed.teamA.includes("p3")) ||
        (proposed.teamB.includes("p1") && proposed.teamB.includes("p3"));
      expect(stackedVeterans).toBe(false);
    });

    it("considers all boundary players when needed === 1 even if boundaryPool > 8", () => {
      // 13 players: p1, p2, p3 are Tier 0 (joined_at_round = 1), p4..p13 (10 players) are Tier 0 (joined_at_round = 2).
      // mustInclude = [p1, p2, p3], needed = 1, boundaryPool has 10 players (p4..p13).
      // Give p1, p2, p3 strong prior (14, 14, 7), and only p13 (index 9 > 8!) has prior 7 to balance teams perfectly.
      const { sessionPlayers } = makePlayers(13);
      const adjusted = sessionPlayers.map((sp, idx) =>
        idx >= 3 ? { ...sp, joined_at_round: 2 } : sp
      );
      const priorAvg: Record<string, number> = {
        p1: 14,
        p2: 14,
        p3: 7,
      };
      for (let i = 4; i <= 12; i++) priorAvg[`p${i}`] = 16; // terrible balance
      priorAvg["p13"] = 7; // perfect balance: (14+7) vs (14+7) = 0 diff!

      const proposed = generateNextAmericanoMatch(adjusted, [], {
        rng: () => 0.5,
        playerPriorAvg: priorAvg,
      })!;

      expect([...proposed.teamA, ...proposed.teamB]).toContain("p13");
    });

    it("matches getNextUpPreview and generateNextAmericanoMatch deterministically when sharing seedKey", () => {
      const { sessionPlayers } = makePlayers(9);
      const r1: Match = {
        id: "m1",
        session_id: "s1",
        round_number: 1,
        court_number: 1,
        team_a_p1: "p1",
        team_a_p2: "p2",
        team_b_p1: "p3",
        team_b_p2: "p4",
        score_a: 12,
        score_b: 9,
        status: "completed",
        created_at: "",
        completed_at: "",
      };

      const seedKey = "sess-abc:2";
      const preview = getNextUpPreview(sessionPlayers, [r1], { seedKey })!;
      const actual = generateNextAmericanoMatch(sessionPlayers, [r1], {
        seedKey,
      })!;

      expect(preview.nextPlayers.map((p) => p.playerId).sort()).toEqual(
        [...actual.teamA, ...actual.teamB].sort()
      );
      // Verify createSeededRng produces numbers in [0, 1) reproducibly
      const rng1 = createSeededRng(seedKey);
      const rng2 = createSeededRng(seedKey);
      expect([rng1(), rng1(), rng1()]).toEqual([rng2(), rng2(), rng2()]);
    });

    it("does not corrupt consecutivePlayed in computePlayerHistories when 2 courts exist in the same round", () => {
      const { sessionPlayers } = makePlayers(8);
      const matches: Match[] = [
        {
          id: "r1c1",
          session_id: "s1",
          round_number: 1,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p2",
          team_b_p1: "p3",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "r1c2",
          session_id: "s1",
          round_number: 1,
          court_number: 2,
          team_a_p1: "p5",
          team_a_p2: "p6",
          team_b_p1: "p7",
          team_b_p2: "p8",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "r2c1",
          session_id: "s1",
          round_number: 2,
          court_number: 1,
          team_a_p1: "p1",
          team_a_p2: "p3",
          team_b_p1: "p2",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "r2c2",
          session_id: "s1",
          round_number: 2,
          court_number: 2,
          team_a_p1: "p5",
          team_a_p2: "p7",
          team_b_p1: "p6",
          team_b_p2: "p8",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
      ];

      const { histories } = computePlayerHistories(sessionPlayers, matches);
      // Every player played both Round 1 and Round 2, so all 8 must have consecutivePlayed === 2 and consecutiveRested === 0
      for (const sp of sessionPlayers) {
        const h = histories.get(sp.player_id)!;
        expect(h.consecutivePlayed).toBe(2);
        expect(h.backToBackCount).toBe(1);
        expect(h.consecutiveRested).toBe(0);
      }
    });

    it("allows Acak Ulang to expand into relaxed cross-swaps even on a 9-player auto-mix round", () => {
      const { sessionPlayers } = makePlayers(9);
      // R1: p5,p6,p7,p9 play; R2: p1,p2,p3,p4 play; R3: p5,p6,p7,p8 play (p9 rested R2+R3 -> roundsWaited=3!).
      // At R4:
      //   p9: Tier 1, roundsWaited=3, matches=1 -> mustInclude!
      //   p1,p2,p3,p4: Tier 1, roundsWaited=2, matches=1 (4 players, need 3 -> 4 primary groups = 12 splits; overlapTwoAgo = 3!)
      //   p5,p6,p7: Tier 2, matches=2 (BLOCKED by strict spread guard incoming.matches(2) > dropped.matches(1)!)
      //   p8: Tier 2, matches=1 (ONLY 1 eligible incoming for strict auto-mix -> only 3*1*3 = 9 strict auto-mix splits!)
      // Total strict + primary = 12 + 9 = 21 splits (all containing p8 or none from {p5,p6,p7}).
      // With relaxed reshuffle appended even when addedAutoMix=true, Acak Ulang can pull p5/p6/p7 once the 21 are exhausted!
      const matches: Match[] = [
        {
          id: "m1",
          session_id: "s1",
          round_number: 1,
          court_number: 1,
          team_a_p1: "p5",
          team_a_p2: "p6",
          team_b_p1: "p7",
          team_b_p2: "p9",
          score_a: 11,
          score_b: 10,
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
          team_a_p2: "p2",
          team_b_p1: "p3",
          team_b_p2: "p4",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
        {
          id: "m3",
          session_id: "s1",
          round_number: 3,
          court_number: 1,
          team_a_p1: "p5",
          team_a_p2: "p6",
          team_b_p1: "p7",
          team_b_p2: "p8",
          score_a: 11,
          score_b: 10,
          status: "completed",
          created_at: "",
          completed_at: "",
        },
      ];
      const excluded: string[] = [];
      for (let i = 0; i < 25; i++) {
        const p = generateNextAmericanoMatch(sessionPlayers, matches, {
          excludeSignatures: excluded,
          rng: () => 0.3,
        })!;
        excluded.push(p.signature);
      }
      // Without relaxed reshuffle fallback on auto-mix rounds, signatures wrap at <= 21!
      expect(new Set(excluded).size).toBe(25);
    });

    it("maintains fairness invariants across 4, 5, 6, 7, 8, 9, 10, and 12 players over 12 rounds (and 16/21/24/32 target points)", () => {
      const playerCounts = [4, 5, 6, 7, 8, 9, 10, 12];
      const targets = [16, 21, 24, 32];

      for (const n of playerCounts) {
        const targetPoints = targets[n % targets.length];
        const { sessionPlayers } = makePlayers(n);
        const matches: Match[] = [];
        const playCount = new Map<string, number>(
          sessionPlayers.map((sp) => [sp.player_id, 0])
        );
        const streak = new Map<string, number>(
          sessionPlayers.map((sp) => [sp.player_id, 0])
        );
        let maxStreakSeen = 0;

        for (let round = 1; round <= 12; round++) {
          const seedKey = `stress-${n}:${round}`;
          const preview = getNextUpPreview(sessionPlayers, matches, {
            seedKey,
            targetPoints,
          })!;
          const proposed = generateNextAmericanoMatch(sessionPlayers, matches, {
            seedKey,
            targetPoints,
          })!;

          expect(preview).not.toBeNull();
          expect(proposed).not.toBeNull();

          const four = [...proposed.teamA, ...proposed.teamB];
          expect(new Set(four).size).toBe(4);
          // Preview and actual start must agree on the exact 4 players when sharing seedKey
          expect(preview.nextPlayers.map((p) => p.playerId).sort()).toEqual(
            [...four].sort()
          );

          const playedSet = new Set(four);
          for (const sp of sessionPlayers) {
            if (playedSet.has(sp.player_id)) {
              playCount.set(sp.player_id, (playCount.get(sp.player_id) ?? 0) + 1);
              const nextStreak = (streak.get(sp.player_id) ?? 0) + 1;
              streak.set(sp.player_id, nextStreak);
              if (nextStreak > maxStreakSeen) maxStreakSeen = nextStreak;
            } else {
              streak.set(sp.player_id, 0);
            }
          }

          const scoreA = Math.ceil(targetPoints / 2);
          const scoreB = targetPoints - scoreA;
          matches.push({
            id: `s-${n}-r${round}`,
            session_id: `stress-${n}`,
            round_number: round,
            court_number: 1,
            team_a_p1: proposed.teamA[0],
            team_a_p2: proposed.teamA[1],
            team_b_p1: proposed.teamB[0],
            team_b_p2: proposed.teamB[1],
            score_a: scoreA,
            score_b: scoreB,
            status: "completed",
            created_at: "",
            completed_at: "",
          });
        }

        const counts = Array.from(playCount.values());
        const spread = Math.max(...counts) - Math.min(...counts);
        expect(spread).toBeLessThanOrEqual(1);
        if (n >= 6) {
          expect(maxStreakSeen).toBeLessThanOrEqual(2);
        }
      }
    });
  });
});

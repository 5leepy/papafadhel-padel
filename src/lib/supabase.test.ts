import { describe, expect, it } from "vitest";
import { computePriorSkillFromAllTime, mapRpcError } from "./supabase";
import type { Match } from "./types";

describe("mapRpcError", () => {
  it("maps INVALID_SCORE without hardcoding 21 points", () => {
    const msg = mapRpcError("INVALID_SCORE");
    expect(msg).not.toContain("21");
    expect(msg.toLowerCase()).toContain("skor tidak valid");
  });

  it("maps known RPC error codes to user-friendly Indonesian messages", () => {
    expect(mapRpcError("INVALID_PIN")).toContain("PIN salah");
    expect(mapRpcError("INVALID_ADMIN_PIN")).toContain("Master PIN Admin salah");
    expect(mapRpcError("SESSION_LOCKED")).toContain("terkunci");
    expect(mapRpcError("TOO_MANY_ATTEMPTS")).toContain("Terlalu banyak");
    expect(mapRpcError("ACTIVE_MATCH_EXISTS")).toContain("Ronde aktif");
    expect(mapRpcError("TITLE_REQUIRED")).toBe("Nama sesi tidak boleh kosong.");
    expect(mapRpcError("TITLE_TOO_LONG")).toBe("Nama sesi maksimal 80 karakter.");
  });

  it("returns generic fallback when message is undefined", () => {
    expect(mapRpcError(undefined)).toContain("Terjadi kesalahan");
  });
});

describe("computePriorSkillFromAllTime", () => {
  it("excludes current session completed matches from prior avg & match counts", () => {
    const allTimeRows = [
      // p1: 5 total matches (4 past avg 10.0 = 40 pts + 1 today 18 pts = 58 pts)
      { player_id: "p1", matches_played: 5, total_points: 58, avg_points: 11.6 },
      // p2: 1 total match (only today 18 pts -> 0 past matches, must be excluded from prior!)
      { player_id: "p2", matches_played: 1, total_points: 18, avg_points: 18 },
      // p3: 2 past matches, didn't play today (avg 12.5)
      { player_id: "p3", matches_played: 2, total_points: 25, avg_points: 12.5 },
    ];
    const currentSessionMatches: Match[] = [
      {
        id: "m1",
        session_id: "s-now",
        round_number: 1,
        court_number: 1,
        team_a_p1: "p1",
        team_a_p2: "p2",
        team_b_p1: "p4",
        team_b_p2: "p5",
        score_a: 18,
        score_b: 3,
        status: "completed",
        created_at: "",
        completed_at: "",
      },
      // playing match should NOT be subtracted
      {
        id: "m2",
        session_id: "s-now",
        round_number: 2,
        court_number: 1,
        team_a_p1: "p1",
        team_a_p2: "p3",
        team_b_p1: "p4",
        team_b_p2: "p5",
        score_a: 5,
        score_b: 4,
        status: "playing",
        created_at: "",
        completed_at: null,
      },
    ];

    const { playerPriorAvg, playerPriorMatches } = computePriorSkillFromAllTime(
      allTimeRows,
      currentSessionMatches
    );

    expect(playerPriorAvg["p1"]).toBeCloseTo(10.0, 5);
    expect(playerPriorMatches["p1"]).toBe(4);
    expect(playerPriorAvg["p2"]).toBeUndefined();
    expect(playerPriorMatches["p2"]).toBeUndefined();
    expect(playerPriorAvg["p3"]).toBeCloseTo(12.5, 5);
    expect(playerPriorMatches["p3"]).toBe(2);
  });
});

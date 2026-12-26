import { describe, expect, it } from "vitest";
import { formatWhatsAppRecap } from "./whatsapp";
import type { Session } from "./types";

function makeSession(playedAt: string): Session {
  return {
    id: "s1",
    code: "abc123",
    title: "Mabar Malam",
    mode: "americano",
    target_points: 21,
    courts_count: 1,
    status: "completed",
    played_at: playedAt,
    completed_at: playedAt,
    created_at: playedAt,
  };
}

describe("formatWhatsAppRecap", () => {
  it("uses Asia/Jakarta (WIB) date even across UTC midnight boundary", () => {
    const recap = formatWhatsAppRecap({
      session: makeSession("2026-12-04T18:30:00Z"),
      standings: [],
      matches: [],
      minMatchesForMvp: 2,
    });
    expect(recap).toContain("Sabtu");
    expect(recap).toContain("5");
  });

  it("does not throw when played_at is invalid", () => {
    const recap = formatWhatsAppRecap({
      session: makeSession("invalid-date"),
      standings: [],
      matches: [],
      minMatchesForMvp: 2,
    });
    expect(recap).toContain("📅 -");
  });

  it("displays Mexicano mode label and includes draws when draws > 0", () => {
    const recap = formatWhatsAppRecap({
      session: { ...makeSession("2026-12-04T12:00:00Z"), mode: "mexicano", target_points: 20 },
      standings: [
        {
          playerId: "p1",
          name: "Fadhel",
          avatarColor: "#D4FF00",
          status: "active",
          matchesPlayed: 2,
          wins: 1,
          draws: 1,
          losses: 0,
          pointsFor: 22,
          pointsAgainst: 18,
          pointDiff: 4,
          avgPoints: 11,
          winRate: 50,
          isMvpEligible: true,
          isMvp: true,
        },
      ],
      matches: [],
      minMatchesForMvp: 2,
    });
    expect(recap).toContain("Mexicano 20 Poin");
    expect(recap).toContain("1W-1D-0L");
  });
});

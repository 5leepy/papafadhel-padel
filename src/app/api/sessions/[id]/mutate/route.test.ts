import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getSessionPinFromCookieMock,
  revokeSessionCookieMock,
  rpcAddSessionPlayerMock,
  rpcCreateMatchMock,
  rpcDeleteMatchMock,
  rpcSetSessionPlayerStatusMock,
  rpcSetSessionStatusMock,
  rpcUpdateMatchLineupMock,
  rpcUpdateMatchScoreMock,
  verifyMatchBelongsToSessionMock,
} = vi.hoisted(() => ({
  getSessionPinFromCookieMock: vi.fn(),
  revokeSessionCookieMock: vi.fn(),
  rpcAddSessionPlayerMock: vi.fn(),
  rpcCreateMatchMock: vi.fn(),
  rpcDeleteMatchMock: vi.fn(),
  rpcSetSessionPlayerStatusMock: vi.fn(),
  rpcSetSessionStatusMock: vi.fn(),
  rpcUpdateMatchLineupMock: vi.fn(),
  rpcUpdateMatchScoreMock: vi.fn(),
  verifyMatchBelongsToSessionMock: vi.fn(),
}));

vi.mock("@/lib/server-auth", () => ({
  getSessionPinFromCookie: getSessionPinFromCookieMock,
  revokeSessionCookie: revokeSessionCookieMock,
}));

vi.mock("@/lib/supabase", () => ({
  rpcAddSessionPlayer: rpcAddSessionPlayerMock,
  rpcCreateMatch: rpcCreateMatchMock,
  rpcDeleteMatch: rpcDeleteMatchMock,
  rpcSetSessionPlayerStatus: rpcSetSessionPlayerStatusMock,
  rpcSetSessionStatus: rpcSetSessionStatusMock,
  rpcUpdateMatchLineup: rpcUpdateMatchLineupMock,
  rpcUpdateMatchScore: rpcUpdateMatchScoreMock,
  verifyMatchBelongsToSession: verifyMatchBelongsToSessionMock,
}));

import { POST } from "./route";

function makeReq(body: unknown) {
  return new Request("http://localhost/api/sessions/sess-1/mutate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/sessions/[id]/mutate validation & cross-session guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSessionPinFromCookieMock.mockResolvedValue("1234");
    verifyMatchBelongsToSessionMock.mockResolvedValue(true);
  });

  it("rejects negative or non-integer scores without calling rpcUpdateMatchScore", async () => {
    const res = await POST(
      makeReq({
        action: "update_match_score",
        matchId: "m1",
        scoreA: -1,
        scoreB: 10.5,
      }),
      { params: Promise.resolve({ id: "sess-1" }) }
    );

    expect(res.status).toBe(400);
    expect(rpcUpdateMatchScoreMock).not.toHaveBeenCalled();
  });

  it("rejects duplicate player IDs on create_match without calling rpcCreateMatch", async () => {
    const res = await POST(
      makeReq({
        action: "create_match",
        roundNumber: 1,
        teamA: ["p1", "p1"],
        teamB: ["p3", "p4"],
      }),
      { params: Promise.resolve({ id: "sess-1" }) }
    );

    expect(res.status).toBe(400);
    expect(rpcCreateMatchMock).not.toHaveBeenCalled();
  });

  it("rejects update_match_score when matchId does not belong to sessionId", async () => {
    verifyMatchBelongsToSessionMock.mockResolvedValue(false);

    const res = await POST(
      makeReq({
        action: "update_match_score",
        matchId: "m-other-session",
        scoreA: 11,
        scoreB: 10,
      }),
      { params: Promise.resolve({ id: "sess-1" }) }
    );

    expect(res.status).toBe(403);
    expect(verifyMatchBelongsToSessionMock).toHaveBeenCalledWith(
      "m-other-session",
      "sess-1"
    );
    expect(rpcUpdateMatchScoreMock).not.toHaveBeenCalled();
  });
});

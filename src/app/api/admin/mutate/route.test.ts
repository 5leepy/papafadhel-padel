import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getAdminPinFromCookieMock,
  grantAdminCookieMock,
  revokeAdminCookieMock,
  getSessionPinFromCookieMock,
  grantSessionCookieMock,
  rpcAdminRenameSessionMock,
  rpcAdminCloseSessionMock,
  rpcAdminReopenSessionMock,
  rpcAdminResetSessionPinMock,
  rpcDeleteSessionMock,
  rpcDeleteUnusedPlayerMock,
  rpcRenameOrMergePlayerMock,
  rpcUpdateAdminPinMock,
  rateLimiterCheckMock,
  rateLimiterRecordFailureMock,
  rateLimiterResetMock,
} = vi.hoisted(() => ({
  getAdminPinFromCookieMock: vi.fn(),
  grantAdminCookieMock: vi.fn(),
  revokeAdminCookieMock: vi.fn(),
  getSessionPinFromCookieMock: vi.fn(),
  grantSessionCookieMock: vi.fn(),
  rpcAdminRenameSessionMock: vi.fn(),
  rpcAdminCloseSessionMock: vi.fn(),
  rpcAdminReopenSessionMock: vi.fn(),
  rpcAdminResetSessionPinMock: vi.fn(),
  rpcDeleteSessionMock: vi.fn(),
  rpcDeleteUnusedPlayerMock: vi.fn(),
  rpcRenameOrMergePlayerMock: vi.fn(),
  rpcUpdateAdminPinMock: vi.fn(),
  rateLimiterCheckMock: vi.fn(),
  rateLimiterRecordFailureMock: vi.fn(),
  rateLimiterResetMock: vi.fn(),
}));

vi.mock("@/lib/server-auth", () => ({
  getAdminPinFromCookie: getAdminPinFromCookieMock,
  grantAdminCookie: grantAdminCookieMock,
  revokeAdminCookie: revokeAdminCookieMock,
  getSessionPinFromCookie: getSessionPinFromCookieMock,
  grantSessionCookie: grantSessionCookieMock,
}));

vi.mock("@/lib/supabase", () => ({
  rpcAdminRenameSession: rpcAdminRenameSessionMock,
  rpcAdminCloseSession: rpcAdminCloseSessionMock,
  rpcAdminReopenSession: rpcAdminReopenSessionMock,
  rpcAdminResetSessionPin: rpcAdminResetSessionPinMock,
  rpcDeleteSession: rpcDeleteSessionMock,
  rpcDeleteUnusedPlayer: rpcDeleteUnusedPlayerMock,
  rpcRenameOrMergePlayer: rpcRenameOrMergePlayerMock,
  rpcUpdateAdminPin: rpcUpdateAdminPinMock,
}));

vi.mock("@/lib/rate-limit", () => ({
  getClientIp: vi.fn(() => "127.0.0.1"),
  pinRateLimiter: {
    check: rateLimiterCheckMock,
    recordFailure: rateLimiterRecordFailureMock,
    reset: rateLimiterResetMock,
  },
}));

import { POST } from "./route";

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/admin/mutate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/mutate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rateLimiterCheckMock.mockReturnValue({ allowed: true, retryAfterMs: 0 });
    getAdminPinFromCookieMock.mockResolvedValue("9999");
  });

  it("rejects blank/whitespace title on admin_rename_session with HTTP 400 without calling rpcAdminRenameSession", async () => {
    const res = await POST(
      makeRequest({
        action: "admin_rename_session",
        sessionId: "sess-1",
        newTitle: "   ",
      })
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      error: "Nama sesi tidak boleh kosong.",
    });
    expect(rpcAdminRenameSessionMock).not.toHaveBeenCalled();
  });

  it("rejects title > 80 chars on admin_rename_session with HTTP 400 without calling rpcAdminRenameSession", async () => {
    const res = await POST(
      makeRequest({
        action: "admin_rename_session",
        sessionId: "sess-1",
        newTitle: "A".repeat(81),
      })
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      error: "Nama sesi maksimal 80 karakter.",
    });
    expect(rpcAdminRenameSessionMock).not.toHaveBeenCalled();
  });

  it("trims title, calls rpcAdminRenameSession, and returns 200 { ok: true }", async () => {
    rpcAdminRenameSessionMock.mockResolvedValue(undefined);

    const res = await POST(
      makeRequest({
        action: "admin_rename_session",
        sessionId: "sess-1",
        newTitle: "  Padel Jumat Malam  ",
      })
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(rpcAdminRenameSessionMock).toHaveBeenCalledWith(
      "sess-1",
      "9999",
      "Padel Jumat Malam"
    );
    expect(rateLimiterResetMock).toHaveBeenCalledWith("admin:127.0.0.1");
  });

  it("calls rpcAdminCloseSession and returns 200 { ok: true }", async () => {
    rpcAdminCloseSessionMock.mockResolvedValue(undefined);

    const res = await POST(
      makeRequest({
        action: "admin_close_session",
        sessionId: "sess-1",
      })
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(rpcAdminCloseSessionMock).toHaveBeenCalledWith("sess-1", "9999");
    expect(rateLimiterResetMock).toHaveBeenCalledWith("admin:127.0.0.1");
  });

  it("syncs session cookie on admin_reset_session_pin when getSessionPinFromCookie is truthy", async () => {
    rpcAdminResetSessionPinMock.mockResolvedValue(undefined);
    getSessionPinFromCookieMock.mockResolvedValue("1234");
    grantSessionCookieMock.mockResolvedValue(undefined);

    const res = await POST(
      makeRequest({
        action: "admin_reset_session_pin",
        sessionId: "sess-1",
        newPin: " 5678 ",
      })
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(rpcAdminResetSessionPinMock).toHaveBeenCalledWith(
      "sess-1",
      "9999",
      "5678"
    );
    expect(getSessionPinFromCookieMock).toHaveBeenCalledWith("sess-1");
    expect(grantSessionCookieMock).toHaveBeenCalledWith("sess-1", "5678");
  });

  it("skips session cookie sync on admin_reset_session_pin when getSessionPinFromCookie is null", async () => {
    rpcAdminResetSessionPinMock.mockResolvedValue(undefined);
    getSessionPinFromCookieMock.mockResolvedValue(null);

    const res = await POST(
      makeRequest({
        action: "admin_reset_session_pin",
        sessionId: "sess-1",
        newPin: "5678",
      })
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(getSessionPinFromCookieMock).toHaveBeenCalledWith("sess-1");
    expect(grantSessionCookieMock).not.toHaveBeenCalled();
  });

  it("syncs admin cookie on update_admin_pin when getAdminPinFromCookie is truthy", async () => {
    rpcUpdateAdminPinMock.mockResolvedValue(undefined);
    grantAdminCookieMock.mockResolvedValue(undefined);

    const res = await POST(
      makeRequest({
        action: "update_admin_pin",
        newPin: " 7788 ",
      })
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(rpcUpdateAdminPinMock).toHaveBeenCalledWith("9999", "7788");
    expect(grantAdminCookieMock).toHaveBeenCalledWith("7788");
  });

  it("returns 401 with ADMIN_AUTH_REQUIRED and revokes cookie when Master PIN is wrong", async () => {
    rpcAdminCloseSessionMock.mockRejectedValue(
      new Error("Master PIN Admin salah.")
    );
    revokeAdminCookieMock.mockResolvedValue(undefined);

    const res = await POST(
      makeRequest({
        action: "admin_close_session",
        sessionId: "sess-1",
      })
    );

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({
      error: "Master PIN Admin salah.",
      code: "ADMIN_AUTH_REQUIRED",
    });
    expect(revokeAdminCookieMock).toHaveBeenCalledTimes(1);
  });

  it("rejects non-4-digit newPin on admin_reset_session_pin with HTTP 400", async () => {
    const res = await POST(
      makeRequest({
        action: "admin_reset_session_pin",
        sessionId: "sess-1",
        newPin: "12ab",
      })
    );

    expect(res.status).toBe(400);
    expect(rpcAdminResetSessionPinMock).not.toHaveBeenCalled();
  });

  it("rejects blank newName on rename_or_merge_player with HTTP 400", async () => {
    const res = await POST(
      makeRequest({
        action: "rename_or_merge_player",
        playerId: "p1",
        newName: "   ",
      })
    );

    expect(res.status).toBe(400);
    expect(rpcRenameOrMergePlayerMock).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getSessionPinFromCookieMock,
  grantSessionCookieMock,
  revokeSessionCookieMock,
  rpcVerifySessionPinMock,
} = vi.hoisted(() => ({
  getSessionPinFromCookieMock: vi.fn(),
  grantSessionCookieMock: vi.fn(),
  revokeSessionCookieMock: vi.fn(),
  rpcVerifySessionPinMock: vi.fn(),
}));

vi.mock("@/lib/server-auth", () => ({
  getSessionPinFromCookie: getSessionPinFromCookieMock,
  grantSessionCookie: grantSessionCookieMock,
  revokeSessionCookie: revokeSessionCookieMock,
}));

vi.mock("@/lib/supabase", () => ({
  rpcVerifySessionPin: rpcVerifySessionPinMock,
}));

vi.mock("@/lib/rate-limit", () => ({
  getClientIp: vi.fn(),
  pinRateLimiter: {
    check: vi.fn(),
    recordFailure: vi.fn(),
    reset: vi.fn(),
  },
}));

import { GET } from "./route";

describe("GET /api/sessions/[id]/auth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns { unlocked: false, pin: null } without calling rpcVerifySessionPin when cookie has no PIN", async () => {
    getSessionPinFromCookieMock.mockResolvedValue(null);

    const res = await GET(new Request("http://localhost/api/sessions/sess-1/auth"), {
      params: Promise.resolve({ id: "sess-1" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ unlocked: false, pin: null });
    expect(getSessionPinFromCookieMock).toHaveBeenCalledWith("sess-1");
    expect(rpcVerifySessionPinMock).not.toHaveBeenCalled();
    expect(revokeSessionCookieMock).not.toHaveBeenCalled();
  });

  it('returns { unlocked: true, pin: "4821" } when cookie has PIN "4821" and rpcVerifySessionPin returns true', async () => {
    getSessionPinFromCookieMock.mockResolvedValue("4821");
    rpcVerifySessionPinMock.mockResolvedValue(true);

    const res = await GET(new Request("http://localhost/api/sessions/sess-1/auth"), {
      params: Promise.resolve({ id: "sess-1" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ unlocked: true, pin: "4821" });
    expect(rpcVerifySessionPinMock).toHaveBeenCalledWith("sess-1", "4821");
    expect(revokeSessionCookieMock).not.toHaveBeenCalled();
  });

  it("revokes stale cookie and returns { unlocked: false, pin: null } when rpcVerifySessionPin returns false", async () => {
    getSessionPinFromCookieMock.mockResolvedValue("1111");
    rpcVerifySessionPinMock.mockResolvedValue(false);
    revokeSessionCookieMock.mockResolvedValue(undefined);

    const res = await GET(new Request("http://localhost/api/sessions/sess-1/auth"), {
      params: Promise.resolve({ id: "sess-1" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ unlocked: false, pin: null });
    expect(rpcVerifySessionPinMock).toHaveBeenCalledWith("sess-1", "1111");
    expect(revokeSessionCookieMock).toHaveBeenCalledWith("sess-1");
  });
});

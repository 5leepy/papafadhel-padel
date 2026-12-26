import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getAdminPinFromCookieMock,
  grantAdminCookieMock,
  revokeAdminCookieMock,
  rpcVerifyAdminPinMock,
  rateLimiterCheckMock,
  rateLimiterRecordFailureMock,
  rateLimiterResetMock,
} = vi.hoisted(() => ({
  getAdminPinFromCookieMock: vi.fn(),
  grantAdminCookieMock: vi.fn(),
  revokeAdminCookieMock: vi.fn(),
  rpcVerifyAdminPinMock: vi.fn(),
  rateLimiterCheckMock: vi.fn(),
  rateLimiterRecordFailureMock: vi.fn(),
  rateLimiterResetMock: vi.fn(),
}));

vi.mock("@/lib/server-auth", () => ({
  getAdminPinFromCookie: getAdminPinFromCookieMock,
  grantAdminCookie: grantAdminCookieMock,
  revokeAdminCookie: revokeAdminCookieMock,
}));

vi.mock("@/lib/supabase", () => ({
  rpcVerifyAdminPin: rpcVerifyAdminPinMock,
}));

vi.mock("@/lib/rate-limit", () => ({
  getClientIp: vi.fn(() => "127.0.0.1"),
  pinRateLimiter: {
    check: rateLimiterCheckMock,
    recordFailure: rateLimiterRecordFailureMock,
    reset: rateLimiterResetMock,
  },
}));

import { GET } from "./route";

describe("GET /api/admin/auth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns unlocked: false with no-store when no admin cookie exists", async () => {
    getAdminPinFromCookieMock.mockResolvedValue(null);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    await expect(res.json()).resolves.toEqual({ unlocked: false });
    expect(rpcVerifyAdminPinMock).not.toHaveBeenCalled();
  });

  it("revokes cookie and returns unlocked: false when stored Master PIN is stale", async () => {
    getAdminPinFromCookieMock.mockResolvedValue("1111");
    rpcVerifyAdminPinMock.mockResolvedValue(false);
    revokeAdminCookieMock.mockResolvedValue(undefined);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    await expect(res.json()).resolves.toEqual({ unlocked: false });
    expect(rpcVerifyAdminPinMock).toHaveBeenCalledWith("1111");
    expect(revokeAdminCookieMock).toHaveBeenCalledTimes(1);
  });

  it("returns unlocked: true with Cache-Control: no-store when stored Master PIN is valid", async () => {
    getAdminPinFromCookieMock.mockResolvedValue("9999");
    rpcVerifyAdminPinMock.mockResolvedValue(true);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    await expect(res.json()).resolves.toEqual({ unlocked: true });
    expect(rpcVerifyAdminPinMock).toHaveBeenCalledWith("9999");
  });
});

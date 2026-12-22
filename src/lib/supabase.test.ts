import { describe, expect, it } from "vitest";
import { mapRpcError } from "./supabase";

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

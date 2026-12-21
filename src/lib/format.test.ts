import { describe, expect, it } from "vitest";
import {
  formatDateWib,
  formatPlayerName,
  getInitials,
  mergePlayerNames,
} from "./format";

describe("formatPlayerName", () => {
  it("trims, collapses internal whitespace, and applies title case", () => {
    expect(formatPlayerName("  budi   santoso  ")).toBe("Budi Santoso");
  });

  it("preserves intentional 2-3 letter uppercase initials", () => {
    expect(formatPlayerName("AJ pratama")).toBe("AJ Pratama");
    expect(formatPlayerName("DJ")).toBe("DJ");
  });

  it("returns empty string for whitespace-only input", () => {
    expect(formatPlayerName("   ")).toBe("");
  });
});

describe("formatDateWib", () => {
  it("formats UTC evening timestamps as the next day in Asia/Jakarta (WIB)", () => {
    // 2026-12-04T18:30:00Z == 2026-12-05 01:30 WIB (Sabtu, 5 Des 2026)
    const formatted = formatDateWib("2026-12-04T18:30:00Z", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    expect(formatted).toContain("Sabtu");
    expect(formatted).toContain("5");
    expect(formatted).toContain("2026");
  });

  it("returns fallback dash instead of throwing on invalid date input", () => {
    expect(
      formatDateWib("not-a-valid-date", { day: "numeric", month: "short" })
    ).toBe("-");
  });
});

describe("mergePlayerNames", () => {
  it("normalizes double spaces and deduplicates case-insensitively", () => {
    const result = mergePlayerNames(
      ["Budi Santoso"],
      "budi  santoso, Andi, andi , Raka"
    );
    expect(result).toEqual(["Budi Santoso", "Andi", "Raka"]);
  });

  it("splits newline-separated names and ignores blank entries", () => {
    const result = mergePlayerNames([], "fadhel\n  \n  AJ  \n,");
    expect(result).toEqual(["Fadhel", "AJ"]);
  });
});

describe("getInitials", () => {
  it("returns up to 2 uppercase initials from multi-word names", () => {
    expect(getInitials("Budi Santoso Pratama")).toBe("BS");
    expect(getInitials("  fadhel  ")).toBe("F");
    expect(getInitials("")).toBe("");
  });
});

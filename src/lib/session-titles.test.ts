import { describe, expect, it } from "vitest";
import {
  generateCreativeSessionTitle,
  getWibTimeSlot,
} from "./session-titles";

describe("getWibTimeSlot", () => {
  it("maps WIB hours to pagi, siang, sore, and malam", () => {
    expect(getWibTimeSlot(new Date("2026-12-22T00:30:00+07:00"))).toBe("malam");
    expect(getWibTimeSlot(new Date("2026-12-22T04:59:00+07:00"))).toBe("malam");
    expect(getWibTimeSlot(new Date("2026-12-22T05:00:00+07:00"))).toBe("pagi");
    expect(getWibTimeSlot(new Date("2026-12-22T07:00:00+07:00"))).toBe("pagi");
    expect(getWibTimeSlot(new Date("2026-12-22T10:59:00+07:00"))).toBe("pagi");
    expect(getWibTimeSlot(new Date("2026-12-22T11:00:00+07:00"))).toBe("siang");
    expect(getWibTimeSlot(new Date("2026-12-22T13:00:00+07:00"))).toBe("siang");
    expect(getWibTimeSlot(new Date("2026-12-22T14:59:00+07:00"))).toBe("siang");
    expect(getWibTimeSlot(new Date("2026-12-22T15:00:00+07:00"))).toBe("sore");
    expect(getWibTimeSlot(new Date("2026-12-22T17:00:00+07:00"))).toBe("sore");
    expect(getWibTimeSlot(new Date("2026-12-22T18:59:00+07:00"))).toBe("sore");
    expect(getWibTimeSlot(new Date("2026-12-22T19:00:00+07:00"))).toBe("malam");
    expect(getWibTimeSlot(new Date("2026-12-22T20:30:00+07:00"))).toBe("malam");
  });
});

describe("generateCreativeSessionTitle", () => {
  it("returns non-empty creative title across all 24 WIB hours on 2026-12-22", () => {
    for (let hour = 0; hour < 24; hour++) {
      const hh = String(hour).padStart(2, "0");
      const date = new Date(`2026-12-22T${hh}:15:00+07:00`);
      const title = generateCreativeSessionTitle({
        date,
        random: () => (hour % 5) / 5,
      });

      expect(title.trim().length).toBeGreaterThan(4);
      expect(title).not.toBe("Mabar Selasa");
    }
  });

  it("never returns previousTitle when shuffling even with constant random", () => {
    const date = new Date("2026-12-22T17:00:00+07:00");
    const first = generateCreativeSessionTitle({ date, random: () => 0 });
    const second = generateCreativeSessionTitle({
      date,
      previousTitle: first,
      random: () => 0,
    });

    expect(second).not.toBe(first);
    expect(second.trim().length).toBeGreaterThan(4);
  });

  it("safely handles invalid Date and NaN random output", () => {
    const title = generateCreativeSessionTitle({
      date: new Date("invalid"),
      random: () => Number.NaN,
    });
    expect(typeof title).toBe("string");
    expect(title.trim().length).toBeGreaterThan(4);
  });
});

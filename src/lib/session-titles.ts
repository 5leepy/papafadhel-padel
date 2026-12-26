import { formatDateWib } from "./format";

export type TimeOfDaySlot = "pagi" | "siang" | "sore" | "malam";

const WIB_HOUR_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Jakarta",
  hour: "numeric",
  hour12: false,
});

const SLOT_LABELS: Record<TimeOfDaySlot, string> = {
  pagi: "Pagi",
  siang: "Siang",
  sore: "Sore",
  malam: "Malam",
};

/**
 * Maps a Date into a WIB (Asia/Jakarta) time-of-day slot:
 * - pagi: 05:00 - 10:59
 * - siang: 11:00 - 14:59
 * - sore: 15:00 - 18:59
 * - malam: 19:00 - 04:59
 */
export function getWibTimeSlot(date: Date = new Date()): TimeOfDaySlot {
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const rawHour = Number(WIB_HOUR_FORMATTER.format(safeDate));
  const hour = Number.isNaN(rawHour) ? 0 : rawHour % 24;

  if (hour >= 5 && hour <= 10) return "pagi";
  if (hour >= 11 && hour <= 14) return "siang";
  if (hour >= 15 && hour <= 18) return "sore";
  return "malam";
}

function getSlotCandidates(slot: TimeOfDaySlot, day: string): string[] {
  const slotLabel = SLOT_LABELS[slot];

  switch (slot) {
    case "pagi":
      return [
        `Morning Smash ${day}`,
        "Kopi & Volley Pagi",
        `Padel Pagi ${day}`,
        `Sarapan Lob ${day}`,
        `Warm-Up ${day} Pagi`,
        `Smash & Canda ${slotLabel}`,
      ];
    case "siang":
      return [
        `Midday Rally ${day}`,
        `Padel Siang ${day}`,
        "Lunch Break Smash",
        `Cari Keringat ${day}`,
        `Istirahat Main ${day}`,
        `Smash & Canda ${slotLabel}`,
      ];
    case "sore":
      return [
        `Sunset Rally ${day}`,
        "After Office Smash",
        `Golden Hour ${day}`,
        `Vibora Sore ${day}`,
        `Padel Sore ${day}`,
        `Smash & Canda ${slotLabel}`,
      ];
    case "malam":
      return [
        `Bandeja Malam ${day}`,
        `Night Court ${day}`,
        `Lampu Sorot ${day}`,
        `Cari Keringat ${day}`,
        "Late Night Rally",
        `Smash & Canda ${slotLabel}`,
      ];
  }
}

export interface GenerateSessionTitleOptions {
  date?: Date;
  previousTitle?: string;
  random?: () => number;
}

/**
 * Generates a casual padel session title tailored to the current WIB day and time slot,
 * avoiding `previousTitle` when shuffling.
 */
export function generateCreativeSessionTitle(
  options: GenerateSessionTitleOptions = {}
): string {
  const { date = new Date(), previousTitle, random = Math.random } = options;
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const slot = getWibTimeSlot(safeDate);
  const day = formatDateWib(safeDate, { weekday: "long" });
  const candidates = getSlotCandidates(slot, day);
  const normalizedPrev = previousTitle?.trim();
  const filtered = normalizedPrev
    ? candidates.filter((title) => title !== normalizedPrev)
    : candidates;
  const pool = filtered.length > 0 ? filtered : candidates;

  const rawRandom = random();
  const rawIndex = Number.isFinite(rawRandom)
    ? Math.floor(rawRandom * pool.length)
    : 0;
  const index = Math.min(pool.length - 1, Math.max(0, rawIndex));
  return pool[index];
}

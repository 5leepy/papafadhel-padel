/**
 * Smart Title Case for player names:
 * - Trims & collapses repeated whitespace
 * - Capitalizes first letter of each word ("fadhel" -> "Fadhel", "budi santoso" -> "Budi Santoso")
 * - Preserves intentional 2-3 letter ALL-CAPS initials ("AJ", "DJ")
 */
export function formatPlayerName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "";

  return cleaned
    .split(" ")
    .map((word) => {
      if (word.length >= 2 && word.length <= 3 && /^[A-Z]+$/.test(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

/**
 * Formats a date in Indonesian locale locked to WIB (Asia/Jakarta)
 * to prevent SSR (UTC) vs browser hydration mismatches.
 */
export function formatDateWib(
  input: string | number | Date,
  options: Intl.DateTimeFormatOptions
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    ...options,
  }).format(date);
}

/**
 * Splits raw comma/newline-separated player input, normalizes names with
 * formatPlayerName, and appends only case-insensitively unique entries.
 */
export function mergePlayerNames(existing: string[], rawInput: string): string[] {
  const parts = rawInput
    .split(/[\n,]+/)
    .map((s) => formatPlayerName(s))
    .filter(Boolean);
  if (parts.length === 0) return existing;

  const existingLower = new Set(existing.map((n) => n.toLowerCase()));
  const next = [...existing];
  for (const part of parts) {
    if (!existingLower.has(part.toLowerCase())) {
      next.push(part);
      existingLower.add(part.toLowerCase());
    }
  }
  return next;
}

/**
 * Extracts up to 2 uppercase initials from a player name.
 */
export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

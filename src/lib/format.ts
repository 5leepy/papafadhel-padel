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

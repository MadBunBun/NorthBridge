// TS twin of extractChipsetCode() in scripts/scrape/ontology.mjs - kept in
// sync by hand, same reasoning as matchName.ts. Update both if the pattern
// ever changes.
//
// Extracts a chipset-code-shaped token from a motherboard's catalog name,
// e.g. "ASUS TUF GAMING B650-PLUS WIFI" -> "B650". Matches AMD's [A/B/X]6x0
// convention and Intel's [B/H/Z]xx0 convention.
export function extractChipsetCode(pcpartName: string): string | null {
  const match = pcpartName.toUpperCase().match(/\b([ABX]6[0-9]0E?|[BHZ][0-9]{2}0)\b/);
  return match ? match[1] : null;
}

// TS twin of extractChipsetCode() in scripts/scrape/ontology.mjs - kept in
// sync by hand, same reasoning as matchName.ts. Update both if the pattern
// ever changes.
//
// Extracts a chipset-code-shaped token from a motherboard's catalog name,
// e.g. "ASUS TUF GAMING B650-PLUS WIFI" -> "B650". [ABHQWXZ] + 3 digits +
// optional trailing A/E covers every code this pipeline knows about (all 4
// socket families). The trailing lookahead (rather than a plain \b)
// tolerates one glued form-factor letter - M (Micro-ATX) or I (Mini-ITX) -
// directly after the code with no separator, e.g. "B650M-AYW", "A520M/AC"
// - see ontology.mjs's copy for the full rationale (confirmed against the
// real distributor price list, including a fix for AM4's "A520" which an
// earlier narrower pattern missed entirely).
export function extractChipsetCode(pcpartName: string): string | null {
  const match = pcpartName.toUpperCase().match(/\b([ABHQWXZ][0-9]{3}[AE]?)(?=[MI]?(?:[^A-Z0-9]|$))/);
  return match ? match[1] : null;
}

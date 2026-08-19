// TS twin of extractChipsetCode()/extractCpuSocket() in
// scripts/scrape/ontology.mjs - kept in sync by hand, same reasoning as
// matchName.ts. Update both if either pattern ever changes.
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

// Derives a CPU's socket straight from its model number, no external source
// needed - unlike chipset codes (which vary per motherboard SKU), CPU socket
// is fully determined by generation. Scoped to only the 4 socket families
// the ontology tracks (AM5/AM4/LGA1700/LGA1200); anything else (Threadripper,
// Xeon, Core Ultra/LGA1851, pre-10th-gen Intel) returns null rather than
// guessing - see ontology.mjs's copy for the full rationale.
export function extractCpuSocket(pcpartName: string): string | null {
  const upper = pcpartName.toUpperCase();
  if (upper.includes('THREADRIPPER') || upper.includes('ULTRA') || upper.includes('XEON')) return null;

  const amd = upper.match(/RYZEN\s*[3579]?\s*(\d)\d{3}[A-Z]*/);
  if (amd) {
    const gen = amd[1];
    if ('12345'.includes(gen)) return 'AM4';
    if ('789'.includes(gen)) return 'AM5';
    return null;
  }

  const intel = upper.match(/\bI[3579][\s-]?(\d{4,5})[A-Z]*\b/);
  if (intel) {
    const digits = intel[1];
    const gen = digits.length === 5 ? Number(digits.slice(0, 2)) : Number(digits.slice(0, 1));
    if (gen === 10 || gen === 11) return 'LGA1200';
    if (gen === 12 || gen === 13 || gen === 14) return 'LGA1700';
    return null;
  }

  return null;
}

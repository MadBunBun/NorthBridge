// TS twin of scripts/scrape/matchName.mjs - kept in sync by hand since Node
// ESM scripts can't import TypeScript and this ~20-line matcher isn't worth
// a build step to share. Update both if the heuristic ever changes.
//
// Fuzzy-matches a clean external product name (e.g. nanoreview's "Ryzen 9
// 9950X") against a noisier distributor catalog name (e.g. "AMD Ryzen 9
// 9950X BOX Processor") without needing exact string equality. Favors
// precision over recall: an ambiguous or missing match should be skipped by
// the caller, never guessed.

// 'core'/'geforce'/'radeon' are pure brand-family words nanoreview includes
// but this distributor's catalog often omits entirely (e.g. "Intel I5 7500"
// vs nanoreview's "Core i5 7500", "MSI GT-710" vs "GeForce GT 710") -
// stripping them from both sides avoids failing a match over branding text
// that carries no distinguishing model information, same as box/tray/oem.
const STOP_WORDS = new Set([
  'box', 'tray', 'oem', 'processor', 'graphics', 'card', 'desktop', 'gpu', 'cpu',
  'core', 'geforce', 'radeon',
]);

export function normalizeTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    // Splits a glued multi-letter brand prefix off the digits that follow it
    // (e.g. "rtx3050" -> "rtx 3050", "gt730" -> "gt 730") - confirmed
    // against the real distributor catalog: it writes GPU model numbers
    // with no space ("RTX3050") where nanoreview always spaces them
    // ("RTX 3050"), which otherwise makes the two sides' token sets
    // unmatchable. Deliberately ONE-DIRECTIONAL and requires 2+ letters:
    // an earlier version also split trailing single-letter suffixes
    // (digit->letter, e.g. "14900k" -> "14900 k") and that broke a
    // previously-correct match - "Core i9-14900K" became ambiguous against
    // "Core i9 14900" (non-K) once "k" was a separate, droppable token.
    // Requiring 2+ letters also keeps single-letter prefixes like "i9"
    // glued (not split into "i"+"9"), avoiding the same class of bug there.
    .replace(/([a-z]{2,})(\d)/g, '$1 $2')
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t));
}

// True if every token of `referenceName` (the clean, external name) also
// appears in `candidateName` (the noisier catalog name) - a subset match,
// not a fuzzy/edit-distance one, so it stays conservative.
export function isNameMatch(referenceName: string, candidateName: string): boolean {
  const refTokens = normalizeTokens(referenceName);
  if (refTokens.length === 0) return false;
  const candTokens = new Set(normalizeTokens(candidateName));
  return refTokens.every((t) => candTokens.has(t));
}

// Finds all candidates a reference name matches. Callers should only act on
// the result when exactly one match comes back - zero means no match found,
// more than one means the reference name is ambiguous against this catalog
// and should be skipped rather than guessed.
export function findMatches<T>(referenceName: string, candidates: T[], getName: (c: T) => string): T[] {
  return candidates.filter((c) => isNameMatch(referenceName, getName(c)));
}

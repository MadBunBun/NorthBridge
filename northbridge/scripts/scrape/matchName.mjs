// Fuzzy-matches a clean external product name (e.g. nanoreview's "Ryzen 9
// 9950X") against a noisier distributor catalog name (e.g. "AMD Ryzen 9
// 9950X BOX Processor") without needing exact string equality.
//
// Favors precision over recall throughout this scrape pipeline: an
// ambiguous or missing match is skipped and logged, never guessed, because
// writing a wrong benchmark score/spec to a real product is worse than
// leaving it blank for another week.

const STOP_WORDS = new Set([
  'box', 'tray', 'oem', 'processor', 'graphics', 'card', 'desktop', 'gpu', 'cpu',
]);

export function normalizeTokens(name) {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t));
}

// True if every token of `referenceName` (the clean, external name) also
// appears in `candidateName` (the noisier catalog name) - a subset match,
// not a fuzzy/edit-distance one, so it stays conservative.
export function isNameMatch(referenceName, candidateName) {
  const refTokens = normalizeTokens(referenceName);
  if (refTokens.length === 0) return false;
  const candTokens = new Set(normalizeTokens(candidateName));
  return refTokens.every((t) => candTokens.has(t));
}

// Finds all catalog rows a reference name matches. Callers should only act
// on the result when exactly one match comes back - zero means no match
// found, more than one means the reference name is ambiguous against this
// catalog and should be skipped rather than guessed.
export function findMatches(referenceName, candidates, getName) {
  return candidates.filter((c) => isNameMatch(referenceName, getName(c)));
}

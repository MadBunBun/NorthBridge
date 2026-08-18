// Shared parser for nb_pcparts.pcpart_specs (a plain text column holding a
// JSON-serialized { specs, features } envelope - see AdminProducts.tsx's
// rowToProduct and scripts/scrape/ontology.mjs's mergeSpecs, which both
// write/read this same shape). Handles the envelope form, a bare legacy
// specs array, or malformed/null input.
export interface PcPartSpec {
  label: string;
  value: string;
}

export function parsePcpartSpecs(specsJson: string | null): PcPartSpec[] {
  try {
    const parsed = specsJson ? JSON.parse(specsJson) : null;
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.specs)) return parsed.specs;
  } catch {
    // Malformed JSON - fall through to empty.
  }
  return [];
}

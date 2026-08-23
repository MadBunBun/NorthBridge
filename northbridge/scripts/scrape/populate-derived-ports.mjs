// One-off/idempotent backfill: indexes Form Factor, Wattage, and GPU
// Clearance facts that already live in nb_pcparts.pcpart_specs (entered by
// admins via AdminProducts.tsx's CATEGORY_SPEC_FIELDS) into the
// nb_component_ports knowledge graph, so the CSP constraint engine
// (src/shared/compatibility.ts) can query them the same way it already
// queries Socket/Memory Type. Unlike scripts/scrape/ontology.mjs, this does
// NOT discover new facts from an external source - it only re-indexes specs
// that are already present, so it never writes back to pcpart_specs, only
// to nb_component_ports.
//
// Exact-string equality is used for Form Factor, same convention as Memory
// Type today: "ATX" on a motherboard only matches "ATX" in a case's
// comma-separated "Supported Form Factors" list, not "Micro-ATX" or any
// other spelling - admins are expected to use consistent spec values,
// same as the rest of this pipeline.
//
// Run manually after editing specs, or after Phase 1's migration:
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/scrape/populate-derived-ports.mjs

import { supabaseAdmin } from './supabaseAdmin.mjs';

const CATEGORIES = ['Motherboard', 'PSU', 'Case', 'GPU'];

// Mirrors src/shared/pcpartSpecs.ts's parsePcpartSpecs - kept as a plain JS
// twin here since this script runs under plain Node, not through Vite/tsc.
function parsePcpartSpecs(specsJson) {
  try {
    const parsed = specsJson ? JSON.parse(specsJson) : null;
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.specs)) return parsed.specs;
  } catch {
    // Malformed JSON - fall through to empty.
  }
  return [];
}

function firstNumber(value) {
  const match = value?.match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

// Builds the nb_component_ports rows to upsert for one pcpart, given its
// category and a label->value map of its specs. Returns [] if the part's
// category has no derived kinds or the relevant fields are missing/unparsable
// - same "positive-match only, missing = skip" convention as ontology.mjs.
function derivePorts(category, specsByLabel) {
  const entries = [];

  if (category === 'Motherboard' || category === 'PSU') {
    const formFactor = specsByLabel.get('Form Factor')?.trim();
    if (formFactor) {
      entries.push({ kind_name: 'Form Factor', port_value: formFactor, port_numeric_value: null, role: null });
    }
  }

  if (category === 'Case') {
    const supported = specsByLabel.get('Supported Form Factors');
    for (const raw of supported?.split(',') ?? []) {
      const formFactor = raw.trim();
      if (formFactor) {
        entries.push({ kind_name: 'Form Factor', port_value: formFactor, port_numeric_value: null, role: null });
      }
    }

    const maxGpuLength = specsByLabel.get('Max GPU Length (mm)');
    const maxGpuLengthNum = firstNumber(maxGpuLength);
    if (maxGpuLengthNum !== null) {
      entries.push({ kind_name: 'GPU Clearance', port_value: maxGpuLength.trim(), port_numeric_value: maxGpuLengthNum, role: 'supply' });
    }
  }

  if (category === 'PSU') {
    const wattage = specsByLabel.get('Wattage');
    const wattageNum = firstNumber(wattage);
    if (wattageNum !== null) {
      entries.push({ kind_name: 'Wattage', port_value: wattage.trim(), port_numeric_value: wattageNum, role: 'supply' });
    }
  }

  if (category === 'GPU') {
    const length = specsByLabel.get('Length');
    const lengthNum = firstNumber(length);
    if (lengthNum !== null) {
      entries.push({ kind_name: 'GPU Clearance', port_value: length.trim(), port_numeric_value: lengthNum, role: 'demand' });
    }

    // Prefer the explicit "Recommended PSU" field; fall back to TDP (a GPU's
    // own power draw is a reasonable floor for required PSU wattage when the
    // recommendation itself wasn't entered).
    const recommendedPsu = specsByLabel.get('Recommended PSU');
    const tdp = specsByLabel.get('TDP');
    const demandSource = recommendedPsu ?? tdp;
    const demandNum = firstNumber(demandSource);
    if (demandNum !== null) {
      entries.push({ kind_name: 'Wattage', port_value: demandSource.trim(), port_numeric_value: demandNum, role: 'demand' });
    }
  }

  return entries;
}

async function upsertPorts(pcpartId, entries) {
  if (entries.length === 0) return;
  const { error } = await supabaseAdmin.from('nb_component_ports').upsert(
    entries.map((e) => ({ pcpart_id: pcpartId, ...e })),
    { onConflict: 'pcpart_id,kind_name,port_value' }
  );
  if (error) console.error(`[populate-derived-ports] failed to upsert ports for ${pcpartId}:`, error);
}

async function run() {
  const { data: rows, error } = await supabaseAdmin
    .from('nb_pcparts')
    .select('pcpart_id, pcpart_category, pcpart_specs')
    .in('pcpart_category', CATEGORIES);
  if (error) {
    console.error('[populate-derived-ports] failed to load nb_pcparts rows:', error);
    process.exitCode = 1;
    return;
  }

  let updated = 0;
  let skipped = 0;

  for (const row of rows) {
    const specs = parsePcpartSpecs(row.pcpart_specs);
    const specsByLabel = new Map(specs.map((s) => [s.label, s.value]));
    const entries = derivePorts(row.pcpart_category, specsByLabel);
    if (entries.length === 0) {
      skipped += 1;
      continue;
    }
    await upsertPorts(row.pcpart_id, entries);
    updated += 1;
  }

  console.log(`[populate-derived-ports] done - parts with new/refreshed graph edges: ${updated}, skipped (no derivable fields): ${skipped}`);
}

run().catch((err) => {
  console.error('[populate-derived-ports] fatal error:', err);
  process.exitCode = 1;
});

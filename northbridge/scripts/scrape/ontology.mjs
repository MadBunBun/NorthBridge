// Weekly chipset -> socket/memory-type enrichment for nb_pcparts Motherboard
// rows. Fills in Socket/Memory Type entries in pcpart_specs (the app-level
// JSON envelope `{ specs, features }` stored in that text column - same
// convention AdminProducts.tsx uses) for any motherboard whose name contains
// a recognizable chipset code.
//
// Source: Wikipedia socket pages (verified accessible - no bot-blocking
// seen anywhere, unlike topcpu.net/nanoreview.net). Each socket page has a
// chipset comparison table, but that table's *body* is a deeply nested
// rowspan/colspan feature matrix (checked by hand: "Zen 4 support",
// "PCIe 5.0 x16 slot", etc, row by row) that's genuinely fragile to
// auto-parse correctly. What IS simple and robust is the table's *header
// row* - a flat list of chipset codes with no rowspan/colspan at all - so
// this script only scrapes that (which chipset codes exist per socket,
// something that does change over time as new chipsets launch) and pairs it
// with a small static socket -> memory-type fact (which does NOT change
// once a socket has shipped, so hardcoding it here is more reliable than
// trying to scrape it). PCIe generation per chipset is intentionally not
// extracted in this pass - it would require parsing that fragile matrix.
//
// Run locally: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/scrape/ontology.mjs
// (or `npm run scrape:ontology` with those env vars already set).

import * as cheerio from 'cheerio';
import { supabaseAdmin } from './supabaseAdmin.mjs';

const USER_AGENT =
  'NorthBridgeThesisBot/1.0 (+https://github.com/MadBunBun/NorthBridge; educational PC-building thesis project, weekly ontology sync)';

const SOCKET_PAGES = [
  { wikiTitle: 'Socket_AM5', socket: 'AM5', memoryType: 'DDR5' },
  { wikiTitle: 'Socket_AM4', socket: 'AM4', memoryType: 'DDR4' },
  { wikiTitle: 'LGA_1700', socket: 'LGA1700', memoryType: 'DDR4/DDR5 (varies by board)' },
  { wikiTitle: 'LGA_1200', socket: 'LGA1200', memoryType: 'DDR4' },
];

const CHIPSET_CODE_PATTERN = /^[A-Z]\d{3}[A-Z]?$/;

async function fetchChipsetCodes(page) {
  const res = await fetch(`https://en.wikipedia.org/wiki/${page.wikiTitle}`, {
    headers: { 'User-Agent': USER_AGENT },
  });
  if (!res.ok) {
    throw new Error(`Wikipedia ${page.wikiTitle} returned HTTP ${res.status}`);
  }
  const html = await res.text();
  const $ = cheerio.load(html);

  const codes = new Set();
  // Chipset-comparison wikitables' <th> cells hold the chipset codes - but
  // not consistently in the same place: on some socket pages (AM5,
  // LGA1700/1200) it's the header row (chipsets as columns), on others
  // (AM4) it's the first cell of each body row (chipsets as rows).
  // Scanning every <th> handles both layouts without needing per-page
  // special-casing. Cells sometimes list two codes together (e.g.
  // "A620 / A620A"), and sometimes carry a trailing citation marker that
  // needs stripping before the pattern test - Wikipedia uses BOTH numbered
  // ("H610[12]") and lettered ("B550[h]") footnote markers on the same
  // page/table, confirmed by hand after AM4's B550 silently vanished: its
  // marker is "[h]", which a digits-only strip regex doesn't touch, so
  // "B550[H]" (post-uppercase) failed the chipset-code pattern and got
  // dropped. Strips any bracketed content, not just digits.
  //
  // Scans EVERY table.wikitable on the page, not just the first: confirmed
  // by hand that LGA_1200's article splits its chipsets across two separate
  // tables ("Comet Lake chipsets (400 series)" has H410/B460/H470/Q470/
  // Z490/W480; "Rocket Lake chipsets (500 series)" - a second, separate
  // table - has H510/B560/H570/Q570/Z590/W580). Taking only the first table
  // silently dropped every 500-series chipset. LGA_1700 likely has the same
  // 600-series/700-series split. Scoped to `.wikitable` specifically (not
  // every <table>) to stay unlikely to pick up an unrelated table.
  $('table.wikitable').each((_, table) => {
    $(table).find('th').each((_, th) => {
      const text = $(th).text().trim();
      if (!text) return;
      for (const token of text.split('/')) {
        const code = token.trim().toUpperCase().replace(/\[[^\]]*\]/g, '').trim();
        if (CHIPSET_CODE_PATTERN.test(code)) codes.add(code);
      }
    });
  });

  return codes;
}

// Extracts a chipset-code-shaped token from a motherboard's catalog name,
// e.g. "ASUS TUF GAMING B650-PLUS WIFI" -> "B650".
//
// [ABHQWXZ] + exactly 3 digits + optional trailing A/E (e.g. "A620A",
// "B650E") covers every chipset code this pipeline actually knows about -
// checked against the full 40-code set the ontology scrape resolves across
// all 4 socket families (AM5/AM4/LGA1700/LGA1200). An earlier, narrower
// version (AMD-shaped [ABX]6xx0 + Intel-shaped [BHZ]xx0) missed real AM4
// boards like "A520" entirely - it required a literal "6" as the second
// digit for AMD codes and excluded "A" from the other branch, so A520
// (letter A, second digit 5) matched neither. Found by hand-checking real
// motherboard names from the client's distributor price list.
//
// The trailing lookahead (rather than a plain \b) tolerates one glued
// form-factor letter - M (Micro-ATX) or I (Mini-ITX) - directly after the
// code with no separator, e.g. "B650M-AYW", "A520M/AC", "H610M-K" - most of
// this distributor's motherboard names glue the form factor straight onto
// the code with nothing between them, which a plain \b rejects since
// digit->letter isn't a boundary. Boards where a hyphen/space already
// separates the code from what follows ("B550-MHP", "Z490-E") always
// worked. Known remaining gap: a SECOND glued letter right after the
// form-factor one (Biostar's "H510MHP-E", "B450MH DDR4") still isn't
// recognized - not chased further, narrow brand-specific naming quirk.
function extractChipsetCode(pcpartName) {
  const match = pcpartName.toUpperCase().match(/\b([ABHQWXZ][0-9]{3}[AE]?)(?=[MI]?(?:[^A-Z0-9]|$))/);
  return match ? match[1] : null;
}

// Derives a CPU's socket straight from its model number, no external source
// needed - unlike chipset codes (which vary per motherboard SKU), CPU socket
// is fully determined by generation (Ryzen 1000-5000 -> AM4, Ryzen 7000+ ->
// AM5, Core 10th/11th gen -> LGA1200, Core 12th-14th gen -> LGA1700). Scoped
// to only the 4 socket families this ontology tracks; anything else
// (Threadripper, Xeon, Core Ultra/LGA1851, pre-10th-gen Intel) returns null
// rather than guessing, same precision-over-recall convention as
// extractChipsetCode and matchName.mjs. TS twin: src/shared/chipsetCode.ts -
// keep both in sync by hand.
function extractCpuSocket(pcpartName) {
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

function mergeSpecs(existingSpecsJson, newEntries) {
  let envelope = { specs: [], features: [] };
  try {
    const parsed = existingSpecsJson ? JSON.parse(existingSpecsJson) : null;
    if (Array.isArray(parsed)) {
      envelope = { specs: parsed, features: [] };
    } else if (parsed && typeof parsed === 'object') {
      envelope = {
        specs: Array.isArray(parsed.specs) ? parsed.specs : [],
        features: Array.isArray(parsed.features) ? parsed.features : [],
      };
    }
  } catch {
    // Malformed existing JSON - start clean rather than fail the whole row.
  }

  const specsByLabel = new Map(envelope.specs.map((s) => [s.label, s.value]));
  for (const entry of newEntries) {
    specsByLabel.set(entry.label, entry.value);
  }
  envelope.specs = Array.from(specsByLabel, ([label, value]) => ({ label, value }));
  return JSON.stringify(envelope);
}

// Mirrors the same {label, value} facts mergeSpecs() writes into pcpart_specs
// into the nb_component_ports knowledge graph (kind_name/port_value edges) -
// a queryable form of the same facts, not a second independent source of
// truth. Two parts are compatible on a kind iff they share a port_value row.
async function upsertPorts(pcpartId, entries) {
  const { error } = await supabaseAdmin.from('nb_component_ports').upsert(
    entries.map((e) => ({ pcpart_id: pcpartId, kind_name: e.label, port_value: e.value })),
    { onConflict: 'pcpart_id,kind_name,port_value' }
  );
  if (error) console.error(`[ontology] failed to upsert ports for ${pcpartId}:`, error);
}

async function run() {
  // chipset code -> { socket, memoryType }
  const chipsetLookup = new Map();

  for (const page of SOCKET_PAGES) {
    console.log(`[ontology] fetching Wikipedia: ${page.wikiTitle}`);
    let codes;
    try {
      codes = await fetchChipsetCodes(page);
    } catch (err) {
      console.error(`[ontology] failed to fetch/parse ${page.wikiTitle}:`, err);
      continue;
    }
    console.log(`[ontology] ${page.wikiTitle}: found chipsets ${Array.from(codes).join(', ') || '(none)'}`);
    for (const code of codes) {
      chipsetLookup.set(code, { socket: page.socket, memoryType: page.memoryType });
    }
  }

  if (chipsetLookup.size === 0) {
    console.error('[ontology] no chipset codes resolved from any source page - aborting without writing anything.');
    process.exitCode = 1;
    return;
  }

  // Persist the raw scrape independent of nb_pcparts, so AdminProducts.tsx's
  // xlsx import can match a newly-added motherboard against this snapshot
  // right away instead of waiting for next week's run to reach it.
  const { error: cacheError } = await supabaseAdmin
    .from('nb_chipset_ontology_cache')
    .upsert(
      Array.from(chipsetLookup, ([code, fact]) => ({
        chipset_code: code,
        socket: fact.socket,
        memory_type: fact.memoryType,
        scraped_at: new Date().toISOString(),
      })),
      { onConflict: 'chipset_code' }
    );
  if (cacheError) console.error('[ontology] failed to cache chipset facts:', cacheError);

  const { data: motherboards, error } = await supabaseAdmin
    .from('nb_pcparts')
    .select('pcpart_id, pcpart_name, pcpart_specs')
    .eq('pcpart_category', 'Motherboard');
  if (error) {
    console.error('[ontology] failed to load Motherboard rows:', error);
    process.exitCode = 1;
    return;
  }

  let updated = 0;
  let unmatched = 0;

  for (const row of motherboards) {
    const code = extractChipsetCode(row.pcpart_name);
    const fact = code ? chipsetLookup.get(code) : null;
    if (!fact) {
      unmatched += 1;
      continue;
    }

    const motherboardPorts = [
      { label: 'Socket', value: fact.socket },
      { label: 'Memory Type', value: fact.memoryType },
    ];
    const specsJson = mergeSpecs(row.pcpart_specs, motherboardPorts);

    const { error: updateError } = await supabaseAdmin
      .from('nb_pcparts')
      .update({ pcpart_specs: specsJson })
      .eq('pcpart_id', row.pcpart_id);
    if (updateError) {
      console.error(`[ontology] failed to update ${row.pcpart_id}:`, updateError);
      continue;
    }
    await upsertPorts(row.pcpart_id, motherboardPorts);
    updated += 1;
  }

  console.log(`[ontology] done - updated: ${updated}, unmatched (no recognizable chipset code): ${unmatched}`);

  // CPU socket derivation - pure regex on the model number, no external
  // source or cache needed (see extractCpuSocket's doc comment).
  const { data: cpus, error: cpuError } = await supabaseAdmin
    .from('nb_pcparts')
    .select('pcpart_id, pcpart_name, pcpart_specs')
    .eq('pcpart_category', 'CPU');
  if (cpuError) {
    console.error('[ontology] failed to load CPU rows:', cpuError);
    process.exitCode = 1;
    return;
  }

  let cpuUpdated = 0;
  let cpuUnmatched = 0;

  for (const row of cpus) {
    const socket = extractCpuSocket(row.pcpart_name);
    if (!socket) {
      cpuUnmatched += 1;
      continue;
    }

    const cpuPorts = [{ label: 'Socket', value: socket }];
    const specsJson = mergeSpecs(row.pcpart_specs, cpuPorts);

    const { error: updateError } = await supabaseAdmin
      .from('nb_pcparts')
      .update({ pcpart_specs: specsJson })
      .eq('pcpart_id', row.pcpart_id);
    if (updateError) {
      console.error(`[ontology] failed to update ${row.pcpart_id}:`, updateError);
      continue;
    }
    await upsertPorts(row.pcpart_id, cpuPorts);
    cpuUpdated += 1;
  }

  console.log(`[ontology] cpu socket - updated: ${cpuUpdated}, unmatched: ${cpuUnmatched}`);
}

run().catch((err) => {
  console.error('[ontology] fatal error:', err);
  process.exitCode = 1;
});

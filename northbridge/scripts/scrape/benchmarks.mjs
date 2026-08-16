// Weekly CPU/GPU benchmark-score refresh for nb_pcparts.pcpart_benchmark_score.
//
// Source: nanoreview.net's two ranking LIST pages (not per-product pages).
// Verified by hand before writing this: both pages are static, server-
// rendered HTML tables (no JS rendering needed) containing every CPU/GPU's
// name, a link to its detail page, and an overall "Rating" score in a
// data-sort="NN" attribute on the first <td> in each row that carries one -
// so the entire catalog's scores come from two HTTP requests total, not one
// per product. topcpu.net was tried too and returned HTTP 429 (rate-
// limited) on every attempt during research, from multiple request paths -
// it's deliberately not used here. nanoreview.net's list pages say they're
// "updated every 3 days", so a weekly refresh here is already keeping pace.
//
// Run locally: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/scrape/benchmarks.mjs
// (or `npm run scrape:benchmarks` with those env vars already set).

import * as cheerio from 'cheerio';
import { supabaseAdmin } from './supabaseAdmin.mjs';
import { findMatches } from './matchName.mjs';

const USER_AGENT =
  'NorthBridgeThesisBot/1.0 (+https://github.com/MadBunBun/NorthBridge; educational PC-building thesis project, weekly benchmark sync)';

const SOURCES = [
  {
    category: 'CPU',
    url: 'https://nanoreview.net/en/cpu-list/desktop-chips-rating',
    linkPrefix: '/en/cpu/',
  },
  {
    category: 'GPU',
    url: 'https://nanoreview.net/en/gpu-list/desktop-graphics-rating',
    linkPrefix: '/en/gpu/',
  },
];

async function fetchRankingList(source) {
  const res = await fetch(source.url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`${source.url} returned HTTP ${res.status}`);
  }
  const html = await res.text();
  const $ = cheerio.load(html);

  const entries = [];
  $('table.table-list tbody tr').each((_, tr) => {
    const $tr = $(tr);
    const link = $tr.find(`a[href^="${source.linkPrefix}"]`).first();
    const name = link.text().trim();
    if (!name) return;

    // The Rating column is the first <td data-sort="..."> in the row - the
    // rank/name columns before it don't carry a data-sort attribute.
    const scoreAttr = $tr.find('td[data-sort]').first().attr('data-sort');
    const score = scoreAttr !== undefined ? Number(scoreAttr) : NaN;
    if (!Number.isFinite(score)) return;

    entries.push({ name, score });
  });

  return entries;
}

async function run() {
  let updated = 0;
  let unmatched = 0;
  let ambiguous = 0;

  for (const source of SOURCES) {
    console.log(`[benchmarks] fetching ${source.url}`);
    const entries = await fetchRankingList(source);
    console.log(`[benchmarks] parsed ${entries.length} ${source.category} entries`);

    const { data: pcparts, error } = await supabaseAdmin
      .from('nb_pcparts')
      .select('pcpart_id, pcpart_name')
      .eq('pcpart_category', source.category);
    if (error) {
      console.error(`[benchmarks] failed to load ${source.category} rows:`, error);
      continue;
    }

    // Two-phase matching: first collect every (pcpart_id -> [candidate
    // scores]) mapping, so if two different external entries both match the
    // same catalog row (a different kind of ambiguity than "no unique match
    // for this entry"), we can detect and skip that too instead of letting
    // the second write silently overwrite the first.
    const byPcpartId = new Map();

    for (const entry of entries) {
      const matches = findMatches(entry.name, pcparts, (p) => p.pcpart_name);
      if (matches.length === 0) {
        unmatched += 1;
        continue;
      }
      if (matches.length > 1) {
        console.warn(`[benchmarks] "${entry.name}" matched ${matches.length} catalog rows - skipping (ambiguous)`);
        ambiguous += 1;
        continue;
      }
      const pcpartId = matches[0].pcpart_id;
      const list = byPcpartId.get(pcpartId) ?? [];
      list.push(entry);
      byPcpartId.set(pcpartId, list);
    }

    for (const [pcpartId, matchedEntries] of byPcpartId) {
      if (matchedEntries.length > 1) {
        const names = matchedEntries.map((e) => e.name).join(', ');
        console.warn(`[benchmarks] catalog row ${pcpartId} matched multiple entries (${names}) - skipping (ambiguous)`);
        ambiguous += 1;
        continue;
      }
      const { error: updateError } = await supabaseAdmin
        .from('nb_pcparts')
        .update({ pcpart_benchmark_score: matchedEntries[0].score })
        .eq('pcpart_id', pcpartId);
      if (updateError) {
        console.error(`[benchmarks] failed to update ${pcpartId}:`, updateError);
        continue;
      }
      updated += 1;
    }
  }

  console.log(`[benchmarks] done - updated: ${updated}, unmatched: ${unmatched}, ambiguous: ${ambiguous}`);
}

run().catch((err) => {
  console.error('[benchmarks] fatal error:', err);
  process.exitCode = 1;
});

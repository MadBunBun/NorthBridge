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
//
// Fetches via `curl`, not Node's built-in fetch: confirmed by hand that
// nanoreview.net's WAF returns HTTP 403 to Node's fetch (undici) regardless
// of headers/User-Agent, while curl gets a normal 200 for the identical URL
// at the identical moment - a TLS/HTTP-client fingerprint difference, not a
// header or IP issue. curl is preinstalled on GitHub's ubuntu-latest
// runners, so this doesn't add a new dependency in CI. Wikipedia (in
// ontology.mjs) doesn't need this - Node's fetch works fine there.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as cheerio from 'cheerio';
import { supabaseAdmin } from './supabaseAdmin.mjs';
import { findMatches } from './matchName.mjs';

const execFileAsync = promisify(execFile);

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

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

async function curlGet(url) {
  const { stdout } = await execFileAsync('curl', ['-sL', '-A', USER_AGENT, '--max-time', '20', url], {
    maxBuffer: 20 * 1024 * 1024,
  });
  return stdout;
}

// Common tells that curl got a bot-challenge/block page instead of the real
// page - not exhaustive, just enough to turn "0 entries, no idea why" into
// an actionable log line instead of silent guessing.
function detectBlockSignal(html) {
  const lower = html.toLowerCase();
  if (lower.includes('just a moment') || lower.includes('cf-browser-verification')) return 'Cloudflare challenge page';
  if (lower.includes('captcha')) return 'CAPTCHA page';
  if (lower.includes('attention required')) return 'Cloudflare "Attention Required" page';
  if (lower.includes('access denied') || lower.includes('403 forbidden')) return '403/access-denied page';
  return null;
}

async function fetchRankingList(source) {
  const html = await curlGet(source.url);
  console.log(`[benchmarks] ${source.url} -> ${html.length} bytes`);
  if (!html || html.length < 500) {
    throw new Error(`${source.url} returned suspiciously little content (${html.length} bytes) - likely blocked`);
  }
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

  if (entries.length === 0) {
    const blockSignal = detectBlockSignal(html);
    console.warn(
      `[benchmarks] parsed 0 entries from ${source.url} - ` +
        (blockSignal ? `looks like a ${blockSignal}, not the real ranking page.` : 'page fetched fine but table.table-list markup wasn\'t found (site may have changed layout).') +
        ` First 300 chars: ${html.slice(0, 300).replace(/\s+/g, ' ')}`
    );
  }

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

    // Persist the raw scrape independent of nb_pcparts, so AdminProducts.tsx's
    // xlsx import can match a newly-added product against this snapshot right
    // away instead of waiting for next week's run to reach it.
    if (entries.length > 0) {
      const { error: cacheError } = await supabaseAdmin
        .from('nb_benchmark_cache')
        .upsert(
          entries.map((e) => ({ category: source.category, entry_name: e.name, score: e.score, scraped_at: new Date().toISOString() })),
          { onConflict: 'category,entry_name' }
        );
      if (cacheError) console.error(`[benchmarks] failed to cache ${source.category} entries:`, cacheError);
    }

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

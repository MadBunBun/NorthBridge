# Gemini RAG Explanation Cache Design

**Date:** 2026-12-03
**Status:** Ready for Approval
**Selected Approach:** Approach A — Server-Side Read-Through Cache in `gemini-explain`

---

## 1. Intent & Why

NorthBridge uses Google Gemini (`gemini-2.5-flash`) via the `gemini-explain` Supabase Edge Function to generate hardware explanations across four user-facing modules (PC Builder, Performance Calculator, Wattage Calculator, and Parts Comparison) plus per-component single-item explanations.

Today, explanations are cached only in the user's browser (`memoryCache` + `sessionStorage` in `src/lib/geminiService.ts`), while `supabase/functions/gemini-explain/index.ts` has no database cache. Every new browser session, device, or second user inspecting the same PC build or component pairing re-invokes Gemini and pays full input/output tokens again.

This design introduces a shared PostgreSQL cache table (`public.nb_ai_explanation_cache`) managed server-side by `gemini-explain` so identical builds and hardware comparisons reuse previously generated explanations across all sessions and users, with lazy 30-day expiration so stale commentary refreshes on demand without manual regeneration.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Persist Gemini explanations in Supabase PostgreSQL keyed by a deterministic fingerprint of the build / hardware inputs (works for unsaved Builder sessions, saved builds, and community builds alike).
- Cover all user-facing `gemini-explain` handlers in one table: `builder`, `performance`, `wattage`, `comparison`, `choice`, `alternative`, `conflict`, and `bottleneck`.
- Reuse valid cached explanations across all sessions and users with **0 Gemini tokens** on cache hits.
- Enforce a **30-day TTL** with **lazy on-demand refresh**: only when a cached row has expired (`expires_at <= now()`) and a user requests that explanation does `gemini-explain` call Gemini again and overwrite the row with a new 30-day expiry.
- Support instant global invalidation when prompts or models change via a `PROMPT_VERSION` constant included in every cache key.
- Enforce server-side authentication (`auth.getUser`) and authoritative `nb_pcparts` hydration in `gemini-explain` so unauthenticated callers cannot burn tokens and logged-in callers cannot poison shared cache entries with fabricated specs/prices.
- Make individual `(i)` component explanations (`choice` and `builder`'s `componentExplanations`) part-standalone so shared 30-day cache entries maximize cross-build reuse and never contradict another user's sibling parts.
- Seed individual `choice` cache rows in the database whenever a full `builder` explanation is freshly generated.
- Remove manual "Regenerate" triggers in the UI once a genuine explanation is loaded, while keeping transient offline fallbacks retryable.

### Non-Goals
- Caching admin-only builder-filter AI helpers (`optimizeUseCaseWeightsWithGemini`, `verifyEquationWithGemini`), which are low-volume admin tools calling Gemini directly rather than `gemini-explain`.
- Building a scheduled background cron job to proactively re-generate expired rows (refresh is strictly lazy/on-demand).
- Adding an admin UI dashboard to browse or manually purge cache rows (standard Supabase Table Editor / SQL is sufficient for now; `hit_count` and `metadata` are stored so an admin view can be added later).
- Removing the existing local-dev direct `VITE_GEMINI_API_KEY` fallback in `geminiService.ts` (it stays as a local dev convenience when the Edge Function isn't reachable and does not write to the DB).

### Anti-Goals (Failure Modes to Prevent)
- **Direct or indirect cache poisoning:** No browser client may write directly to `nb_ai_explanation_cache`, and `gemini-explain` must never build shared cached prompts from unverified client-supplied `part.name`, `part.price`, or `part.specs` for catalog parts.
- **Unauthenticated token burn:** `gemini-explain` must reject requests lacking a valid Supabase user JWT (`401 Unauthorized`).
- **Caching bad output:** Offline fallback strings, empty responses, HTTP errors, or malformed JSON fallback objects (`{ raw: ... }`) must **never** be persisted to `nb_ai_explanation_cache` or `sessionStorage`.
- **Trapping users on offline fallback:** When `gemini-explain` fails transiently and `geminiService.ts` returns an offline fallback, the UI must remain retryable instead of locking the button into a disabled "Loaded" state.
- **Cache outage breaking explanations:** If `nb_ai_explanation_cache` reads/writes fail transiently, `gemini-explain` must degrade gracefully to calling Gemini and returning the explanation rather than failing the request.

---

## 3. Constraints & Existing Context

- **Stack:** React 19 + TypeScript + Vite SPA on Vercel; Supabase PostgreSQL + GoTrue Auth + Deno Edge Functions (`supabase/functions/gemini-explain/index.ts`).
- **Supabase naming & grants:** NorthBridge tables use the `nb_*` prefix and explicit `GRANT` statements (see `supabase/migrations/20260813_northbridge_erd_schema.sql` — explicit `service_role` grants are required in addition to RLS).
- **Catalog schema (`public.nb_pcparts`):** Columns are `pcpart_id` (`uuid`), `pcpart_name`, `pcpart_brand`, `pcpart_specs` (`text`, JSON-serialized `{ specs, features }` envelope parsed like `src/shared/pcpartSpecs.ts`), `pcpart_price` (`numeric`), `pcpart_category`, `pcpart_benchmark_score` (`numeric`), and `pcpart_is_published` (`boolean`).
- **Local `supabase/` directory is gitignored:** `.gitignore` ignores `supabase/`, so SQL migrations and Edge Function edits live locally in `supabase/` and are deployed to Supabase via CLI / Dashboard SQL Editor, while this design doc and `src/` changes are tracked in Git.
- **Existing bugs resolved in scope:**
  1. `geminiService.ts`'s `explainSuggestedFix` sends `{ type: 'conflict', data: { category, currentPart, fixPart } }`, whereas `gemini-explain/index.ts` destructures `{ issueDescription, partA, partB }`. Both shapes will be normalized in `gemini-explain`.
  2. `BuilderView.tsx` passes `tier: overBudget ? 'Over-budget' : undefined` to `explainFullBuild` (line 646) but omits `tier` in `explainComponentChoice` (line 575). `toggleExplain` will pass the same `tier` so DB-seeded `choice` rows always match `(i)` lookups on over-budget builds.
- **Verification tooling:** `package.json` provides `npm run build` (`tsc -b && vite build`) and `npm run lint` (`oxlint`). Pure helper logic (cache keys, spec parsing, validation) will be covered with unit tests via `node --test` (or `deno test` where available).

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| :--- | :--- | :--- | :--- |
| **A. Server-Side Read-Through Cache in `gemini-explain`** | `gemini-explain` verifies user JWT, hydrates authoritative `nb_pcparts` data, computes canonical fingerprint keys, reads/writes `nb_ai_explanation_cache` using `service_role`, and returns `{ result/explanation, cached }`. Browser keeps `memoryCache` + `sessionStorage` as L1. | Single source of truth for keys, expiry, auth, hydration, and `hit_count`; tamper-proof; minimal moving parts. Cold browser cache hits still make one fast Edge Function call (~50–150ms, 0 Gemini tokens). | **Selected** |
| **B. Hybrid Direct Client Read + Edge Function Write** | Browser queries `nb_ai_explanation_cache` via PostgREST (`SELECT` RLS) before invoking `gemini-explain` on miss. | Skips Edge Function invocation on cold-browser DB hits, but duplicates canonical key generation across Vite TS and Deno TS (risking silent cache-miss drift) and complicates `hit_count` tracking. | Rejected |
| **C. Direct Client Read + Write** | Browser reads and upserts `nb_ai_explanation_cache` directly. | Any logged-in user could overwrite shared explanations for everyone (cache poisoning) and client clocks could skew TTLs. | Rejected |

---

## 5. Detailed Design

### 5.1 Database Schema (`public.nb_ai_explanation_cache`)

Create an idempotent migration `supabase/migrations/<YYYYMMDD>_ai_explanation_cache.sql`:

```sql
create table if not exists public.nb_ai_explanation_cache (
  cache_key text primary key,
  module text not null,
  prompt_version text not null default 'v1',
  response jsonb not null,
  metadata jsonb not null default '{}'::jsonb,
  hit_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists nb_ai_explanation_cache_expires_at_idx
  on public.nb_ai_explanation_cache (expires_at);

create index if not exists nb_ai_explanation_cache_module_updated_idx
  on public.nb_ai_explanation_cache (module, updated_at desc);

create or replace function public.increment_ai_cache_hit(p_cache_key text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.nb_ai_explanation_cache
  set hit_count = hit_count + 1
  where cache_key = p_cache_key;
$$;
```

- **Unified `response jsonb` column *(my call)*:** JSON modules (`builder`, `performance`, `wattage`, `comparison`) store their structured response object directly; text handlers (`choice`, `alternative`, `conflict`, `bottleneck`) store `{ "explanation": "..." }`.
- **`metadata jsonb` *(my call)*:** Stores human-readable context (e.g., `{ "useCase": "gaming", "tier": "auto", "budgetBucket": 5, "partIds": [...] }`) so cached rows are easy to inspect in Supabase Table Editor even though `cache_key` uses a SHA-256 digest.
- **Row-Level Security & Grants:**
  - Enable RLS on `public.nb_ai_explanation_cache`.
  - Add a read-only `SELECT` policy for `public.is_admin()` (for optional admin inspection); **no `INSERT`, `UPDATE`, or `DELETE` policies for `anon` or `authenticated`**.
  - Explicitly grant `select, insert, update, delete` on `public.nb_ai_explanation_cache` to `service_role`, and `select` to `authenticated` (gated by the `is_admin()` RLS policy).
  - Revoke `execute` on `public.increment_ai_cache_hit(text)` from `public` and grant `execute` strictly to `service_role`.

### 5.2 Server-Side Auth & Authoritative Part Hydration

At the start of every `POST` to `supabase/functions/gemini-explain/index.ts`:

1. **JWT Verification:**
   - Read the `Authorization: Bearer <token>` header; reject missing headers with `401 Unauthorized`.
   - Validate the token with `supabaseAdmin.auth.getUser(token)` (reject invalid/expired tokens or anon-key-only calls with `401 Unauthorized`).
2. **Authoritative Part Hydration (`nb_pcparts`):**
   - For part-ID handlers (`builder`, `choice`, `alternative`, `conflict`, `comparison`), extract all part IDs (`pcpart_id`) from the request payload and load them in one query from `public.nb_pcparts` (`pcpart_id, pcpart_name, pcpart_price, pcpart_specs, pcpart_category, pcpart_benchmark_score`).
   - If any supplied part ID is missing or not found in `nb_pcparts`, return `400 Bad Request` (prevents fabricated part IDs or cache-key pollution).
   - Parse `pcpart_specs` using the same `{ specs, features }` JSON envelope parser used in `src/shared/pcpartSpecs.ts`, and construct all prompt fields (`name`, `price`, `specs`, `benchmarkScore`) exclusively from the DB rows—ignoring client-supplied part attributes.
   - *(My call)* For `builder`, also ignore arbitrary client-sent `useCaseConfig` text/equations when building prompts if unverified, or use only the sanitized `useCase` string + server-hydrated parts so prompt injection via extra fields is blocked.
3. **Calculator Input Sanitization (`performance`, `wattage`, `bottleneck`):**
   - Recompute derived metrics server-side (`performanceScore`, `balanceRatio`, `isImbalanced`, `weakerComponent`, `totalRawWattage`, `calculatedTDPWithHeadroom`) from bounded numeric inputs, trim/cap string inputs (`cpuName`, `gpuName`, `recommendedPsu.name` to <= 120 chars, strip control/newline characters), and include every prompt-rendered field in the canonical cache key so no caller can inject one prompt under another input's key.

### 5.3 Canonical Cache Key & Prompt Alignment

- `const PROMPT_VERSION = 'v1';`
- `const CACHE_TTL_DAYS = 30;`
- Key format: `${handlerName}:${PROMPT_VERSION}:${sha256Hex}` using Web Crypto `crypto.subtle.digest('SHA-256', ...)` over a deterministically serialized canonical object.

Normalization rules *(my call)*:
- Trim and lowercase text identifiers (`useCase`, `tier`, `category`, `weakerComponent`).
- For `builder` components: map active slots to `${cat}:${pcpart_id}` and sort lexicographically.
- `budgetBucket = Math.round(Number(budget || 0) / 10000)` (matches existing bucketing so minor slider adjustments on identical parts hit cache).
- Sort and normalize compatibility `issues` (`(issues || []).map(s => s.trim().toLowerCase()).sort()`).

| Handler | Canonical Fingerprint Inputs |
| :--- | :--- |
| `builder` | `useCase`, `tier \|\| 'auto'`, `budgetBucket`, sorted `cat:pcpart_id`, sorted `issues` |
| `choice` | `category`, `pcpart_id`, `useCase`, `tier \|\| 'auto'`, `budgetBucket` *(standalone — no `pairedWith`)* |
| `alternative` | `category`, `chosenPartId`, `altPartId`, `useCase` |
| `conflict` | `category`, `partAId` (from `partA` or `currentPart`), `partBId` (from `partB` or `fixPart`), normalized `issueDescription` |
| `performance` | sanitized `cpuName`, `cpuScore`, sanitized `gpuName`, `gpuScore`, recomputed `tierLabel`, recomputed `isImbalanced` |
| `wattage` | `cpuWattage`, `gpuWattage`, `systemWattage`, recomputed `calculatedTDPWithHeadroom`, sanitized `recommendedPsu?.name \|\| 'none'`, `recommendedPsu?.capacity \|\| 0` |
| `comparison` | `category`, `partAId`, `partBId` *(ordered, since verdict names Part A vs Part B)*, `useCase` |
| `bottleneck` | sanitized `cpuName`, `cpuScore`, sanitized `gpuName`, `gpuScore`, recomputed `weakerComponent` |

**Standalone `(i)` explanations:**
- Remove `pairedWith` from the `type === 'choice'` prompt in `gemini-explain/index.ts` (and `geminiService.ts`'s local-dev prompt) so single-part explanations focus strictly on the part's specs, workload capability, and budget value.
- Update the `module === 'builder'` schema instruction for `componentExplanations.<CategoryName>` to explicitly state: evaluate this individual part on its own specs and budget value for the workload without naming other specific parts in the build (leaving cross-part pairing commentary in `synergyNotes`).

### 5.4 Read-Through Lookup, Lazy 30-Day Refresh & `choice` Seeding

```mermaid
flowchart TD
    Req["POST /functions/v1/gemini-explain"] --> Auth["Verify Bearer JWT via auth.getUser()"]
    Auth -->|"Invalid / missing"| E401["401 Unauthorized"]
    Auth -->|"Valid user"| Hydrate["Hydrate nb_pcparts rows & sanitize inputs"]
    Hydrate -->|"Unknown part ID"| E400["400 Bad Request"]
    Hydrate --> Key["Compute canonical cache_key"]
    Key --> Lookup{"DB lookup by cache_key\nwhere expires_at > now()"}
    Lookup -->|"Fresh hit"| Hit["Fire-and-forget increment_ai_cache_hit"]
    Hit --> ReturnHit["Return { result/explanation, cached: true }"]
    Lookup -->|"Miss, expired, or DB error"| Gemini["Call Gemini 2.5 Flash"]
    Gemini --> Valid{"Non-empty & valid schema\n(not parse fallback)?"}
    Valid -->|"No"| NoCache["Return response/error WITHOUT caching"]
    Valid -->|"Yes"| Upsert["Upsert row (expires_at = now + 30d, hit_count = 0)\n+ batch-upsert choice rows if module = 'builder'"]
    Upsert --> ReturnFresh["Return { result/explanation, cached: false }"]
```

Key operational details:
1. **Validation before writing cache:**
   - JSON modules must parse cleanly (never `{ raw: ... }`) and contain their required primary summary key (`overallSummary`, `performanceSummary`, `wattageSummary`, `comparisonSummary`).
   - Text handlers must return non-empty text (never `'No explanation generated.'`).
2. **Lazy 30-day refresh:** `.upsert(row, { onConflict: 'cache_key' })` inserts new keys and overwrites expired keys (`expires_at <= now()`) with `updated_at = now()`, `expires_at = now() + 30 days`, and `hit_count = 0`.
3. **Seeding `choice` rows from `builder`:** When a fresh `builder` response includes `componentExplanations`, batch-upsert one `choice` row per active component using the exact same `choice` key function (`category`, `pcpart_id`, `useCase`, `tier || 'auto'`, `budgetBucket`) and 30-day expiry.
4. **Graceful degradation:** Wrap cache lookup, `hit_count` RPC, and cache upsert in `try/catch` with `console.warn` so a transient cache DB error never breaks explanation delivery.

### 5.5 Frontend Service & UI Changes

1. **`src/lib/geminiService.ts`:**
   - Keep `memoryCache` + `sessionStorage` as fast L1 same-tab cache.
   - **Remove `setCache(...)` from all deterministic offline fallback paths** so outages are never cached.
   - **Mark offline fallbacks explicitly *(my call)*:** Add optional `isFallback?: boolean` on the four structured response interfaces (`BuilderExplanationResponse`, `PerformanceExplanationResponse`, `WattageExplanationResponse`, `ComparisonExplanationResponse`) and set `isFallback: true` ONLY on deterministic offline fallbacks (never on Edge Function or direct Gemini successes). Keep single-string legacy helpers (`explainComponentChoice`, `explainAlternativeTradeoff`, `explainSuggestedFix`) returning `string` (still uncached on fallback).
   - Keep `seedChoiceCaches(...)` only on non-fallback `explainFullBuild` results.
   - Remove `pairedWith` from the local-dev `explainComponentChoice` prompt to stay aligned with `gemini-explain`.
2. **UI updates (no manual Regenerate; retryable on fallback *(my call)*):**
   - **[BuilderView.tsx](file:///C:/Repos/NorthBridge/northbridge/src/views/BuilderView.tsx):**
     - Pass `tier: overBudget ? 'Over-budget' : undefined` to `explainComponentChoice` in `toggleExplain` so it matches `explainFullBuild` seeding.
     - Only copy `response.componentExplanations` into `explanations` state when `!response.isFallback`.
     - For the AI Build Review button:
       - Loading → disabled, `Reviewing Build…`
       - Loaded & `!fullBuildAi.isFallback` → disabled, `Review Loaded` (resets to active `Review Build with Gemini` whenever parts, use case, or budget change)
       - Loaded & `fullBuildAi.isFallback` → enabled, `Retry Review with Gemini`
   - **[CalculatorView.tsx](file:///C:/Repos/NorthBridge/northbridge/src/views/CalculatorView.tsx):**
     - Same button behavior for both Performance (`perfAi`) and Wattage (`wattageAi`): disabled `Analysis Loaded` when `!isFallback`, enabled `Retry Analysis` when `isFallback`, enabled `Analyze with Gemini` when `null`.
     - Verify changing CPU/GPU selections resets `perfAi` to `null` (and wattage input changes already reset `wattageAi` to `null`).
   - **[ComparisonView.tsx](file:///C:/Repos/NorthBridge/northbridge/src/views/ComparisonView.tsx):**
     - Same button behavior for `compAi`: disabled `Analysis Loaded` when `!isFallback`, enabled `Retry Analysis` when `isFallback`, enabled `Analyze Comparison with Gemini` when `null`.
     - Verify changing category / Part A / Part B resets `compAi` to `null`.

---

## 6. What's Left to the Builder

- Exact migration timestamp filename (e.g., `supabase/migrations/20261203_ai_explanation_cache.sql`).
- Exact CSS polish for the disabled `Review Loaded` / `Analysis Loaded` button states in each view.
- Organizing pure cache-key, spec-parsing, and calculator-recomputation helpers in `supabase/functions/gemini-explain/` so unit tests can import and verify them cleanly.
- Deployment steps for running the migration in Supabase and deploying `gemini-explain` (`supabase functions deploy gemini-explain`).

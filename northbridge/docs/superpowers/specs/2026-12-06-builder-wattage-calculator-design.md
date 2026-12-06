# PC Builder Dynamic PSU Wattage Calculator Design

**Date:** 2026-12-06
**Size:** Small change
**Status:** Ready for Approval
**Selected Approach:** Approach B — Live Auto-Calculated Sidebar Card + Shared Wattage Module with `CalculatorView`

---

## 1. Intent & Why

Users configuring a PC in `BuilderView` currently have no live visibility into total system power draw or PSU headroom unless they manually look up component TDPs and type them into the separate `CalculatorView` page. Placing a dynamic wattage calculator directly below the **Generate your build** filter panel lets builders see estimated power draw and recommended PSU capacity update in real time as they pick, swap, clear, or generate parts—even when catalog specs omit wattage data.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Add a live, auto-updating **PSU Wattage Estimator** card directly beneath `<aside className="builder-sidebar">` inside `.builder-sidebar-col` in [BuilderView.tsx](file:///C:/Repos/NorthBridge/northbridge/src/views/BuilderView.tsx).
- Centralize wattage calculation, fallback assumptions, 20% headroom rounding, and PSU capacity parsing in a pure shared module (`src/shared/wattageCalculator.ts`) used by both `BuilderView` and `CalculatorView`.
- Use real component power specs when available (`specs.TDP` for CPU/GPU, `portsByPart` / `specs.Wattage` / name for PSU) and fall back to transparent minimum wattage baselines when missing.
- Show estimated load, recommended PSU wattage, selected PSU headroom status (`sufficient`, `tight`, `underpowered`, `no-psu`), and a collapsible per-component breakdown tagging each part as `Spec` or `Est.`.

### Non-Goals
- Manual per-component wattage editing inside the Builder sidebar (manual what-if entry remains on `CalculatorView`).
- Modifying the CSP compatibility solver (`src/shared/constraintSolver.ts`), Supabase schema, or Gemini AI calls.

### Anti-Goals
- Never treat Cooler `TDP Rating` (thermal dissipation capacity) as electrical power draw.
- Never add GPU `Recommended PSU` into the raw component sum (only use it as a minimum floor for recommended PSU wattage).
- Never break the 320px desktop sidebar layout or tablet/mobile stacked layouts.

---

## 3. Constraints

- `BuilderView.tsx` already holds all 8 slot selections (`slots`) and the pre-fetched knowledge graph (`portsByPart`).
- `src/shared/wattageCalculator.ts` must use pure TypeScript with `import type` for types so unit tests run directly via `node --test`.
- Verification must pass `node --test`, `npm run lint`, and `npm run build`.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| :--- | :--- | :--- | :--- |
| **A. Minimal Touch Sidebar Card** | Pure helper + `BuilderWattageCard` wired only into `BuilderView.tsx`. | Minimal files touched, but leaves duplicate PSU regex and headroom math in `CalculatorView.tsx`. | Rejected |
| **B. Live Sidebar Card + Shared Engine** | Same compact auto-calculated sidebar card, with `src/shared/wattageCalculator.ts` shared by both `BuilderView.tsx` and `CalculatorView.tsx`. | Touches `CalculatorView.tsx` as well, but keeps formulas, headroom rules, and PSU parsing in one tested source of truth. | **Selected** |
| **C. Live Card with Inline Manual Overrides** | Approach B plus inline editable wattage inputs per slot in the sidebar. | More flexible for custom overrides, but adds form state and crowds the 320px sidebar on desktop and mobile. | Rejected |

---

## 5. Design Details

### 5.1 Shared Calculation Engine (`src/shared/wattageCalculator.ts`)

- **Headroom formula:** `calculateRecommendedPsuWattage(totalWatts)` returns `0` when `totalWatts <= 0`, otherwise `Math.ceil((totalWatts * 1.2) / 50) * 50` (+20% transient headroom, rounded up to 50W increments—identical to `CalculatorView`).
- **Component draw estimation (`estimateComponentWattage`)** *(my calls for parsing details)*:
  - **CPU:** Parse watts from `specs` keys matching `/\btdp\b|power\s*(consumption|draw)/i` (if a range like `65W - 125W` appears, use the higher peak value). Fallback: **`65W`** (`assumed`).
  - **GPU:** Parse watts from `specs` keys matching `/\btdp\b|tgp|tbp|power\s*(consumption|draw)/i` (explicitly excluding `Recommended PSU`). Fallback: **`150W`** (`assumed`). When no discrete GPU is selected, GPU contributes `0W` (omitted from breakdown).
  - **Motherboard:** **`50W`** (`assumed`).
  - **RAM:** Infer module count from `specs.Modules`, `specs.Capacity`, or product name (e.g., `2x16GB` → `2`, `4x8GB` → `4`, clamped `1..8`) × `4W/stick`; default **`8W`** (`2 × 4W`, `assumed`).
  - **Storage:** Inspect `specs.Type`, `specs.Interface`, `specs['Form Factor']`, and product name — NVMe/M.2 → **`9W`**; HDD / 3.5" → **`15W`**; SATA SSD / fallback → **`5W`** (`assumed`).
  - **Cooler:** Inspect `specs.Type` and product name — Liquid / AIO → **`15W`**; Air / fallback → **`10W`** (`assumed`; strictly ignores `TDP Rating`).
  - **Case:** **`12W`** (`assumed`, representing case fans and front I/O).
  - **PSU:** Excluded from load; parsed as supply via `extractPsuCapacity`.
- **PSU capacity extraction (`extractPsuCapacity`):**
  1. `portsByPart` `Wattage` record with `role === 'supply'` and positive `numeric`.
  2. `specs` key matching `/wattage|capacity|output|power/i` containing `(\d{3,4})\s*W(?:atts?)?/i`.
  3. Any spec value or `psu.name` containing `(\d{3,4})\s*W(?:atts?)?/i`.
- **GPU recommended PSU floor (`extractGpuRecommendedPsu`):**
  - Checks `portsByPart` `Wattage` (`role === 'demand'`) and `specs` key matching `/recommended\s*psu/i`.
  - Final `recommendedPsuWatts = Math.max(headroomWatts, gpuRecommendedPsuWatts ?? 0)` when at least one non-PSU part is selected.
- **PSU status (`calculateBuildWattage`):**
  - `'empty'`: no parts selected.
  - `'no-psu'`: non-PSU parts selected, but no PSU selected (or PSU wattage unreadable).
  - `'underpowered'`: selected PSU `< estimatedLoadWatts` OR selected PSU `< gpuRecommendedPsuWatts` (stays consistent with `compatibility.ts`).
  - `'tight'`: selected PSU `>= estimatedLoadWatts` (and meets GPU floor) but `< recommendedPsuWatts` (less than 20% headroom).
  - `'sufficient'`: selected PSU `>= recommendedPsuWatts`.

### 5.2 UI Placement & Presentation (`src/views/components/BuilderWattageCard.tsx`)

- Rendered inside `.builder-sidebar-col` in `BuilderView.tsx` immediately after `</aside>`.
- Matches `.builder-sidebar` visual language (translucent dark gradient card, 16px border radius, same typography hierarchy, responsive on `<= 960px` and `<= 600px`).
- **Empty state:** Compact card explaining that picking or generating parts will live-calculate power draw and PSU sizing.
- **Active state:**
  - Headline grid: **Est. Load** (`XXX W`) and **Recommended PSU** (`YYY W`).
  - Utilization progress bar (`estimatedLoadWatts / psuCapacityWatts` when a PSU is picked; `estimatedLoadWatts / recommendedPsuWatts` otherwise) with color-coded status message.
  - Collapsible **Breakdown** toggle (`Breakdown (N parts · M est.)`) listing each active non-PSU part, its watts, and a `[Spec]` or `[Est.]` badge, plus a short footnote noting 20% headroom and fallback minimum assumptions.

### 5.3 `CalculatorView.tsx` Unification

- Replace `CalculatorView`'s inline `Math.ceil((totalWattage * 1.2) / 50) * 50` and inline PSU wattage regex with `calculateRecommendedPsuWattage` and `extractPsuCapacity` from `src/shared/wattageCalculator.ts`.

---

## 6. What's Left to the Builder

- Exact CSS classes, spacing, and ARIA attributes (`role="progressbar"`, `aria-expanded`) for `BuilderWattageCard.tsx`.
- Unit test suite (`tests/wattageCalculator.test.mjs`) covering spec extraction, missing-spec fallbacks, Cooler `TDP Rating` exclusion, GPU `Recommended PSU` floor behavior, PSU status thresholds, and `CalculatorView` parity.

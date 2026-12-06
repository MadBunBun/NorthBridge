# PC Builder Dynamic PSU Wattage Calculator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a live, auto-updating PSU Wattage Estimator card below the PC Builder filter panel (styled in NorthBridge's design system) backed by a shared, unit-tested wattage calculation module also used by `CalculatorView`.

**Architecture:** Extract all wattage math, spec parsing, fallback assumptions, GPU recommended-PSU flooring, and PSU capacity extraction into one pure TypeScript module (`src/shared/wattageCalculator.ts`) with type-only imports so `node --test` can execute it directly. Render a compact `BuilderWattageCard` component inside `.builder-sidebar-col` right beneath `<aside className="builder-sidebar">` in `BuilderView.tsx`, and unify `CalculatorView.tsx` onto the same shared helpers.

**Tech Stack:** React 19, TypeScript, Vite, Node built-in test runner (`node --test`), oxlint (`npm run lint`).

**Spec:** [docs/superpowers/specs/2026-12-06-builder-wattage-calculator-design.md](../specs/2026-12-06-builder-wattage-calculator-design.md)

## Global Constraints

- Placement: inside `.builder-sidebar-col` in `src/views/BuilderView.tsx`, immediately after `</aside>`.
- Frontend visual fidelity: strictly match NorthBridge's existing sidebar design tokens (`linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1))`, `1px solid rgba(255, 255, 255, 0.12)`, `16px` radius, `24px` desktop / `20px` mobile padding, `#1200B7`→`#5E2B4F` brand gradient, `#8CA0FF` indigo accent, `#34d399` / `#fbbf24` / `#f87171` semantic status tones).
- Headroom formula: `Math.ceil((totalWatts * 1.2) / 50) * 50` (0 when `totalWatts <= 0`).
- Pure TS module `src/shared/wattageCalculator.ts` must use `import type` only so `node --test` runs directly without bundling.
- Verification commands: `node --test tests/*.test.mjs`, `npm run lint`, and `npm run build` must all pass cleanly.

## Review Focus

1. **Cooler `TDP Rating` trap:** A cooler with `specs['TDP Rating'] = '240W'` must NOT contribute 240W to system power draw (must fall back to `10W` air or `15W` liquid/AIO).
2. **GPU `Recommended PSU` vs draw trap:** A GPU with `specs['Recommended PSU'] = '750W'` and no `TDP` spec must contribute `150W` assumed draw to the sum while using `750W` as the minimum recommended PSU floor.
3. **Messy spec strings:** Values with ranges (`"65W - 125W"`), spaces (`"105 W"`), decimals (`"250.5W"`), or invalid/zero values (`"N/A"`, `"0W"`) must parse to peak positive integers or fall back cleanly without returning `NaN` or `0`.
4. **RAM stick count parsing:** Strings like `"32GB (2x16GB)"`, `"64GB (4 x 16GB)"`, `"16GB DDR5"`, or malformed `"0x16GB"` must compute `count * 4W` clamped to `1..8` sticks (defaulting to `8W`).
5. **PSU-only partial build:** When a user picks a PSU first with zero other parts selected, the calculator must report `psuStatus: 'empty'` (0W load) while still preserving `psuCapacityWatts` so the UI displays a helpful prompt instead of a broken percentage.

---

### Task 1: Shared Wattage Calculation Engine

**Files:**
- Create: `src/shared/wattageCalculator.ts`
- Test: `tests/wattageCalculator.test.mjs`

**Interfaces:**
- Consumes: `type { Category, Product }` from `../models/ProductModel`, `type { PortsByPart }` from `./compatibility`.
- Produces:
  - `export type WattageSource = 'spec' | 'assumed';`
  - `export type PsuStatus = 'empty' | 'no-psu' | 'sufficient' | 'tight' | 'underpowered';`
  - `export interface ComponentWattageEstimate { category: Exclude<Category, 'PSU'>; productName: string; watts: number; source: WattageSource; reason: string; }`
  - `export interface BuildWattageSummary { estimatedLoadWatts: number; headroomPsuWatts: number; gpuRecommendedPsuWatts: number | null; recommendedPsuWatts: number; gpuFloorApplied: boolean; psuCapacityWatts: number | null; psuName: string | null; psuStatus: PsuStatus; utilizationPercent: number | null; items: ComponentWattageEstimate[]; specCount: number; assumedCount: number; }`
  - `export const DEFAULT_COMPONENT_WATTS: Record<Exclude<Category, 'PSU'>, number>`
  - `export function calculateRecommendedPsuWattage(totalWatts: number): number`
  - `export function extractPsuCapacity(psu: Product | null | undefined, portsByPart?: PortsByPart | null): number | null`
  - `export function extractGpuRecommendedPsu(gpu: Product | null | undefined, portsByPart?: PortsByPart | null): number | null`
  - `export function estimateComponentWattage(category: Exclude<Category, 'PSU'>, product: Product): ComponentWattageEstimate`
  - `export function calculateBuildWattage(selectedParts: Partial<Record<Category, Product | null>>, portsByPart?: PortsByPart | null): BuildWattageSummary`

- [ ] **Step 1: Write the failing unit tests in `tests/wattageCalculator.test.mjs`**

Cover all spec rules and all five Review Focus cases:
- `calculateRecommendedPsuWattage`: `0` / `-10` -> `0`; `300` -> `400`; `350` -> `450`; `417` -> `550`.
- `extractPsuCapacity`: prefers `portsByPart` `Wattage` supply numeric value; falls back to `specs.Wattage`, other spec values, then product name (`"Corsair RM750e 750W"` / `"650 Watts"`); ignores `"80+ Gold"`; returns `null` if absent.
- `estimateComponentWattage`:
  - CPU with `TDP: '105W'` -> `{ watts: 105, source: 'spec' }`; range `TDP: '65W - 125W'` -> `125` (`spec`); `'65 W'` -> `65` (`spec`); `'N/A'` or `'0W'` or missing -> `65` (`assumed`).
  - GPU with `TDP: '220W'` -> `220` (`spec`); GPU with only `Recommended PSU: '750W'` -> `150` (`assumed`); GPU with decimal `'250.5W'` -> `251` (`spec`).
  - Motherboard -> `50` (`assumed`).
  - RAM -> `'32GB (2x16GB)'` -> `8`, `'64GB (4 x 16GB)'` -> `16`, `'1x16GB'` -> `4`, `'0x16GB'` -> `8`, no module info -> `8`.
  - Storage -> NVMe/M.2 -> `9`, 3.5" HDD -> `15`, SATA SSD -> `5`.
  - Cooler -> Air cooler with `'TDP Rating': '240W'` -> `10` (`assumed`), Liquid/AIO 360mm -> `15` (`assumed`).
  - Case -> `12` (`assumed`).
- `calculateBuildWattage`:
  - Empty build -> `psuStatus: 'empty'`, `estimatedLoadWatts: 0`, `recommendedPsuWatts: 0`.
  - PSU-only build (750W PSU, no other parts) -> `psuStatus: 'empty'`, `psuCapacityWatts: 750`, `estimatedLoadWatts: 0`.
  - Build without PSU -> `psuStatus: 'no-psu'`, accurate `estimatedLoadWatts`, `recommendedPsuWatts`, `specCount`, `assumedCount`.
  - GPU `Recommended PSU` floor exceeding `headroomPsuWatts` -> `recommendedPsuWatts === 750`, `gpuFloorApplied === true`.
  - Status thresholds: `sufficient` (`psu >= recommended`), `tight` (`load <= psu < recommended` and `psu >= gpuFloor`), `underpowered` (`psu < load` or `psu < gpuFloor`), and `utilizationPercent` rounded integer.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/wattageCalculator.test.mjs`
Expected: FAIL with module not found (`src/shared/wattageCalculator.ts`).

- [ ] **Step 3: Implement `src/shared/wattageCalculator.ts`**

Implement the exact exported interfaces and functions above using pure TypeScript (`import type` only). Parse positive watt values safely with peak selection for ranges (`Math.ceil` on decimals, ignoring `<= 0` or `NaN`), exclude `Recommended PSU` keys from GPU draw parsing, ignore Cooler `TDP Rating`, and clamp RAM stick counts to `1..8`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/wattageCalculator.test.mjs`
Expected: PASS (all tests passing, 0 failures).

---

### Task 2: NorthBridge `BuilderWattageCard` Component & `BuilderView` Integration

**Files:**
- Create: `src/views/components/BuilderWattageCard.tsx`
- Modify: `src/views/BuilderView.tsx`
- Test: `tests/wattageCalculator.test.mjs`

**Interfaces:**
- Consumes: `calculateBuildWattage`, `type BuildWattageSummary`, `type PsuStatus` from `../../shared/wattageCalculator`; `type { Category, Product }` from `../../models/ProductModel`; `type { PortsByPart }` from `../../shared/compatibility`.
- Produces: `export const BuilderWattageCard: React.FC<{ selectedParts: Partial<Record<Category, Product | null>>; portsByPart?: PortsByPart | null }>`

- [ ] **Step 1: Add failing integration check to `tests/wattageCalculator.test.mjs`**

Assert that `src/views/BuilderView.tsx` imports `BuilderWattageCard` and renders `<BuilderWattageCard` inside `.builder-sidebar-col` immediately after `</aside>`, and that `src/views/components/BuilderWattageCard.tsx` uses `calculateBuildWattage`.

- [ ] **Step 2: Run test to verify the new test fails**

Run: `node --test tests/wattageCalculator.test.mjs`
Expected: FAIL on the `BuilderView` integration test.

- [ ] **Step 3: Create `src/views/components/BuilderWattageCard.tsx`**

Build the component using NorthBridge's exact sidebar visual system:
- Outer card class `.wattage-sidebar-card` matching `.builder-sidebar`: `background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1))`, `border: 1px solid rgba(255, 255, 255, 0.12)`, `border-radius: 16px`, `padding: 24px` (`20px` at `<= 600px`).
- Header with title `PSU Wattage` (`20px`, `700`) and subtle status pill (`Sufficient`, `Tight`, `Underpowered`, `No PSU`, or hidden when empty).
- Empty state: concise message prompting the user to pick or generate parts (if a PSU is already picked with no other parts, mentions its detected wattage, e.g., `750W PSU selected — add components to measure load.`).
- Active state:
  - 2-column metric grid (`Est. Load` and `Recommended PSU`) in dark glass sub-tiles (`rgba(255, 255, 255, 0.03)`, `1px solid rgba(255, 255, 255, 0.1)`, `10px` radius).
  - Load meter (`role="progressbar"`) with NorthBridge brand gradient (`linear-gradient(135deg, #1200B7, #5E2B4F)` + `#8CA0FF` glow) when healthy/no-psu, `#fbbf24` when tight, `#f87171` when underpowered, clamped visually to `0–100%` while displaying the real utilization percentage text.
  - Status note explaining PSU headroom (and noting when GPU manufacturer minimum raised the recommendation).
  - Collapsible breakdown toggle (`aria-expanded`) defaulting to collapsed (`Breakdown (N parts · M est.)`), revealing each non-PSU component's category, truncated name, wattage, and `[Spec]` / `[Est.]` badge, plus a brief footnote explaining the +20% headroom and fallback minimum assumptions.

- [ ] **Step 4: Wire `BuilderWattageCard` into `src/views/BuilderView.tsx`**

Memoize `selectedPartsForWattage` from `slots` and render `<BuilderWattageCard selectedParts={selectedPartsForWattage} portsByPart={portsByPart} />` inside `.builder-sidebar-col` immediately after `</aside>`.

- [ ] **Step 5: Run tests to verify pass**

Run: `node --test tests/wattageCalculator.test.mjs`
Expected: PASS.

---

### Task 3: Unify `CalculatorView` & Full Verification

**Files:**
- Modify: `src/views/CalculatorView.tsx:5,165-172,254-258`
- Test: `tests/wattageCalculator.test.mjs`

**Interfaces:**
- Consumes: `calculateRecommendedPsuWattage`, `extractPsuCapacity` from `../shared/wattageCalculator`.

- [ ] **Step 1: Add failing parity test to `tests/wattageCalculator.test.mjs`**

Assert that `src/views/CalculatorView.tsx` imports `calculateRecommendedPsuWattage` and `extractPsuCapacity` from `../shared/wattageCalculator` and does not duplicate `Math.ceil((totalWattage * 1.2) / 50) * 50`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/wattageCalculator.test.mjs`
Expected: FAIL on the `CalculatorView` parity test.

- [ ] **Step 3: Refactor `src/views/CalculatorView.tsx` to use shared helpers**

Import `calculateRecommendedPsuWattage` and `extractPsuCapacity` from `../shared/wattageCalculator`, replace the inline PSU spec regex with `extractPsuCapacity(product)`, and replace the inline `calculatedTDP` math with `calculateRecommendedPsuWattage(totalWattage)`.

- [ ] **Step 4: Run full test suite, linter, and production build**

Run:
1. `node --test tests/*.test.mjs` -> Expected: all test files pass, 0 failures.
2. `npm run lint` -> Expected: 0 errors.
3. `npm run build` -> Expected: `tsc -b && vite build` exits 0.

// Estimated build performance from CPU/GPU benchmark scores (nb_pcparts.pcpart_benchmark_score,
// populated by the weekly nanoreview scrape - see scripts/scrape/benchmarks.mjs).
//
// Uses the geometric mean rather than a plain average or min/max: there's no paired
// CPU+GPU ground-truth performance data to fit a regression against (nanoreview only
// publishes independent per-part scores), so this is a deterministic formula, not a
// trained model. Geometric mean is the standard choice for combining independently-
// normalized benchmark indices into one composite score - it's how SPEC computes its
// CPU composite scores, and rewards balance more than a plain average while (unlike a
// min-based bottleneck formula) not discarding the stronger part's score entirely.
export function estimatePerformanceScore(cpuScore: number, gpuScore: number): number {
  return Math.sqrt(cpuScore * gpuScore);
}

export interface PerformanceTier {
  label: string;
  minScore: number;
  color: string;
  description: string;
}

// Tier bands over nanoreview's 0-100 rating scale (see benchmarks.mjs - these are
// composite "Rating" scores, not ranks). Breakpoints are round numbers rather than
// fit to the current catalog, since the catalog will grow past today's ~29-86 range.
//
// Colors are one hue (blue-violet, matching the app's #4C6EF5 accent) at monotone
// lightness steps - an ordinal ramp, not categorical - validated with the dataviz
// skill's palette validator against this page's dark surface (#0B0714):
// `node scripts/validate_palette.js "#484FA8,#5A63D0,#7C88F0,#9FADF7,#C2CCFB" --mode dark --surface "#0B0714" --ordinal`
export const PERFORMANCE_TIERS: PerformanceTier[] = [
  { label: 'Entry', minScore: 0, color: '#484FA8', description: 'Browsing, office work, everyday tasks' },
  { label: 'Mid-range', minScore: 20, color: '#5A63D0', description: 'General multitasking, light or older-title gaming' },
  { label: 'Performance', minScore: 40, color: '#7C88F0', description: '1080p gaming, creative work' },
  { label: 'High-end', minScore: 60, color: '#9FADF7', description: '1440p or high-refresh gaming, heavy multitasking' },
  { label: 'Enthusiast', minScore: 80, color: '#C2CCFB', description: '4K gaming, professional or creator workloads' },
];

export function getPerformanceTier(score: number): PerformanceTier {
  let tier = PERFORMANCE_TIERS[0];
  for (const t of PERFORMANCE_TIERS) {
    if (score >= t.minScore) tier = t;
  }
  return tier;
}

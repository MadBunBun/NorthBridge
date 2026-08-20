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

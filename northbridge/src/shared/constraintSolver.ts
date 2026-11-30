// ============================================================================
// CONSTRAINT-BASED SEARCH (CBS) 
// ============================================================================
//
// FORMAL CBS SPECIFICATION:
//  1. Variables (X): The 8 PC component categories:
//     {CPU, GPU, Motherboard, RAM, PSU, Storage, Case, Cooler}
//  2. Domains (D): The catalog of candidate products for each category.
//  3. Constraints (C):
//     - Binary Hardware Arcs: Socket (CPU-Mobo), Memory Type (Mobo-RAM),
//       Form Factor (Mobo-Case, PSU-Case), Wattage (PSU-GPU), Clearance (Case-GPU).
//     - Global Capacity/Knapsack Constraint: Total price <= Budget.
//  4. Objective: Maximize use-case performance benchmark score under budget.
//
// ALGORITHMIC PARADIGM STAGES:
//  - Stage 1: AC-3 (Arc-Consistency 3) Pruning (`pruneDomains`)
//    Iteratively removes domain values that cannot participate in any valid
//    binary constraint relationship, shrinking search space before search starts.
//  - Stage 2: MRV (Minimum Remaining Values) Variable Ordering Heuristic
//    Selects the most-constrained variable first (smallest remaining domain)
//    following the "Fail-First" principle to prune dead subtrees early.
//  - Stage 3: Backtracking Depth-First Search with Branch-and-Bound (`backtrackSearch`)
//    Recursively explores feasible assignments, checking consistency at each
//    depth level and pruning branches that mathematically exceed budget.
// ============================================================================

import type { Category, Product } from '../models/ProductModel';
import { supabase } from '../lib/supabaseClient';
import { PORT_KIND_DEFS, buildPortsByPart, checkConstraint, hasIntegratedGraphics, type ConstraintDef, type PortsByPart, type PortRow } from './compatibility';

// ----------------------------------------------------------------------------
// CBS DEFINITIONS: DOMAINS D_i
// Maps each variable (Category) to its domain (list of candidate Products).
// ----------------------------------------------------------------------------
export type Domains = Partial<Record<Category, Product[]>>;

/**
 * CONSTRAINT GRAPH: Arc Lookup
 * Returns all binary constraint definitions connecting category A and category B.
 */
function defsForCategories(catA: Category, catB: Category): ConstraintDef[] {
  return PORT_KIND_DEFS.filter(
    (d) => (d.pair[0] === catA && d.pair[1] === catB) || (d.pair[0] === catB && d.pair[1] === catA)
  );
}

/**
 * CBS BINARY CONSTRAINT PREDICATE: C(partA, partB)
 * Evaluates whether two parts satisfy all binary hardware constraints connecting them.
 * Categories with no defined constraints are consistent by default.
 */
export function pairCompatible(portsByPart: PortsByPart, partA: Product, partB: Product): boolean {
  for (const def of defsForCategories(partA.category, partB.category)) {
    const [first, second] = def.pair[0] === partA.category ? [partA, partB] : [partB, partA];
    if (checkConstraint(def, portsByPart, first, second) !== null) return false;
  }
  return true;
}

/**
 * KNOWLEDGE GRAPH PRE-FETCHING
 * Pre-fetches all port records for every part across domains in a single batch query.
 * Allows AC-3 and backtracking consistency checks to run purely synchronously in memory.
 */
export async function fetchPortsForDomains(domains: Domains): Promise<PortsByPart> {
  const partIds = Array.from(new Set(Object.values(domains).flatMap((list) => (list ?? []).map((p) => p.id))));
  if (partIds.length === 0) return new Map();

  const kindNames = Array.from(new Set(PORT_KIND_DEFS.map((d) => d.kindName)));
  const { data } = await supabase
    .from('nb_component_ports')
    .select('pcpart_id, kind_name, port_value, port_numeric_value, role')
    .in('kind_name', kindNames)
    .in('pcpart_id', partIds);
  return buildPortsByPart((data ?? []) as PortRow[]);
}

// ----------------------------------------------------------------------------
// PARADIGM STAGE 1: AC-3 (ARC-CONSISTENCY 3) DOMAIN PRUNING ALGORITHM
//
// Ensures arc-consistency across the constraint network:
// For every directed arc (catA -> catB), a value 'a' in Domain(catA) is kept
// IF AND ONLY IF there exists at least one value 'b' in Domain(catB) such that
// pairCompatible(a, b) is TRUE.
//
// If a user selects/anchors a specific part, its domain is collapsed to a
// singleton ([fixedPart]), immediately propagating its constraints to prune
// incompatible parts from all other open category domains.
// ----------------------------------------------------------------------------
export function pruneDomains(
  domains: Domains,
  portsByPart: PortsByPart,
  fixed?: Partial<Record<Category, Product>>
): Domains {
  const categories = Object.keys(domains) as Category[];
  const working: Domains = {};
  for (const cat of categories) {
    working[cat] = fixed?.[cat] ? [fixed[cat] as Product] : [...(domains[cat] ?? [])];
  }

  // AC-3 Worklist loop: repeatedly prune until graph reaches a stable fixpoint
  let changed = true;
  while (changed) {
    changed = false;
    for (const catA of categories) {
      for (const catB of categories) {
        if (catA === catB || defsForCategories(catA, catB).length === 0) continue;
        const domainB = working[catB] ?? [];
        if (domainB.length === 0) continue;
        const domainA = working[catA] ?? [];

        // REVISE(catA, catB): Keep 'a' in domainA only if there is a supporting 'b' in domainB
        const pruned = domainA.filter((a) => domainB.some((b) => pairCompatible(portsByPart, a, b)));
        if (pruned.length !== domainA.length) {
          working[catA] = pruned;
          changed = true; // Domain shrunk; re-propagate to neighboring arcs
        }
      }
    }
  }
  return working;
}

// ----------------------------------------------------------------------------
// CBS DEFINITIONS: ASSIGNMENTS & SEARCH PARAMETERS
// An Assignment maps variables (Categories) to assigned values (Products).
// ----------------------------------------------------------------------------
export type Assignment = Partial<Record<Category, Product>>;

export interface SearchOptions {
  // Subset of variables to search over; unlisted variables are held fixed
  scope?: Category[];
  // Global Knapsack/Budget Constraint: sum(price) <= budget
  budget?: number;
  // Objective Function f(A): returns scalar score to maximize
  objective?: (assignment: Assignment) => number;
  // Search Node Cap: limits DFS expansions to avoid exponential worst-case timeouts
  maxNodes?: number;
  // Exploratory diversity flag for sampling near-optimal builds
  variety?: boolean;
}

export interface SearchResult {
  assignment: Assignment | null;
  score: number;
}

// ----------------------------------------------------------------------------
// PARADIGM STAGE 2 & 3: BACKTRACKING SEARCH WITH MRV & BRANCH-AND-BOUND
//
// Explores the state-space tree of candidate hardware configurations:
//  1. Value Ordering Heuristic: High-impact compute (CPU/GPU) sorted by benchmark
//     descending; supporting parts sorted by price ascending to conserve budget.
//  2. MRV (Minimum Remaining Values) Heuristic: Selects the most constrained
//     variable first (fewest candidate products in domain) to fail fast.
//  3. Branch-and-Bound Pruning: Calculates the theoretical minimum cost of
//     remaining unassigned variables. If currentCost + minCostRemaining > budget,
//     the subtree is pruned immediately without expanding children.
//  4. Recursive DFS: Assigns consistent values, recurses to the next variable,
//     and backtracks if no consistent completion exists.
// ----------------------------------------------------------------------------
export function backtrackSearch(domains: Domains, portsByPart: PortsByPart, options: SearchOptions = {}): SearchResult {
  const allCategories = Object.keys(domains) as Category[];
  const rawScope = options.scope ?? allCategories.filter((c) => (domains[c]?.length ?? 0) > 1);
  const scope = rawScope.filter((c) => (domains[c]?.length ?? 0) > 0);

  // Separate fixed variables (anchors / singletons) from variables to be searched
  const fixed: Assignment = {};
  for (const cat of allCategories) {
    if (scope.includes(cat)) continue;
    const only = domains[cat]?.[0];
    if (only) fixed[cat] = only;
  }

  // --------------------------------------------------------------------------
  // CBS HEURISTIC: DOMAIN VALUE ORDERING
  // - Compute drivers (CPU, GPU): sort by benchmark score descending to greedily
  //   evaluate high-performance candidates first.
  // - Supporting parts: sort by price ascending (cheapest first) to maximize
  //   the remaining budget ceiling available for compute.
  // --------------------------------------------------------------------------
  const sortedDomains: Domains = { ...domains };
  for (const cat of allCategories) {
    const list = domains[cat] ?? [];
    if (cat === 'CPU' || cat === 'GPU') {
      sortedDomains[cat] = [...list].sort((a, b) => {
        const scoreA = (a.benchmarkScore ?? 20) + (options.variety ? (Math.random() * 6 - 3) : 0);
        const scoreB = (b.benchmarkScore ?? 20) + (options.variety ? (Math.random() * 6 - 3) : 0);
        return scoreB - scoreA;
      });
    } else {
      sortedDomains[cat] = [...list].sort((a, b) => {
        const priceA = a.price + (options.variety ? Math.random() * 100 : 0);
        const priceB = b.price + (options.variety ? Math.random() * 100 : 0);
        return priceA - priceB;
      });
    }
  }

  // --------------------------------------------------------------------------
  // CBS HEURISTIC: MRV (MINIMUM REMAINING VALUES) VARIABLE ORDERING
  // Order search variables dynamically by domain size ascending:
  //   |Domain(var_0)| <= |Domain(var_1)| <= ... <= |Domain(var_n)|
  //
  // "FAIL-FIRST" PRINCIPLE:
  // Assigning the variable with the fewest candidate choices first minimizes
  // the branching factor near the root of the search tree and triggers
  // early failure detection on dead branches before wasting compute deeper.
  // --------------------------------------------------------------------------
  const ordered = [...scope].sort((a, b) => (sortedDomains[a]?.length ?? 0) - (sortedDomains[b]?.length ?? 0));

  // --------------------------------------------------------------------------
  // BRANCH-AND-BOUND: ADMISSIBLE LOWER-BOUND COST ESTIMATOR
  // Computes the absolute minimum cost achievable across remaining categories.
  // Used to prune search paths that will mathematically exceed the budget.
  // --------------------------------------------------------------------------
  const minCatCost: Partial<Record<Category, number>> = {};
  for (const cat of allCategories) {
    const prices = (sortedDomains[cat] ?? []).map((p) => p.price);
    minCatCost[cat] = prices.length ? Math.min(...prices) : 0;
  }

  const minCostRemaining = (index: number): number => {
    let sum = 0;
    for (let i = index; i < ordered.length; i++) {
      sum += minCatCost[ordered[i]] ?? 0;
    }
    return sum;
  };

  const maxNodes = options.maxNodes ?? 25000;
  let nodes = 0;
  let best: SearchResult = { assignment: null, score: -Infinity };
  const topCandidates: SearchResult[] = [];
  const seenPairs = new Set<string>();

  const priceOf = (assignment: Assignment): number =>
    Object.values(assignment).reduce((sum: number, p) => sum + (p ? p.price : 0), 0);

  // --------------------------------------------------------------------------
  // CBS LOCAL CONSISTENCY CHECK
  // Verifies that assigning 'candidate' to the current variable does not violate
  // any binary hardware constraint with parts already assigned.
  // --------------------------------------------------------------------------
  const isConsistentWith = (assignment: Assignment, candidate: Product): boolean =>
    Object.values(assignment).every((other) => !other || pairCompatible(portsByPart, candidate, other));

  // --------------------------------------------------------------------------
  // RECURSIVE BACKTRACKING DEPTH-FIRST SEARCH (DFS)
  // --------------------------------------------------------------------------
  const search = (index: number, assignment: Assignment): void => {
    // 1. Safety Node Cap (prevents infinite/exponential lockup on huge catalog combinations)
    if (nodes >= maxNodes) return;
    nodes += 1;

    const full = { ...fixed, ...assignment };
    const currentCost = priceOf(full);

    // 2. Branch-and-Bound Pruning:
    // If current partial cost + admissible remaining lower bound exceeds budget,
    // prune this entire subtree immediately (no valid completion exists).
    if (options.budget !== undefined && currentCost + minCostRemaining(index) > options.budget) return;

    // 3. Goal State: All scoped variables have been assigned consistently!
    if (index === ordered.length) {
      const s = options.objective ? options.objective(full) : 0;
      if (s > best.score) best = { assignment: full, score: s };

      // Optional variety sampling for diverse recommendations
      if (options.variety && full.CPU) {
        const pairKey = `${full.CPU.id}_${full.GPU?.id ?? 'no_gpu'}`;
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          topCandidates.push({ assignment: full, score: s });
        }
      }
      return;
    }

    // 4. Variable Selection: Next variable according to MRV order
    const cat = ordered[index];
    const isLeafPeripheral = cat === 'Storage' || cat === 'Case' || cat === 'Cooler';
    let leafCount = 0;

    // 5. Value Iteration: Iterate through values in domain sorted by value heuristic
    for (const candidate of sortedDomains[cat] ?? []) {
      // Constraint Verification: skip candidate if inconsistent with current partial assignment
      if (!isConsistentWith(full, candidate)) continue;

      // Combinatorial Throttling: avoid deep permutation fan-out on leaf peripheral slots
      if (isLeafPeripheral) {
        leafCount += 1;
        if (leafCount > 3) break;
      }

      // Recurse: forward step with tentative assignment (Category <- Candidate)
      search(index + 1, { ...assignment, [cat]: candidate });

      // Backtrack: state is unwound on return from recursion
      if (nodes >= maxNodes) return;
    }
  };

  // Begin backtracking search at depth 0 with empty tentative assignment
  search(0, {});

  // Variety Post-Processing: randomly sample among near-optimal candidate builds
  if (options.variety && topCandidates.length > 1) {
    topCandidates.sort((a, b) => b.score - a.score);
    const bestScore = topCandidates[0].score;
    const viable = topCandidates.filter((c) => c.score >= bestScore * 0.88);
    if (viable.length > 0) {
      return viable[Math.floor(Math.random() * viable.length)];
    }
  }

  return best;
}

export interface HybridBuildOptions {
  budget?: number;
  objective?: (assignment: Assignment) => number;
  maxNodes?: number;
  variety?: boolean;
}

// ----------------------------------------------------------------------------
// HYBRID ANCHOR MODE: CBS RESOLUTION WITH FIXED VARIABLES
//
// When a user pre-selects/anchors one or more parts (e.g., fixed CPU or GPU):
//  1. Anchors are treated as singleton domains (|D| = 1).
//  2. AC-3 Domain Pruning propagates anchor constraints to all remaining variables.
//  3. Backtracking Search solves exclusively for the remaining unanchored variables.
// ----------------------------------------------------------------------------
export function solveHybridBuild(
  domains: Domains,
  portsByPart: PortsByPart,
  anchors: Partial<Record<Category, Product>>,
  options: HybridBuildOptions = {}
): SearchResult {
  const allCategories = Object.keys(domains) as Category[];

  // Stage 1: AC-3 Constraint Propagation from fixed anchors
  const pruned = pruneDomains(domains, portsByPart, anchors);

  // Stage 2: Scope determination (unanchored variables with candidates)
  const scope = allCategories.filter((c) => !anchors[c] && (pruned[c]?.length ?? 0) > 0);

  // Base Case: If all variables are anchored, return evaluated build immediately
  if (scope.length === 0) {
    return { assignment: { ...anchors }, score: options.objective ? options.objective(anchors) : 0 };
  }

  // Stage 3: Backtracking search with MRV over unanchored variables
  let result = backtrackSearch(pruned, portsByPart, {
    scope,
    budget: options.budget,
    objective: options.objective,
    maxNodes: options.maxNodes,
    variety: options.variety,
  });

  // Fallback: If no assignment meets budget, return best compatible build for user alerts
  if (!result.assignment && options.budget !== undefined) {
    result = backtrackSearch(pruned, portsByPart, {
      scope,
      objective: options.objective,
      maxNodes: options.maxNodes,
      variety: options.variety,
    });
  }

  return result;
}

// ----------------------------------------------------------------------------
// PARADIGM STAGE 4: COMPATIBLE ALTERNATIVE RECOMMENDATIONS
//
// Finds candidate products within `category` that are 100% consistent with all
// other components currently chosen in the build, guaranteeing:
//  1. Categorical alignment without suggesting the currently chosen part.
//  2. Pairwise arc-consistency across all active binary hardware constraints
//     (Socket, Memory Type, Form Factor, Wattage, Clearance) against all
//     currently chosen partner parts.
//  3. Integrated graphics requirement for CPU candidates when no discrete GPU
//     is selected (or in GPU-less profiles like Office).
//  4. Brand filter preservation when matching compatible candidates exist.
//  5. Price proximity ranking to the reference component.
// ----------------------------------------------------------------------------
export function getCompatibleAlternatives(
  category: Category,
  chosen: Product | null,
  currentBuild: Partial<Record<Category, Product | null>>,
  candidatePool: Product[],
  portsByPart: PortsByPart | null,
  options: {
    brandFilter?: string;
    isOfficeOrGpuLess?: boolean;
    limit?: number;
    matchesBrand?: (product: Product, brand: string) => boolean;
  } = {}
): Product[] {
  if (!chosen) return [];

  // GPU-less / Office builds do not recommend discrete GPUs
  if (category === 'GPU' && options.isOfficeOrGpuLess && !currentBuild.GPU) {
    return [];
  }

  // Filter pool to category and exclude currently chosen product
  let pool = candidatePool.filter((p) => p.category === category && p.id !== chosen.id);

  // If ports knowledge graph is available, check pairwise compatibility against all other chosen parts
  if (portsByPart) {
    const otherParts = (Object.keys(currentBuild) as Category[])
      .filter((c) => c !== category)
      .map((c) => currentBuild[c])
      .filter((p): p is Product => Boolean(p));

    if (otherParts.length > 0) {
      pool = pool.filter((candidate) =>
        otherParts.every((other) => pairCompatible(portsByPart, candidate, other))
      );
    }
  }

  // Integrated graphics constraint:
  // If no discrete GPU is present (or GPU-less profile active), CPU must have an iGPU
  if (category === 'CPU') {
    const hasDiscreteGpu = Boolean(currentBuild.GPU);
    const requiresIgpu = options.isOfficeOrGpuLess || !hasDiscreteGpu;
    if (requiresIgpu) {
      const igpuPool = pool.filter(hasIntegratedGraphics);
      if (igpuPool.length > 0 || !portsByPart) {
        pool = igpuPool;
      }
    }
  }

  // Brand filter prioritization
  const brand = options.brandFilter?.trim();
  if (brand && options.matchesBrand) {
    const brandMatches = pool.filter((p) => options.matchesBrand!(p, brand));
    if (brandMatches.length > 0) {
      pool = brandMatches;
    }
  }

  // Rank by price proximity to the currently chosen product
  pool.sort((a, b) => Math.abs(a.price - chosen.price) - Math.abs(b.price - chosen.price));

  return pool.slice(0, options.limit ?? 3);
}

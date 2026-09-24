// CSP solver core, built directly on the pairwise constraint predicate in
// compatibility.ts so "is this pair compatible" is defined exactly once and
// shared between live compatibility checking, live domain pruning, and
// build search/generation.
//
// Two pieces:
//  - pruneDomains: AC-3-style arc-consistency - repeatedly drops candidates
//    from one category's domain that have zero compatible partner left in
//    some other category's domain, until nothing more can be dropped. Used
//    both to filter picker suggestions live and to shrink the search space
//    before backtrackSearch runs.
//  - backtrackSearch: MRV-ordered backtracking over the (already-pruned)
//    domains, either scoped to a subset of categories (others held fixed -
//    "find a compatible alternative for just this slot") or the full set
//    ("generate a whole build"), optionally maximizing an objective under a
//    budget.

import type { Category, Product } from '../models/ProductModel';
import { supabase } from '../lib/supabaseClient';
import { PORT_KIND_DEFS, buildPortsByPart, checkConstraint, type ConstraintDef, type PortsByPart, type PortRow } from './compatibility';

export type Domains = Partial<Record<Category, Product[]>>;

function defsForCategories(catA: Category, catB: Category): ConstraintDef[] {
  return PORT_KIND_DEFS.filter(
    (d) => (d.pair[0] === catA && d.pair[1] === catB) || (d.pair[0] === catB && d.pair[1] === catA)
  );
}

// Categories with no defined constraint between them are compatible by
// default (e.g. RAM vs GPU) - the graph only asserts positive/negative facts
// for kinds it actually tracks, same convention as checkConstraint itself.
export function pairCompatible(portsByPart: PortsByPart, partA: Product, partB: Product): boolean {
  for (const def of defsForCategories(partA.category, partB.category)) {
    const [first, second] = def.pair[0] === partA.category ? [partA, partB] : [partB, partA];
    if (checkConstraint(def, portsByPart, first, second) !== null) return false;
  }
  return true;
}

// Batched nb_component_ports fetch covering every part across every domain,
// so pairCompatible can run synchronously (no per-pair network calls) during
// pruning/search.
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

// Arc-consistency pruning. `fixed` (already-chosen parts, e.g. from the
// builder's current selections) collapse that category to a singleton
// domain so their constraints propagate to every other category.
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

  let changed = true;
  while (changed) {
    changed = false;
    for (const catA of categories) {
      for (const catB of categories) {
        if (catA === catB || defsForCategories(catA, catB).length === 0) continue;
        const domainB = working[catB] ?? [];
        if (domainB.length === 0) continue;
        const domainA = working[catA] ?? [];
        const pruned = domainA.filter((a) => domainB.some((b) => pairCompatible(portsByPart, a, b)));
        if (pruned.length !== domainA.length) {
          working[catA] = pruned;
          changed = true;
        }
      }
    }
  }
  return working;
}

export type Assignment = Partial<Record<Category, Product>>;

export interface SearchOptions {
  // Categories to actually search over; every other category present in
  // `domains` is treated as fixed to its (assumed singleton) domain entry.
  // Defaults to every category with more than one candidate.
  scope?: Category[];
  // Total price across the full assignment (fixed + searched) must not
  // exceed this.
  budget?: number;
  // Maximized over the full assignment (fixed + searched parts). Defaults to
  // 0 for every candidate, which makes search return the first feasible
  // assignment found under MRV ordering.
  objective?: (assignment: Assignment) => number;
  // Depth-first node cap so a large, weakly-pruned catalog can't make this
  // hang - search degrades from "optimal" to "best found so far" past this,
  // which is consistent with the tool's existing performance *estimate*
  // framing rather than a guaranteed-exhaustive optimizer.
  maxNodes?: number;
  // When true, enables exploratory tie-breaking / diversity among near-optimal builds
  variety?: boolean;
}

export interface SearchResult {
  assignment: Assignment | null;
  score: number;
}

export function backtrackSearch(domains: Domains, portsByPart: PortsByPart, options: SearchOptions = {}): SearchResult {
  const allCategories = Object.keys(domains) as Category[];
  const rawScope = options.scope ?? allCategories.filter((c) => (domains[c]?.length ?? 0) > 1);
  const scope = rawScope.filter((c) => (domains[c]?.length ?? 0) > 0);

  const fixed: Assignment = {};
  for (const cat of allCategories) {
    if (scope.includes(cat)) continue;
    const only = domains[cat]?.[0];
    if (only) fixed[cat] = only;
  }

  // Value ordering heuristic:
  // - CPU & GPU: sort by benchmark score descending (with subtle jitter when variety=true)
  // - Supporting categories: sort by price ascending (cheapest first) to leave maximum budget for compute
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

  // MRV: search the most-constrained (fewest-candidate) category first
  const ordered = [...scope].sort((a, b) => (sortedDomains[a]?.length ?? 0) - (sortedDomains[b]?.length ?? 0));

  // Branch-and-bound lower bound: compute minimum candidate price for each category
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

  const isConsistentWith = (assignment: Assignment, candidate: Product): boolean =>
    Object.values(assignment).every((other) => !other || pairCompatible(portsByPart, candidate, other));

  const search = (index: number, assignment: Assignment): void => {
    if (nodes >= maxNodes) return;
    nodes += 1;

    const full = { ...fixed, ...assignment };
    const currentCost = priceOf(full);

    // Branch and bound: prune if mathematically impossible for remaining parts to fit within budget
    if (options.budget !== undefined && currentCost + minCostRemaining(index) > options.budget) return;

    if (index === ordered.length) {
      const s = options.objective ? options.objective(full) : 0;
      if (s > best.score) best = { assignment: full, score: s };

      if (options.variety && full.CPU) {
        const pairKey = `${full.CPU.id}_${full.GPU?.id ?? 'no_gpu'}`;
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          topCandidates.push({ assignment: full, score: s });
        }
      }
      return;
    }

    const cat = ordered[index];
    const isLeafPeripheral = cat === 'Storage' || cat === 'Case' || cat === 'Cooler';
    let leafCount = 0;

    for (const candidate of sortedDomains[cat] ?? []) {
      if (!isConsistentWith(full, candidate)) continue;

      // Prevent combinatorial blowout at leaf peripheral categories that don't affect objective score
      if (isLeafPeripheral) {
        leafCount += 1;
        if (leafCount > 3) break;
      }

      search(index + 1, { ...assignment, [cat]: candidate });
      if (nodes >= maxNodes) return;
    }
  };

  search(0, {});

  // If variety is requested and multiple viable builds were discovered, randomly pick from top tier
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

// Hybrid Anchor Mode: solves for remaining empty/unanchored slots
// while keeping user-selected anchor components strictly fixed.
export function solveHybridBuild(
  domains: Domains,
  portsByPart: PortsByPart,
  anchors: Partial<Record<Category, Product>>,
  options: HybridBuildOptions = {}
): SearchResult {
  const allCategories = Object.keys(domains) as Category[];
  // AC-3 domain pruning: propagates constraints from fixed anchors to all open candidate pools
  const pruned = pruneDomains(domains, portsByPart, anchors);

  // Scope: only search over unanchored categories that actually have candidate parts
  const scope = allCategories.filter((c) => !anchors[c] && (pruned[c]?.length ?? 0) > 0);

  // If all categories are anchored, return current assignment
  if (scope.length === 0) {
    return { assignment: { ...anchors }, score: options.objective ? options.objective(anchors) : 0 };
  }

  // Backtracking search over unanchored categories maximizing performance within budget
  let result = backtrackSearch(pruned, portsByPart, {
    scope,
    budget: options.budget,
    objective: options.objective,
    maxNodes: options.maxNodes,
    variety: options.variety,
  });

  // If strict budget fails, fall back to best compatible without budget so the over-budget banner can alert the user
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

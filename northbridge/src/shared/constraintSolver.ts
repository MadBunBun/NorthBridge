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
}

export interface SearchResult {
  assignment: Assignment | null;
  score: number;
}

export function backtrackSearch(domains: Domains, portsByPart: PortsByPart, options: SearchOptions = {}): SearchResult {
  const allCategories = Object.keys(domains) as Category[];
  const scope = options.scope ?? allCategories.filter((c) => (domains[c]?.length ?? 0) > 1);

  const fixed: Assignment = {};
  for (const cat of allCategories) {
    if (scope.includes(cat)) continue;
    const only = domains[cat]?.[0];
    if (only) fixed[cat] = only;
  }

  // MRV: search the most-constrained (fewest-candidate) category first, so
  // infeasible branches are pruned as early as possible.
  const ordered = [...scope].sort((a, b) => (domains[a]?.length ?? 0) - (domains[b]?.length ?? 0));

  const maxNodes = options.maxNodes ?? 20000;
  let nodes = 0;
  let best: SearchResult = { assignment: null, score: -Infinity };

  const priceOf = (assignment: Assignment): number =>
    Object.values(assignment).reduce((sum: number, p) => sum + (p ? p.price : 0), 0);

  const isConsistentWith = (assignment: Assignment, candidate: Product): boolean =>
    Object.values(assignment).every((other) => !other || pairCompatible(portsByPart, candidate, other));

  const search = (index: number, assignment: Assignment): void => {
    if (nodes >= maxNodes) return;
    nodes += 1;

    const full = { ...fixed, ...assignment };
    if (options.budget !== undefined && priceOf(full) > options.budget) return;

    if (index === ordered.length) {
      const s = options.objective ? options.objective(full) : 0;
      if (s > best.score) best = { assignment: full, score: s };
      return;
    }

    const cat = ordered[index];
    for (const candidate of domains[cat] ?? []) {
      if (!isConsistentWith(full, candidate)) continue;
      search(index + 1, { ...assignment, [cat]: candidate });
      if (nodes >= maxNodes) return;
    }
  };

  search(0, {});
  return best;
}

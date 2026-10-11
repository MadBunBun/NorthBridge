// Generalized compatibility checking against the nb_port_kinds /
// nb_component_ports knowledge graph (see the schema comment in
// supabase/migrations/20260813_northbridge_erd_schema.sql and the comparator
// extension in 20260823_csp_constraint_kinds.sql). Replaces what used to be
// three hardcoded checks in useBuilderViewModel (Socket via the graph,
// Memory Type via a raw spec-string compare, PSU wattage via regex) with one
// data-driven list of constraints, each backed by a single batched graph
// query. This is also the pairwise predicate the CSP solver
// (constraintSolver.ts) prunes and searches with, so it's defined once here.

import type { Category, Product } from '../models/ProductModel';

export interface PortRecord {
  value: string;
  numeric: number | null;
  role: 'supply' | 'demand' | null;
}

export type PortRow = {
  pcpart_id: string;
  kind_name: string;
  port_value: string;
  port_numeric_value: number | null;
  role: string | null;
};

// pcpart_id -> kind_name -> every row that part has for that kind (plural,
// since e.g. a Case can assert multiple Form Factor values it supports).
export type PortsByPart = Map<string, Map<string, PortRecord[]>>;

export function buildPortsByPart(rows: PortRow[]): PortsByPart {
  const result: PortsByPart = new Map();
  for (const row of rows) {
    if (!result.has(row.pcpart_id)) result.set(row.pcpart_id, new Map());
    const byKind = result.get(row.pcpart_id)!;
    if (!byKind.has(row.kind_name)) byKind.set(row.kind_name, []);
    byKind.get(row.kind_name)!.push({
      value: row.port_value,
      numeric: row.port_numeric_value,
      role: row.role === 'supply' || row.role === 'demand' ? row.role : null,
    });
  }
  return result;
}

interface MismatchDetail {
  valueA?: string;
  valueB?: string;
  supplyPart?: Product;
  demandPart?: Product;
  supplyValue?: number;
  demandValue?: number;
}

export interface ConstraintDef {
  kindName: string;
  comparator: 'eq' | 'gte' | 'lte';
  pair: [Category, Category];
  describeMismatch: (partA: Product, partB: Product, detail: MismatchDetail) => string;
}

// ----------------------------------------------------------------------------
// CSP CONSTRAINT GRAPH: BINARY CONSTRAINTS C(X_i, X_j)
// Defines the arcs of the constraint network connecting pairs of hardware categories.
// These arcs are directly evaluated by AC-3 domain pruning and Backtracking search.
// ----------------------------------------------------------------------------
export const PORT_KIND_DEFS: ConstraintDef[] = [
  {
    kindName: 'Socket',
    comparator: 'eq',
    pair: ['CPU', 'Motherboard'],
    describeMismatch: (cpu, mobo, { valueA, valueB }) =>
      `${cpu.name} uses socket ${valueA}, but ${mobo.name} uses socket ${valueB}.`,
  },
  {
    kindName: 'Memory Type',
    comparator: 'eq',
    pair: ['Motherboard', 'RAM'],
    describeMismatch: (mobo, ram, { valueA, valueB }) =>
      `${mobo.name} takes ${valueA} memory, but ${ram.name} is ${valueB}.`,
  },
  {
    kindName: 'Form Factor',
    comparator: 'eq',
    pair: ['Motherboard', 'Case'],
    describeMismatch: (mobo, pcCase, { valueA }) =>
      `${mobo.name} is ${valueA} form factor, but ${pcCase.name} doesn't list ${valueA} among its supported form factors.`,
  },
  {
    kindName: 'Form Factor',
    comparator: 'eq',
    pair: ['PSU', 'Case'],
    describeMismatch: (psu, pcCase, { valueA }) =>
      `${psu.name} is ${valueA} form factor, but ${pcCase.name} doesn't list ${valueA} among its supported form factors.`,
  },
  {
    kindName: 'Wattage',
    comparator: 'gte',
    pair: ['PSU', 'GPU'],
    describeMismatch: (_psu, _gpu, { supplyPart, demandPart, supplyValue, demandValue }) =>
      `${demandPart!.name} recommends a ${demandValue}W power supply, but your selected PSU (${supplyPart!.name}) is only ${supplyValue}W.`,
  },
  {
    kindName: 'GPU Clearance',
    comparator: 'gte',
    pair: ['Case', 'GPU'],
    describeMismatch: (_pcCase, _gpu, { supplyPart, demandPart, supplyValue, demandValue }) =>
      `${demandPart!.name} is ${demandValue}mm long, but ${supplyPart!.name} only clears up to ${supplyValue}mm of GPU length.`,
  },
];

// Returns null both when the constraint is satisfied AND when there isn't
// enough graph data on one side to judge it - same precision-over-recall
// convention as the rest of this pipeline (missing data is never treated as
// a violation).
// ----------------------------------------------------------------------------
// CSP CONSTRAINT CONSISTENCY CHECKER:
// Evaluates whether two assigned parts satisfy a specific binary constraint arc.
// Returns null if consistent (satisfied), or a human-readable violation message.
// ----------------------------------------------------------------------------
export function checkConstraint(
  def: ConstraintDef,
  portsByPart: PortsByPart,
  partA: Product,
  partB: Product
): string | null {
  const recordsA = portsByPart.get(partA.id)?.get(def.kindName) ?? [];
  const recordsB = portsByPart.get(partB.id)?.get(def.kindName) ?? [];
  if (recordsA.length === 0 || recordsB.length === 0) return null;

  if (def.comparator === 'eq') {
    const valuesB = new Set(recordsB.map((r) => r.value));
    if (recordsA.some((r) => valuesB.has(r.value))) return null;
    return def.describeMismatch(partA, partB, { valueA: recordsA[0].value, valueB: recordsB[0].value });
  }

  // gte/lte: find whichever rows on either part are tagged supply/demand for
  // this kind - the constraint doesn't care which of partA/partB happens to
  // be which role (e.g. PSU is supply and GPU is demand for Wattage,
  // regardless of pair order).
  const allRecords = [
    ...recordsA.map((r) => ({ ...r, part: partA })),
    ...recordsB.map((r) => ({ ...r, part: partB })),
  ];
  const supply = allRecords.find((r) => r.role === 'supply' && r.numeric !== null);
  const demand = allRecords.find((r) => r.role === 'demand' && r.numeric !== null);
  if (!supply || !demand) return null;

  const ok = def.comparator === 'gte' ? supply.numeric! >= demand.numeric! : supply.numeric! <= demand.numeric!;
  if (ok) return null;
  return def.describeMismatch(partA, partB, {
    supplyPart: supply.part,
    demandPart: demand.part,
    supplyValue: supply.numeric!,
    demandValue: demand.numeric!,
  });
}

export interface ApplicableConstraint {
  def: ConstraintDef;
  partA: Product;
  partB: Product;
}

// Which of PORT_KIND_DEFS actually apply given the parts currently selected
// (both sides of the pair must be filled in).
export function applicableConstraints(
  selectedParts: Record<string, Product | null | undefined>
): ApplicableConstraint[] {
  const result: ApplicableConstraint[] = [];
  for (const def of PORT_KIND_DEFS) {
    const partA = selectedParts[def.pair[0]];
    const partB = selectedParts[def.pair[1]];
    if (partA && partB) result.push({ def, partA, partB });
  }
  return result;
}

/**
 * Detects whether a CPU has integrated graphics (iGPU) based on
 * explicit spec attributes or industry naming conventions (Intel / AMD).
 */
export function hasIntegratedGraphics(cpu: Product | null | undefined): boolean {
  if (!cpu || cpu.category !== 'CPU') return false;

  // 1. Check explicit specifications map
  if (cpu.specs) {
    for (const [key, value] of Object.entries(cpu.specs)) {
      if (/integrated\s*graphics|igpu|graphics/i.test(key)) {
        const v = value.trim().toLowerCase();
        if (/^(no|none|false|discrete\s*gpu|n\/?a)/i.test(v)) return false;
        if (/^(yes|intel|radeon|vega|uhd|iris|arc|m\d|apple)/i.test(v)) return true;
      }
    }
  }

  const name = cpu.name.toUpperCase();

  // 2. AMD Ryzen naming rules:
  // - AMD G-series / GE-series APUs (e.g., 5600G, 5700G, 8500G, 8600G, 8700G, 3200G, 3400G, 4600G, Athlon 3000G)
  if (/RYZEN\s*[3579]?\s*\d{4}G[E]?\b/i.test(name) || /ATHLON\s*\d{3,4}G[E]?\b/i.test(name)) {
    return true;
  }
  // - AMD Ryzen 7000 / 9000 series on AM5 (7600, 7600X, 7700X, 7800X3D, 7900X, 7950X, 9600X, 9700X, 9950X)
  //   Almost all have built-in RDNA2 display output, EXCEPT the 'F' suffix (7500F).
  if (/RYZEN\s*[3579]?\s*[79]\d{3}F\b/i.test(name)) {
    return false;
  }
  if (/RYZEN\s*[3579]?\s*[79]\d{3}/i.test(name)) {
    return true;
  }
  // - Older AM4 Ryzen (Ryzen 1000, 2000, 3000, 5000 non-G, Threadripper) lack integrated graphics
  if (/RYZEN/i.test(name)) {
    return false;
  }

  // 3. Intel Core naming rules:
  // - 'F' or 'KF' suffix requires a discrete GPU (e.g. 12400F, 13400F, 13600KF, 14700KF)
  if (/\bI[3579][\s-]?\d{4,5}K?F\b/i.test(name) || /\b\d{4,5}K?F\b/i.test(name)) {
    return false;
  }
  // - Standard Core i3 / i5 / i7 / i9, Core Ultra, Pentium Gold, Celeron have integrated Intel UHD / Iris / Arc
  if (/\bI[3579][\s-]?\d{4,5}/i.test(name) || /CORE\s*ULTRA/i.test(name) || /PENTIUM/i.test(name) || /CELERON/i.test(name)) {
    return true;
  }

  return false;
}

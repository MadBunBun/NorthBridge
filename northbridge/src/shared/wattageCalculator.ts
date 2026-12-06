import type { Category, Product } from '../models/ProductModel';
import type { PortsByPart } from './compatibility';

export type LoadCategory = Exclude<Category, 'PSU'>;
export type WattageSource = 'spec' | 'assumed';
export type PsuStatus = 'empty' | 'no-psu' | 'sufficient' | 'tight' | 'underpowered';

export interface ComponentWattageEstimate {
  category: LoadCategory;
  productName: string;
  watts: number;
  source: WattageSource;
  reason: string;
}

export interface BuildWattageSummary {
  estimatedLoadWatts: number;
  headroomPsuWatts: number;
  gpuRecommendedPsuWatts: number | null;
  recommendedPsuWatts: number;
  gpuFloorApplied: boolean;
  psuCapacityWatts: number | null;
  psuName: string | null;
  psuStatus: PsuStatus;
  utilizationPercent: number | null;
  items: ComponentWattageEstimate[];
  specCount: number;
  assumedCount: number;
}

export const LOAD_CATEGORIES: readonly LoadCategory[] = [
  'CPU',
  'GPU',
  'Motherboard',
  'RAM',
  'Storage',
  'Cooler',
  'Case',
];

export const DEFAULT_COMPONENT_WATTS: Record<LoadCategory, number> = {
  CPU: 65,
  GPU: 150,
  Motherboard: 50,
  RAM: 8,
  Storage: 5,
  Cooler: 10,
  Case: 12,
};

const MAX_REASONABLE_WATTS = 2500;
const RAM_WATTS_PER_STICK = 4;

/**
 * Adds 20% transient headroom and rounds up to the nearest 50W increment.
 * Shared across BuilderView and CalculatorView.
 */
export function calculateRecommendedPsuWattage(totalWatts: number): number {
  if (!Number.isFinite(totalWatts) || totalWatts <= 0) return 0;
  return Math.ceil((totalWatts * 1.2) / 50) * 50;
}

function parsePeakWatts(raw: string, allowBareNumber = false): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const explicitMatches = Array.from(trimmed.matchAll(/(\d+(?:\.\d+)?)\s*W(?:atts?)?\b/gi))
    .map((m) => Number(m[1]))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= MAX_REASONABLE_WATTS);

  if (explicitMatches.length > 0) {
    return Math.ceil(Math.max(...explicitMatches));
  }

  if (allowBareNumber) {
    const bareMatches = Array.from(trimmed.matchAll(/\b(\d+(?:\.\d+)?)\b/g))
      .map((m) => Number(m[1]))
      .filter((n) => Number.isFinite(n) && n > 0 && n <= MAX_REASONABLE_WATTS);
    if (bareMatches.length > 0) {
      return Math.ceil(Math.max(...bareMatches));
    }
  }

  return null;
}

function parsePsuWattageText(raw: string, allowBareNumber = false): number | null {
  if (!raw) return null;
  const explicitMatches = Array.from(raw.matchAll(/(?<!\d)(\d{3,4})\s*W(?:atts?)?\b/gi))
    .map((m) => Number(m[1]))
    .filter((val) => Number.isFinite(val) && val >= 150 && val <= MAX_REASONABLE_WATTS);
  if (explicitMatches.length > 0) {
    return Math.round(Math.max(...explicitMatches));
  }
  if (allowBareNumber) {
    const bare = raw.trim().match(/^(\d{3,4})$/);
    if (bare) {
      const val = Number(bare[1]);
      if (Number.isFinite(val) && val >= 150 && val <= MAX_REASONABLE_WATTS) return Math.round(val);
    }
  }
  return null;
}

/**
 * Extracts a PSU's rated wattage capacity from the port knowledge graph,
 * specs bag, or product name.
 */
export function extractPsuCapacity(
  psu: Product | null | undefined,
  portsByPart?: PortsByPart | null
): number | null {
  if (!psu) return null;

  const portRecords = portsByPart?.get(psu.id)?.get('Wattage') ?? [];
  const supplyPort = portRecords.find((r) => r.role === 'supply' && r.numeric !== null && r.numeric > 0);
  if (supplyPort && supplyPort.numeric !== null) {
    return Math.round(supplyPort.numeric);
  }

  const specs = psu.specs ?? {};
  for (const [key, value] of Object.entries(specs)) {
    if (/wattage|capacity|output|power/i.test(key)) {
      const parsed = parsePsuWattageText(value, true);
      if (parsed !== null) return parsed;
    }
  }

  for (const value of Object.values(specs)) {
    const parsed = parsePsuWattageText(value, false);
    if (parsed !== null) return parsed;
  }

  return parsePsuWattageText(psu.name, false);
}

/**
 * Extracts a GPU's manufacturer-recommended PSU wattage (used as a minimum
 * PSU floor, never added to raw component draw).
 */
export function extractGpuRecommendedPsu(
  gpu: Product | null | undefined,
  portsByPart?: PortsByPart | null
): number | null {
  if (!gpu) return null;

  const portRecords = portsByPart?.get(gpu.id)?.get('Wattage') ?? [];
  const demandPort = portRecords.find((r) => r.role === 'demand' && r.numeric !== null && r.numeric > 0);
  if (demandPort && demandPort.numeric !== null) {
    return Math.round(demandPort.numeric);
  }

  const specs = gpu.specs ?? {};
  for (const [key, value] of Object.entries(specs)) {
    if (/recommended\s*psu|min(?:imum)?\s*psu|psu\s*req/i.test(key)) {
      const parsed = parsePsuWattageText(value, true);
      if (parsed !== null) return parsed;
    }
  }

  return null;
}

function detectRamStickCount(product: Product): number | null {
  const specs = product.specs ?? {};
  const candidates = [
    specs.Modules,
    specs.Capacity,
    specs['Kit Configuration'],
    product.name,
  ].filter((v): v is string => Boolean(v));

  for (const text of candidates) {
    const kitMatch = text.match(/\b([1-8])\s*x\s*\d+\s*GB?\b/i);
    if (kitMatch) {
      return Number(kitMatch[1]);
    }
  }

  if (specs.Modules) {
    const bareMatch = specs.Modules.trim().match(/^([1-8])$/);
    if (bareMatch) return Number(bareMatch[1]);
  }

  return null;
}

/**
 * Estimates electrical power draw (in watts) for a single non-PSU component,
 * using explicit TDP/power specs when available and transparent minimum
 * baselines otherwise.
 */
export function estimateComponentWattage(
  category: LoadCategory,
  product: Product
): ComponentWattageEstimate {
  const specs = product.specs ?? {};

  if (category === 'CPU') {
    for (const [key, value] of Object.entries(specs)) {
      if (/\btdp\b|power\s*(consumption|draw)/i.test(key)) {
        const parsed = parsePeakWatts(value, true);
        if (parsed !== null) {
          return {
            category,
            productName: product.name,
            watts: parsed,
            source: 'spec',
            reason: `From CPU ${key} spec`,
          };
        }
      }
    }
    return {
      category,
      productName: product.name,
      watts: DEFAULT_COMPONENT_WATTS.CPU,
      source: 'assumed',
      reason: 'Default CPU baseline (no TDP spec)',
    };
  }

  if (category === 'GPU') {
    for (const [key, value] of Object.entries(specs)) {
      if (/recommended\s*psu|psu/i.test(key)) continue;
      if (/\b(tdp|tgp|tbp)\b|power\s*(consumption|draw)|board\s*power/i.test(key)) {
        const parsed = parsePeakWatts(value, true);
        if (parsed !== null) {
          return {
            category,
            productName: product.name,
            watts: parsed,
            source: 'spec',
            reason: `From GPU ${key} spec`,
          };
        }
      }
    }
    return {
      category,
      productName: product.name,
      watts: DEFAULT_COMPONENT_WATTS.GPU,
      source: 'assumed',
      reason: 'Default discrete GPU baseline (no TDP spec)',
    };
  }

  if (category === 'Motherboard') {
    return {
      category,
      productName: product.name,
      watts: DEFAULT_COMPONENT_WATTS.Motherboard,
      source: 'assumed',
      reason: 'Standard motherboard baseline',
    };
  }

  if (category === 'RAM') {
    const sticks = detectRamStickCount(product);
    if (sticks !== null) {
      return {
        category,
        productName: product.name,
        watts: sticks * RAM_WATTS_PER_STICK,
        source: 'assumed',
        reason: `Estimated ${sticks} × ${RAM_WATTS_PER_STICK}W per module`,
      };
    }
    return {
      category,
      productName: product.name,
      watts: DEFAULT_COMPONENT_WATTS.RAM,
      source: 'assumed',
      reason: 'Default 2-stick RAM baseline',
    };
  }

  if (category === 'Storage') {
    const combined = [
      product.name,
      specs.Type ?? '',
      specs.Interface ?? '',
      specs['Form Factor'] ?? '',
    ].join(' ');

    if (/nvme|m\.2/i.test(combined)) {
      return {
        category,
        productName: product.name,
        watts: 9,
        source: 'assumed',
        reason: 'NVMe / M.2 SSD baseline',
      };
    }
    if (/\bhdd\b|hard\s*drive|3\.5/i.test(combined)) {
      return {
        category,
        productName: product.name,
        watts: 15,
        source: 'assumed',
        reason: '3.5" HDD baseline',
      };
    }
    return {
      category,
      productName: product.name,
      watts: DEFAULT_COMPONENT_WATTS.Storage,
      source: 'assumed',
      reason: 'SATA SSD / storage baseline',
    };
  }

  if (category === 'Cooler') {
    // Intentionally ignores specs['TDP Rating'], which is thermal cooling capacity, not electrical draw.
    const combined = `${product.name} ${specs.Type ?? ''}`;
    if (/liquid|aio|water/i.test(combined)) {
      return {
        category,
        productName: product.name,
        watts: 15,
        source: 'assumed',
        reason: 'AIO / liquid cooler pump & fans baseline',
      };
    }
    return {
      category,
      productName: product.name,
      watts: DEFAULT_COMPONENT_WATTS.Cooler,
      source: 'assumed',
      reason: 'Air cooler fan baseline',
    };
  }

  return {
    category: 'Case',
    productName: product.name,
    watts: DEFAULT_COMPONENT_WATTS.Case,
    source: 'assumed',
    reason: 'Case fans & front I/O baseline',
  };
}

/**
 * Computes full-build wattage load, 20%-headroom PSU recommendation (floored by
 * GPU manufacturer minimum when higher), and selected PSU headroom status.
 */
export function calculateBuildWattage(
  selectedParts: Partial<Record<Category, Product | null>>,
  portsByPart?: PortsByPart | null
): BuildWattageSummary {
  const items: ComponentWattageEstimate[] = [];
  for (const cat of LOAD_CATEGORIES) {
    const part = selectedParts[cat];
    if (!part) continue;
    items.push(estimateComponentWattage(cat, part));
  }

  const psu = selectedParts.PSU ?? null;
  const psuCapacityWatts = extractPsuCapacity(psu, portsByPart);
  const psuName = psu ? psu.name : null;

  if (items.length === 0) {
    return {
      estimatedLoadWatts: 0,
      headroomPsuWatts: 0,
      gpuRecommendedPsuWatts: null,
      recommendedPsuWatts: 0,
      gpuFloorApplied: false,
      psuCapacityWatts,
      psuName,
      psuStatus: 'empty',
      utilizationPercent: null,
      items: [],
      specCount: 0,
      assumedCount: 0,
    };
  }

  const estimatedLoadWatts = items.reduce((sum, item) => sum + item.watts, 0);
  const headroomPsuWatts = calculateRecommendedPsuWattage(estimatedLoadWatts);
  const gpuRecommendedPsuWatts = extractGpuRecommendedPsu(selectedParts.GPU, portsByPart);
  const gpuFloorApplied =
    gpuRecommendedPsuWatts !== null && gpuRecommendedPsuWatts > headroomPsuWatts;
  const recommendedPsuWatts = gpuFloorApplied
    ? gpuRecommendedPsuWatts!
    : headroomPsuWatts;

  const specCount = items.filter((i) => i.source === 'spec').length;
  const assumedCount = items.length - specCount;

  let psuStatus: PsuStatus;
  let utilizationPercent: number | null = null;

  if (psuCapacityWatts === null) {
    psuStatus = 'no-psu';
  } else {
    utilizationPercent = Math.round((estimatedLoadWatts / psuCapacityWatts) * 100);
    const belowGpuFloor =
      gpuRecommendedPsuWatts !== null && psuCapacityWatts < gpuRecommendedPsuWatts;
    if (psuCapacityWatts < estimatedLoadWatts || belowGpuFloor) {
      psuStatus = 'underpowered';
    } else if (psuCapacityWatts < recommendedPsuWatts) {
      psuStatus = 'tight';
    } else {
      psuStatus = 'sufficient';
    }
  }

  return {
    estimatedLoadWatts,
    headroomPsuWatts,
    gpuRecommendedPsuWatts,
    recommendedPsuWatts,
    gpuFloorApplied,
    psuCapacityWatts,
    psuName,
    psuStatus,
    utilizationPercent,
    items,
    specCount,
    assumedCount,
  };
}

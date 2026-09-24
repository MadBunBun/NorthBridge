import type { Product } from '../models/ProductModel';
import type { Assignment } from './constraintSolver';
import { supabase } from '../lib/supabaseClient';

export interface UseCaseConfig {
  id: string;
  name: string;
  description: string;
  cpuWeight: number; // e.g. 0.35
  gpuWeight: number; // e.g. 0.65
  balanceFactor: number; // 0 to 1 (applies geometric mean penalty)
  budgetBonusWeight: number; // 0 to 1
  equation: string; // e.g. "(gpu * 0.65 + cpu * 0.35) * min(1, sqrt(cpu * gpu) / 40)"
}

export interface BudgetConfig {
  min: number;
  max: number;
  defaultBudget: number;
  step: number;
}

export interface BrandFilterItem {
  id: string;
  name: string; // e.g. "NVIDIA", "AMD", "Intel"
  value: string; // keyword e.g. "nvidia"
  aliases: string[]; // e.g. ["rtx", "gtx", "geforce"]
  color: string;
  enabled: boolean;
}

export interface BuilderSidebarConfig {
  budgetConfig: BudgetConfig;
  useCases: UseCaseConfig[];
  brandNames: BrandFilterItem[];
}

export const DEFAULT_USE_CASES: UseCaseConfig[] = [
  {
    id: 'uc-gaming',
    name: 'Gaming',
    description: 'Prioritizes GPU graphics compute with CPU-GPU geometric balance',
    cpuWeight: 0.35,
    gpuWeight: 0.65,
    balanceFactor: 0.3,
    budgetBonusWeight: 0,
    equation: '(gpu * 0.65 + cpu * 0.35) * min(1, sqrt(cpu * gpu) / 40)',
  },
  {
    id: 'uc-editing',
    name: 'Editing',
    description: 'Heavy multi-core CPU compute combined with GPU hardware acceleration',
    cpuWeight: 0.60,
    gpuWeight: 0.40,
    balanceFactor: 0.1,
    budgetBonusWeight: 0,
    equation: 'cpu * 0.60 + gpu * 0.40',
  },
  {
    id: 'uc-office',
    name: 'Office',
    description: 'Snappy daily office productivity with integrated graphics and 0% discrete GPU cost',
    cpuWeight: 1.0,
    gpuWeight: 0.0,
    balanceFactor: 0,
    budgetBonusWeight: 1.0,
    equation: 'cpu * 1.0 + savings * 1.0',
  },
  {
    id: 'uc-personal',
    name: 'Personal',
    description: 'Balanced everyday general computing, browsing, and media consumption',
    cpuWeight: 0.50,
    gpuWeight: 0.50,
    balanceFactor: 0.2,
    budgetBonusWeight: 0.5,
    equation: 'cpu * 0.50 + gpu * 0.50 + savings * 0.5',
  },
  {
    id: 'uc-rendering',
    name: '3D Rendering',
    description: 'High CUDA/RT core VRAM throughput and heavy render pipeline efficiency',
    cpuWeight: 0.40,
    gpuWeight: 0.60,
    balanceFactor: 0.2,
    budgetBonusWeight: 0,
    equation: 'gpu * 0.60 + cpu * 0.40',
  },
];

export const DEFAULT_BUDGET_CONFIG: BudgetConfig = {
  min: 10000,
  max: 200000,
  defaultBudget: 50000,
  step: 1000,
};

export const DEFAULT_BRAND_NAMES: BrandFilterItem[] = [
  {
    id: 'brand-nvidia',
    name: 'NVIDIA',
    value: 'nvidia',
    aliases: ['geforce', 'rtx', 'gtx', 'nvidia'],
    color: '#10B981',
    enabled: true,
  },
  {
    id: 'brand-amd',
    name: 'AMD',
    value: 'amd',
    aliases: ['amd', 'ryzen', 'radeon'],
    color: '#EF4444',
    enabled: true,
  },
  {
    id: 'brand-intel',
    name: 'Intel',
    value: 'intel',
    aliases: ['intel', 'core', 'arc'],
    color: '#3B82F6',
    enabled: true,
  },
  {
    id: 'brand-asus',
    name: 'ASUS',
    value: 'asus',
    aliases: ['asus', 'rog', 'tuf', 'prime', 'strix'],
    color: '#EC4899',
    enabled: true,
  },
  {
    id: 'brand-msi',
    name: 'MSI',
    value: 'msi',
    aliases: ['msi', 'gaming', 'mag', 'mpg'],
    color: '#F59E0B',
    enabled: true,
  },
  {
    id: 'brand-gigabyte',
    name: 'Gigabyte',
    value: 'gigabyte',
    aliases: ['gigabyte', 'aorus', 'eagle', 'windforce'],
    color: '#8B5CF6',
    enabled: true,
  },
  {
    id: 'brand-corsair',
    name: 'Corsair',
    value: 'corsair',
    aliases: ['corsair', 'vengeance', 'dominator'],
    color: '#06B6D4',
    enabled: true,
  },
  {
    id: 'brand-kingston',
    name: 'Kingston',
    value: 'kingston',
    aliases: ['kingston', 'fury', 'beast'],
    color: '#F97316',
    enabled: true,
  },
];

export const DEFAULT_BUILDER_SIDEBAR_CONFIG: BuilderSidebarConfig = {
  budgetConfig: DEFAULT_BUDGET_CONFIG,
  useCases: DEFAULT_USE_CASES,
  brandNames: DEFAULT_BRAND_NAMES,
};

const STORAGE_KEY = 'northbridge_builder_sidebar_config_v2';
const CONFIG_UPDATE_EVENT = 'northbridge_builder_sidebar_config_updated';

export function getBuilderFilterConfig(): BuilderSidebarConfig {
  if (typeof window === 'undefined') return DEFAULT_BUILDER_SIDEBAR_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_BUILDER_SIDEBAR_CONFIG;
    const parsed = JSON.parse(raw) as Partial<BuilderSidebarConfig>;
    return {
      budgetConfig: { ...DEFAULT_BUDGET_CONFIG, ...(parsed.budgetConfig || {}) },
      useCases: Array.isArray(parsed.useCases) && parsed.useCases.length > 0
        ? parsed.useCases
        : DEFAULT_USE_CASES,
      brandNames: Array.isArray(parsed.brandNames) && parsed.brandNames.length > 0
        ? parsed.brandNames
        : DEFAULT_BRAND_NAMES,
    };
  } catch (err) {
    console.error('Failed to load builder filter config:', err);
    return DEFAULT_BUILDER_SIDEBAR_CONFIG;
  }
}

export function saveBuilderFilterConfig(config: BuilderSidebarConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    window.dispatchEvent(new CustomEvent(CONFIG_UPDATE_EVENT, { detail: config }));
  } catch (err) {
    console.error('Failed to save builder filter config:', err);
  }
}

/**
 * Loads builder filter configuration from Supabase 'nb_builder_settings' table,
 * falling back gracefully to local storage if offline or table not yet created.
 */
export async function fetchBuilderFilterConfigFromSupabase(): Promise<BuilderSidebarConfig> {
  try {
    const { data, error } = await supabase
      .from('nb_builder_settings')
      .select('config')
      .eq('id', 'default')
      .maybeSingle();

    if (!error && data?.config) {
      const remote = data.config as Partial<BuilderSidebarConfig>;
      const merged: BuilderSidebarConfig = {
        budgetConfig: { ...DEFAULT_BUDGET_CONFIG, ...(remote.budgetConfig || {}) },
        useCases: Array.isArray(remote.useCases) && remote.useCases.length > 0
          ? remote.useCases
          : DEFAULT_USE_CASES,
        brandNames: Array.isArray(remote.brandNames) && remote.brandNames.length > 0
          ? remote.brandNames
          : DEFAULT_BRAND_NAMES,
      };
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        window.dispatchEvent(new CustomEvent(CONFIG_UPDATE_EVENT, { detail: merged }));
      }
      return merged;
    }
  } catch (err) {
    console.warn('[builderFilterConfig] Supabase load fallback:', err);
  }
  return getBuilderFilterConfig();
}

/**
 * Saves builder filter configuration to both local storage and Supabase 'nb_builder_settings'.
 */
export async function saveBuilderFilterConfigToSupabase(
  config: BuilderSidebarConfig
): Promise<{ success: boolean; error?: string }> {
  // Always commit locally first for instant reactive responsiveness
  saveBuilderFilterConfig(config);

  try {
    const { error } = await supabase
      .from('nb_builder_settings')
      .upsert({
        id: 'default',
        config,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      console.warn('[builderFilterConfig] Supabase upsert notice:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[builderFilterConfig] Supabase upsert error:', msg);
    return { success: false, error: msg };
  }
}

export function resetBuilderFilterConfig(): BuilderSidebarConfig {
  saveBuilderFilterConfig(DEFAULT_BUILDER_SIDEBAR_CONFIG);
  saveBuilderFilterConfigToSupabase(DEFAULT_BUILDER_SIDEBAR_CONFIG).catch(() => {});
  return DEFAULT_BUILDER_SIDEBAR_CONFIG;
}

export function subscribeToBuilderFilterConfig(callback: (config: BuilderSidebarConfig) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<BuilderSidebarConfig>;
    if (custom.detail) {
      callback(custom.detail);
    } else {
      callback(getBuilderFilterConfig());
    }
  };
  window.addEventListener(CONFIG_UPDATE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(CONFIG_UPDATE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

/**
 * Generates a clean equation string from variable percentage weights.
 */
export function generateEquationFromWeights(
  cpuWeight: number,
  gpuWeight: number,
  balanceFactor: number,
  budgetBonusWeight: number
): string {
  const cW = Number(cpuWeight.toFixed(2));
  const gW = Number(gpuWeight.toFixed(2));
  const bF = Number(balanceFactor.toFixed(2));
  const sW = Number(budgetBonusWeight.toFixed(2));

  let expr = `(gpu * ${gW} + cpu * ${cW})`;
  if (bF > 0) {
    expr = `${expr} * min(1, sqrt(cpu * gpu) / 40)`;
  }
  if (sW > 0) {
    expr = `${expr} + savings * ${sW}`;
  }
  return expr;
}

/**
 * Evaluates the objective score for a given use case and build assignment.
 * Parses and runs the custom mathematical equation safely.
 */
export function evaluateUseCaseEquation(
  useCase: UseCaseConfig,
  assignment: Assignment,
  budget: number
): number {
  const cpuScore = assignment.CPU?.benchmarkScore ?? 25;
  const gpuScore = assignment.GPU?.benchmarkScore ?? (useCase.gpuWeight === 0 ? 0 : 20);
  const totalPrice = Object.values(assignment).reduce((sum, p) => sum + (p ? p.price : 0), 0);
  const savings = budget > 0 ? Math.max(0, ((budget - totalPrice) / budget) * 25) : 0;

  if (useCase.equation && useCase.equation.trim()) {
    try {
      const sanitizedExpr = useCase.equation
        .replace(/\bcpu\b/gi, String(cpuScore))
        .replace(/\bgpu\b/gi, String(gpuScore))
        .replace(/\bsavings\b/gi, String(savings))
        .replace(/\bprice\b/gi, String(totalPrice))
        .replace(/\bbudget\b/gi, String(budget))
        .replace(/\bsqrt\(/gi, 'Math.sqrt(')
        .replace(/\bmin\(/gi, 'Math.min(')
        .replace(/\bmax\(/gi, 'Math.max(');

      // Only allow digits, basic operators, parenthesis, and math functions
      if (/^[\d\s+\-*/(),Math.sqrtminmax]+$/.test(sanitizedExpr)) {
        const calculated = new Function(`return (${sanitizedExpr});`)();
        if (typeof calculated === 'number' && !isNaN(calculated)) {
          return calculated;
        }
      }
    } catch {
      // Fallback below
    }
  }

  // Fallback to weighted equation
  let score = cpuScore * useCase.cpuWeight + gpuScore * useCase.gpuWeight;
  if (useCase.balanceFactor > 0) {
    const geo = Math.sqrt(cpuScore * gpuScore);
    score = score * (geo / 50) * useCase.balanceFactor + score * (1 - useCase.balanceFactor);
  }
  if (useCase.budgetBonusWeight > 0) {
    score += savings * useCase.budgetBonusWeight;
  }
  return score;
}

/**
 * Test a use case equation given sample CPU, GPU, price, and budget values.
 */
export function testEquation(
  equation: string,
  cpuScore: number,
  gpuScore: number,
  totalPrice: number,
  budget: number
): { score: number | null; error: string | null } {
  const savings = budget > 0 ? Math.max(0, ((budget - totalPrice) / budget) * 25) : 0;
  try {
    const sanitizedExpr = equation
      .replace(/\bcpu\b/gi, String(cpuScore))
      .replace(/\bgpu\b/gi, String(gpuScore))
      .replace(/\bsavings\b/gi, String(savings))
      .replace(/\bprice\b/gi, String(totalPrice))
      .replace(/\bbudget\b/gi, String(budget))
      .replace(/\bsqrt\(/gi, 'Math.sqrt(')
      .replace(/\bmin\(/gi, 'Math.min(')
      .replace(/\bmax\(/gi, 'Math.max(');

    if (!/^[\d\s+\-*/(),Math.sqrtminmax]+$/.test(sanitizedExpr)) {
      return { score: null, error: 'Contains invalid characters or syntax' };
    }
    const calculated = new Function(`return (${sanitizedExpr});`)();
    if (typeof calculated !== 'number' || isNaN(calculated)) {
      return { score: null, error: 'Equation did not return a valid number' };
    }
    return { score: Number(calculated.toFixed(2)), error: null };
  } catch (err: unknown) {
    return { score: null, error: err instanceof Error ? err.message : 'Invalid equation syntax' };
  }
}

/**
 * Evaluates whether a product matches a brandFilter query against the configured brand list.
 */
export function matchesProductWithFilterConfig(
  p: Product,
  filterTerm: string,
  config: BuilderSidebarConfig = getBuilderFilterConfig()
): boolean {
  if (!filterTerm || !filterTerm.trim()) return true;
  const term = filterTerm.trim().toLowerCase();
  const brand = (p.brand ?? '').toLowerCase();
  const name = (p.name ?? '').toLowerCase();

  const matchingRule = config.brandNames
    .filter((r) => r.enabled)
    .find((r) => r.value.toLowerCase() === term || r.name.toLowerCase() === term);

  if (matchingRule) {
    const allAliases = [matchingRule.value, ...matchingRule.aliases].map((a) => a.toLowerCase());
    return allAliases.some((alias) => brand.includes(alias) || name.includes(alias));
  }

  // Direct substring match
  if (brand.includes(term) || name.includes(term)) return true;

  // Check aliases of all enabled brand rules
  for (const rule of config.brandNames.filter((r) => r.enabled)) {
    const allAliases = [rule.value, ...rule.aliases].map((a) => a.toLowerCase());
    if (allAliases.includes(term)) {
      return allAliases.some((alias) => brand.includes(alias) || name.includes(alias));
    }
  }

  return false;
}

// Single source for "fetch the published catalog as Product[]" - previously
// duplicated as near-identical rowToProduct + nb_pcparts queries in
// useProductsViewModel.ts and BuilderView.tsx (the latter also flattened out
// only 4 hand-picked spec fields instead of carrying the full specs bag).
// Used directly by product/builder views, and by constraintSolver.ts as the
// CSP's variable domains.

import type { Category, Product } from '../models/ProductModel';
import { supabase } from '../lib/supabaseClient';
import { parsePcpartSpecs } from './pcpartSpecs';
import { resolveStorageUrl } from '../lib/storageService';

export interface PcPartRow {
  pcpart_id: string;
  pcpart_name: string;
  pcpart_brand: string | null;
  pcpart_specs: string | null;
  pcpart_price: number;
  pcpart_stock: number | null;
  pcpart_category: string | null;
  pcpart_image_url: string | null;
  pcpart_benchmark_score: number | null;
}

export const CATALOG_COLUMNS =
  'pcpart_id, pcpart_name, pcpart_brand, pcpart_specs, pcpart_price, pcpart_stock, pcpart_category, pcpart_image_url, pcpart_benchmark_score';

export function rowToProduct(row: PcPartRow): Product {
  const specs = parsePcpartSpecs(row.pcpart_specs);
  return {
    id: row.pcpart_id,
    name: row.pcpart_name,
    category: (row.pcpart_category ?? 'Other') as Product['category'],
    price: row.pcpart_price,
    specs: Object.fromEntries(specs.map((s) => [s.label, s.value])),
    rating: 0,
    imageUrl: resolveStorageUrl(row.pcpart_image_url),
    benchmarkScore: row.pcpart_benchmark_score ?? undefined,
    stock: row.pcpart_stock ?? undefined,
    brand: row.pcpart_brand ?? undefined,
  };
}

export async function fetchCatalog(options?: {
  categories?: readonly Category[];
}): Promise<{ data: Product[] | null; error: { message: string } | null }> {
  let query = supabase.from('nb_pcparts').select(CATALOG_COLUMNS).eq('pcpart_is_published', true);
  if (options?.categories) {
    query = query.in('pcpart_category', options.categories as string[]);
  }
  const { data, error } = await query;
  if (error) return { data: null, error };
  return { data: (data ?? []).map((row) => rowToProduct(row as PcPartRow)), error: null };
}

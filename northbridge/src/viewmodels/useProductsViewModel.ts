import { useState, useMemo, useEffect } from 'react';
import type { Product } from '../models/ProductModel';
import { supabase } from '../lib/supabaseClient';
import { parsePcpartSpecs } from '../shared/pcpartSpecs';

interface PcPartRow {
  pcpart_id: string;
  pcpart_name: string;
  pcpart_brand: string | null;
  pcpart_specs: string | null;
  pcpart_price: number;
  pcpart_stock: number;
  pcpart_category: string | null;
  pcpart_image_url: string | null;
  pcpart_benchmark_score: number | null;
}

function rowToProduct(row: PcPartRow): Product {
  const specs = parsePcpartSpecs(row.pcpart_specs);
  return {
    id: row.pcpart_id,
    name: row.pcpart_name,
    category: (row.pcpart_category ?? 'Other') as Product['category'],
    price: row.pcpart_price,
    specs: Object.fromEntries(specs.map((s) => [s.label, s.value])),
    rating: 0,
    imageUrl: row.pcpart_image_url ?? undefined,
    benchmarkScore: row.pcpart_benchmark_score ?? undefined,
    stock: row.pcpart_stock,
    brand: row.pcpart_brand ?? undefined,
  };
}

export function useProductsViewModel() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    supabase
      .from('nb_pcparts')
      .select(
        'pcpart_id, pcpart_name, pcpart_brand, pcpart_specs, pcpart_price, pcpart_stock, pcpart_category, pcpart_image_url, pcpart_benchmark_score'
      )
      .eq('pcpart_is_published', true)
      .then(({ data, error: fetchError }) => {
        if (cancelled) return;
        if (fetchError) {
          setError(fetchError.message);
          setLoading(false);
          return;
        }
        setProducts((data ?? []).map((row) => rowToProduct(row as PcPartRow)));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => set.add(p.category));
    return ['All', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        Object.values(product.specs).some((spec) => spec.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesCategory = selectedCategory === 'All' || product.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [products, searchQuery, selectedCategory]);

  return {
    products: filteredProducts,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    categories,
    loading,
    error,
  };
}

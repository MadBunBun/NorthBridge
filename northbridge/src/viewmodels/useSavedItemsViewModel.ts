import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

// Backs the bookmark button on ProductsView and the heart/like button on
// BuildsView, plus the "Saved products"/"Saved builds" tabs on the Profile
// page - all three read/write the same nb_saved_products/nb_saved_builds
// tables so a save made from one screen is reflected everywhere else.
export function useSavedItemsViewModel(userId: string | undefined | null) {
  const [savedProductIds, setSavedProductIds] = useState<Set<string>>(new Set());
  const [savedBuildIds, setSavedBuildIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!userId) {
      setSavedProductIds(new Set());
      setSavedBuildIds(new Set());
      return;
    }
    setLoading(true);
    const [productsRes, buildsRes] = await Promise.all([
      supabase.from('nb_saved_products').select('product_id').eq('user_id', userId),
      supabase.from('nb_saved_builds').select('build_id').eq('user_id', userId)
    ]);
    if (productsRes.error) console.error('[useSavedItemsViewModel] load saved products failed:', productsRes.error);
    if (buildsRes.error) console.error('[useSavedItemsViewModel] load saved builds failed:', buildsRes.error);
    setSavedProductIds(new Set((productsRes.data ?? []).map((row) => row.product_id as string)));
    setSavedBuildIds(new Set((buildsRes.data ?? []).map((row) => row.build_id as string)));
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Optimistic: flip local state immediately so the UI responds instantly,
  // then persist. On failure, put the id back the way it was.
  const toggleSavedProduct = async (productId: string) => {
    if (!userId) return;
    const wasSaved = savedProductIds.has(productId);
    setSavedProductIds((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(productId); else next.add(productId);
      return next;
    });

    const { error } = wasSaved
      ? await supabase.from('nb_saved_products').delete().eq('user_id', userId).eq('product_id', productId)
      : await supabase.from('nb_saved_products').insert({ user_id: userId, product_id: productId });

    if (error) {
      console.error('[useSavedItemsViewModel] toggleSavedProduct failed:', error);
      setSavedProductIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.add(productId); else next.delete(productId);
        return next;
      });
    }
  };

  const toggleSavedBuild = async (buildId: string) => {
    if (!userId) return;
    const wasSaved = savedBuildIds.has(buildId);
    setSavedBuildIds((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(buildId); else next.add(buildId);
      return next;
    });

    const { error } = wasSaved
      ? await supabase.from('nb_saved_builds').delete().eq('user_id', userId).eq('build_id', buildId)
      : await supabase.from('nb_saved_builds').insert({ user_id: userId, build_id: buildId });

    if (error) {
      console.error('[useSavedItemsViewModel] toggleSavedBuild failed:', error);
      setSavedBuildIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.add(buildId); else next.delete(buildId);
        return next;
      });
    }
  };

  return { savedProductIds, savedBuildIds, loading, toggleSavedProduct, toggleSavedBuild, refresh };
}

// NorthBridge: Storefront Media & Banner Management Service
// Controls dynamic imagery for the Homepage Hero Visual and Products Page Banner.
// Implements dual-layer Supabase persistence with instant localStorage synchronization.

import { supabase } from './supabaseClient';

export interface SiteContent {
  homeHeroImage: string | null;
  productsBannerImage: string | null;
}

const STORAGE_KEY = 'nb_site_content_cache';

const DEFAULT_CONTENT: SiteContent = {
  homeHeroImage: null,
  productsBannerImage: null,
};

/**
 * Reads site content from local cache.
 */
export function getCachedSiteContent(): SiteContent {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_CONTENT, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.warn('[siteContentService] Failed to read local site content cache:', err);
  }
  return DEFAULT_CONTENT;
}

/**
 * Fetches current site content from Supabase, falling back to local cache.
 */
export async function fetchSiteContent(): Promise<SiteContent> {
  const cached = getCachedSiteContent();

  try {
    const { data, error } = await supabase
      .from('nb_site_content')
      .select('home_hero_image, products_banner_image')
      .eq('id', 'main')
      .maybeSingle();

    if (!error && data) {
      const remote: SiteContent = {
        homeHeroImage: data.home_hero_image || null,
        productsBannerImage: data.products_banner_image || null,
      };

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(remote));
      } catch (e) {
        console.warn('[siteContentService] Failed to write to localStorage:', e);
      }

      return remote;
    }
  } catch (err) {
    console.warn('[siteContentService] Supabase fetch error, using cache:', err);
  }

  return cached;
}

/**
 * Updates site content images (admin only).
 */
export async function updateSiteContent(
  updates: Partial<SiteContent>,
  adminId?: string
): Promise<SiteContent> {
  const current = getCachedSiteContent();
  const next: SiteContent = {
    ...current,
    ...updates,
  };

  // 1. Immediate local cache write
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('[siteContentService] LocalStorage error:', err);
  }

  // 2. Persist to Supabase
  try {
    const payload: Record<string, unknown> = {
      id: 'main',
      updated_at: new Date().toISOString(),
    };
    if (adminId) payload.updated_by = adminId;
    if (updates.homeHeroImage !== undefined) payload.home_hero_image = updates.homeHeroImage;
    if (updates.productsBannerImage !== undefined) payload.products_banner_image = updates.productsBannerImage;

    const { error } = await supabase.from('nb_site_content').upsert(payload, { onConflict: 'id' });
    if (error) {
      console.warn('[siteContentService] Supabase upsert error:', error.message);
    }
  } catch (err) {
    console.warn('[siteContentService] Network error updating site content:', err);
  }

  // 3. Dispatch reactive event
  try {
    window.dispatchEvent(new CustomEvent('nb_site_content_updated', { detail: next }));
  } catch {
    // Ignore in non-browser contexts
  }

  return next;
}

/**
 * Resets specific image back to the default storefront look.
 */
export async function resetSiteContent(
  target: 'homeHeroImage' | 'productsBannerImage' | 'all',
  adminId?: string
): Promise<SiteContent> {
  if (target === 'all') {
    return updateSiteContent({ homeHeroImage: null, productsBannerImage: null }, adminId);
  }
  return updateSiteContent({ [target]: null }, adminId);
}

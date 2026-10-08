// NorthBridge: Storefront Media & Banner Management Service
// Controls dynamic imagery for the Homepage Hero Visual and Products Page Banner.
// Implements dual-layer Supabase persistence with instant localStorage synchronization.

import { supabase } from './supabaseClient';
import heroDefaultImage from '../assets/hero.png';

export interface SiteContent {
  homeHeroImage: string | null;
  homeHeroImages: string[];
  productsBannerImage: string | null;
}

export const DEFAULT_HERO_CAROUSEL: string[] = [
  heroDefaultImage,
  'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1593640408182-31c70c8268f5?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1200&q=80',
];

const STORAGE_KEY = 'nb_site_content_cache';

const DEFAULT_CONTENT: SiteContent = {
  homeHeroImage: null,
  homeHeroImages: [],
  productsBannerImage: null,
};

/**
 * Reads site content from local cache.
 */
export function getCachedSiteContent(): SiteContent {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const homeHeroImages: string[] = Array.isArray(parsed.homeHeroImages)
        ? parsed.homeHeroImages
        : (parsed.homeHeroImage ? [parsed.homeHeroImage] : []);
      return {
        homeHeroImage: homeHeroImages[0] || null,
        homeHeroImages,
        productsBannerImage: parsed.productsBannerImage || null,
      };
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
      let homeHeroImages: string[] = [];
      if (data.home_hero_image) {
        try {
          const parsed = JSON.parse(data.home_hero_image);
          if (Array.isArray(parsed)) {
            homeHeroImages = parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
          } else if (typeof parsed === 'string' && parsed.trim().length > 0) {
            homeHeroImages = [parsed];
          }
        } catch {
          if (typeof data.home_hero_image === 'string' && data.home_hero_image.trim().length > 0) {
            homeHeroImages = [data.home_hero_image];
          }
        }
      }

      const remote: SiteContent = {
        homeHeroImage: homeHeroImages[0] || null,
        homeHeroImages,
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

  let nextHeroImages = current.homeHeroImages || [];
  if (updates.homeHeroImages !== undefined) {
    nextHeroImages = updates.homeHeroImages;
  } else if (updates.homeHeroImage !== undefined) {
    nextHeroImages = updates.homeHeroImage ? [updates.homeHeroImage] : [];
  }

  const nextHeroImage = nextHeroImages.length > 0 ? nextHeroImages[0] : null;

  const next: SiteContent = {
    ...current,
    ...updates,
    homeHeroImages: nextHeroImages,
    homeHeroImage: nextHeroImage,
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
    if (updates.homeHeroImages !== undefined || updates.homeHeroImage !== undefined) {
      payload.home_hero_image = nextHeroImages.length > 0 ? JSON.stringify(nextHeroImages) : null;
    }
    if (updates.productsBannerImage !== undefined) {
      payload.products_banner_image = updates.productsBannerImage;
    }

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
  target: 'homeHeroImage' | 'homeHeroImages' | 'productsBannerImage' | 'all',
  adminId?: string
): Promise<SiteContent> {
  if (target === 'all') {
    return updateSiteContent({ homeHeroImage: null, homeHeroImages: [], productsBannerImage: null }, adminId);
  }
  if (target === 'homeHeroImage' || target === 'homeHeroImages') {
    return updateSiteContent({ homeHeroImage: null, homeHeroImages: [] }, adminId);
  }
  return updateSiteContent({ [target]: null }, adminId);
}

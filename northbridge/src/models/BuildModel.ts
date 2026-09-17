import type { Product } from './ProductModel';
import { supabase } from '../lib/supabaseClient';
import { resolveStorageUrl } from '../lib/storageService';

export interface SavedBuild {
  id: string;
  name: string;
  parts: Record<string, Product | null>;
  totalPrice: number;
  createdAt: string;
  notes?: string;
  userId?: string;
}

export function getCachedUserBuilds(userId?: string | null): SavedBuild[] {
  try {
    const raw = localStorage.getItem('northbridge_saved_builds');
    if (raw) {
      const parsed: SavedBuild[] = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return userId ? parsed.filter((b) => !b.userId || b.userId === userId) : parsed;
      }
    }
  } catch (err) {
    console.warn('Failed to parse cached user builds:', err);
  }
  return [];
}

export async function fetchUserSavedBuilds(userId?: string | null): Promise<SavedBuild[]> {
  const cached = getCachedUserBuilds(userId);
  if (!userId) return cached;

  try {
    const { data, error } = await supabase
      .from('nb_user_builds')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[BuildModel] fetchUserSavedBuilds from Supabase:', error.message);
      return cached;
    }

    if (data && Array.isArray(data)) {
      const supabaseBuilds: SavedBuild[] = data.map((row) => ({
        id: row.id,
        name: row.name,
        parts: row.parts || {},
        totalPrice: Number(row.total_price) || 0,
        createdAt: row.created_at,
        userId: row.user_id,
      }));

      // Merge with any local builds not yet present on remote
      const allLocalRaw = localStorage.getItem('northbridge_saved_builds');
      const allLocal: SavedBuild[] = allLocalRaw ? JSON.parse(allLocalRaw) : [];
      const remoteIds = new Set(supabaseBuilds.map((b) => b.id));
      const unsyncedLocal = allLocal.filter((b) => b.userId === userId && !remoteIds.has(b.id));

      const merged = [...supabaseBuilds, ...unsyncedLocal];
      try {
        localStorage.setItem('northbridge_saved_builds', JSON.stringify(merged));
      } catch (e) {
        console.warn('Failed to update local builds cache:', e);
      }
      return merged;
    }
  } catch (err) {
    console.warn('[BuildModel] fetchUserSavedBuilds error:', err);
  }

  return cached;
}

export async function saveUserPrivateBuild(
  build: SavedBuild,
  userId?: string | null
): Promise<SavedBuild[]> {
  // 1. Update local cache immediately for instant UI feedback
  const allBuildsRaw = localStorage.getItem('northbridge_saved_builds');
  const existing: SavedBuild[] = allBuildsRaw ? JSON.parse(allBuildsRaw) : [];
  const updated = [build, ...existing.filter((b) => b.id !== build.id)];
  try {
    localStorage.setItem('northbridge_saved_builds', JSON.stringify(updated));
  } catch (e) {
    console.warn('Failed to cache user build in localStorage:', e);
  }

  // 2. Persist to Supabase if user is logged in
  if (userId) {
    try {
      const { error } = await supabase.from('nb_user_builds').upsert({
        id: build.id,
        user_id: userId,
        name: build.name,
        parts: build.parts,
        total_price: build.totalPrice,
        created_at: build.createdAt,
      });
      if (error) {
        console.warn('[BuildModel] Supabase saveUserPrivateBuild notice:', error.message);
      }
    } catch (err) {
      console.warn('[BuildModel] Supabase network error saving user build:', err);
    }
  }

  window.dispatchEvent(new Event('storage'));
  return userId ? updated.filter((b) => !b.userId || b.userId === userId) : updated;
}

export async function deleteUserPrivateBuild(
  buildId: string,
  userId?: string | null
): Promise<SavedBuild[]> {
  // 1. Delete from local cache
  const allBuildsRaw = localStorage.getItem('northbridge_saved_builds');
  const existing: SavedBuild[] = allBuildsRaw ? JSON.parse(allBuildsRaw) : [];
  const updated = existing.filter((b) => b.id !== buildId);
  try {
    localStorage.setItem('northbridge_saved_builds', JSON.stringify(updated));
  } catch (e) {
    console.warn('Failed to delete from local builds cache:', e);
  }

  // 2. Delete from Supabase if user is logged in
  if (userId) {
    try {
      const { error } = await supabase
        .from('nb_user_builds')
        .delete()
        .eq('id', buildId)
        .eq('user_id', userId);
      if (error) {
        console.warn('[BuildModel] Supabase deleteUserPrivateBuild notice:', error.message);
      }
    } catch (err) {
      console.warn('[BuildModel] Supabase network error deleting user build:', err);
    }
  }

  window.dispatchEvent(new Event('storage'));
  return userId ? updated.filter((b) => !b.userId || b.userId === userId) : updated;
}

// Builds shared to the Community page - a separate concept from SavedBuild
// above (which is a private build saved from the Builder tool).
export interface CommunityBuildPart {
  category: string;
  name: string;
  specs: string;
  price: number;
}

export interface CommunityBuild {
  id: string;
  author: string;
  title: string;
  description: string;
  imageUrl?: string;
  price: number;
  likes: number;
  parts: CommunityBuildPart[];
  userId?: string;
  createdAt?: string;
  authorAvatarUrl?: string;
}

export function getCachedCommunityBuilds(): CommunityBuild[] {
  try {
    const raw = localStorage.getItem('nb_community_builds');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Failed to parse cached community builds:', err);
  }
  return [];
}

export function getAllCommunityBuilds(): CommunityBuild[] {
  return getCachedCommunityBuilds();
}

export async function fetchCommunityBuilds(): Promise<CommunityBuild[]> {
  try {
    const { data, error } = await supabase
      .from('nb_community_builds')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[BuildModel] Error fetching community builds from Supabase:', error);
      return getCachedCommunityBuilds();
    }

    if (data) {
      const builds: CommunityBuild[] = data.map((row) => ({
        id: row.id,
        author: row.author,
        title: row.title,
        description: row.description || '',
        imageUrl: resolveStorageUrl(row.image_url),
        price: Number(row.price) || 0,
        likes: Number(row.likes) || 0,
        parts: Array.isArray(row.parts) ? row.parts : [],
        userId: row.user_id || undefined,
        createdAt: row.created_at,
        authorAvatarUrl: resolveStorageUrl(row.author_avatar_url) || undefined,
      }));

      // Cache locally for instant next render
      try {
        localStorage.setItem('nb_community_builds', JSON.stringify(builds));
      } catch (e) {
        console.warn('Failed to cache community builds in localStorage:', e);
      }

      return builds;
    }
  } catch (err) {
    console.warn('[BuildModel] fetchCommunityBuilds unexpected error:', err);
  }
  return getCachedCommunityBuilds();
}

export async function saveCommunityBuild(
  build: CommunityBuild,
  userId?: string | null
): Promise<CommunityBuild[]> {
  try {
    // 1. Insert into Supabase community builds table
    const { error: buildError } = await supabase.from('nb_community_builds').insert({
      id: build.id,
      user_id: userId || null,
      author: build.author,
      title: build.title,
      description: build.description,
      image_url: build.imageUrl || null,
      price: build.price,
      likes: build.likes || 0,
      parts: build.parts,
      author_avatar_url: build.authorAvatarUrl || null,
    });

    if (buildError) {
      console.error('[BuildModel] Supabase insert community build failed:', buildError);
    }

    // 2. Also insert normalized parts for relational indexing
    if (build.parts && build.parts.length > 0) {
      const partRows = build.parts.map((p) => ({
        build_id: build.id,
        category: p.category,
        name: p.name,
        specs: p.specs || '',
        price: p.price,
      }));
      const { error: partsError } = await supabase
        .from('nb_community_build_parts')
        .insert(partRows);
      if (partsError) {
        console.warn('[BuildModel] Supabase insert community build parts warning:', partsError);
      }
    }
  } catch (err) {
    console.warn('[BuildModel] Network/Supabase error during saveCommunityBuild:', err);
  }

  // 3. Update localStorage cache and notify any listeners
  try {
    const raw = localStorage.getItem('nb_community_builds');
    const existing: CommunityBuild[] = raw ? JSON.parse(raw) : [];
    const updated = [build, ...existing.filter((b) => b.id !== build.id)];
    localStorage.setItem('nb_community_builds', JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.warn('Failed to save community build to localStorage cache:', err);
    return [build];
  }
}

export interface CalculatorInput {
  baseCost: number;
  deliveryFee: number;
  taxRate: number; // percentage, e.g. 8.25
  customDiscount: number; // value or percentage
  discountType: 'fixed' | 'percentage';
  assemblyFee: number;
}

export interface CalculatorResult {
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
}

export interface ReceiptItem {
  category: string;
  name: string;
  specs?: string;
  price: number;
}

export interface BuildReceiptData {
  receiptNumber: string;
  date: string;
  customerName: string;
  customerEmail?: string;
  useCase: string;
  items: ReceiptItem[];
  totalPrice: number;
}

export function encodeReceiptData(data: BuildReceiptData): string {
  try {
    const jsonStr = JSON.stringify(data);
    const bytes = new TextEncoder().encode(jsonStr);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  } catch (err) {
    console.error('Failed to encode receipt data:', err);
    return encodeURIComponent(JSON.stringify(data));
  }
}

export function decodeReceiptData(encoded: string): BuildReceiptData | null {
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const jsonStr = new TextDecoder().decode(bytes);
    return JSON.parse(jsonStr);
  } catch (err) {
    try {
      return JSON.parse(decodeURIComponent(encoded));
    } catch {
      return null;
    }
  }
}

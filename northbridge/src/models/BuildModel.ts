import type { Product } from './ProductModel';
import { supabase } from '../lib/supabaseClient';

export interface SavedBuild {
  id: string;
  name: string;
  parts: Record<string, Product | null>;
  totalPrice: number;
  createdAt: string;
  notes?: string;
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
        imageUrl: row.image_url || undefined,
        price: Number(row.price) || 0,
        likes: Number(row.likes) || 0,
        parts: Array.isArray(row.parts) ? row.parts : [],
        userId: row.user_id || undefined,
        createdAt: row.created_at,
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

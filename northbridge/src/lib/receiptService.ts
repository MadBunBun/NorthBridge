// NorthBridge: QR Receipts Lifecycle & Counter Purchase Emulation Service
// Handles daily receipt validity, database persistence, in-store admin verification,
// and component demand time-series analytics. Strictly zero emojis.

import { supabase } from './supabaseClient';
import type { BuildReceiptData, ReceiptItem } from '../models/BuildModel';

export interface ReceiptRecord {
  id: string;
  receiptNumber: string;
  userId?: string | null;
  customerName: string;
  customerEmail?: string | null;
  useCase: string;
  items: ReceiptItem[];
  totalPrice: number;
  status: 'pending' | 'scanned' | 'expired';
  createdAt: string;
  expiresAt: string;
  scannedAt?: string | null;
  scannedBy?: string | null;
  scannedByName?: string | null;
}

export interface PartAnalyticsItem {
  name: string;
  category: string;
  price: number;
  count: number;
  totalValue: number;
}

export interface DailyPartSeries {
  date: string;
  label: string;
  count: number;
  revenue: number;
}

export interface PartAnalyticsResult {
  topParts: PartAnalyticsItem[];
  categoryLeaders: Record<string, PartAnalyticsItem[]>;
  timeSeries: DailyPartSeries[];
  totalScannedOrders: number;
  totalScannedRevenue: number;
  activePendingCount: number;
  todayScannedCount: number;
  todayScannedRevenue: number;
}

const STORAGE_KEY = 'nb_qr_receipts_store';

export const QR_EXPIRATION_HOURS = 3;

/**
 * Calculates ISO string for exactly 3 hours from the specified date/time.
 */
export function getThreeHoursExpiryISO(date: Date = new Date()): string {
  const expires = new Date(date.getTime() + QR_EXPIRATION_HOURS * 60 * 60 * 1000);
  return expires.toISOString();
}

/**
 * Calculates ISO string for 23:59:59.999 of the specified date (local time).
 */
export function getEndOfDayISO(date: Date = new Date()): string {
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return end.toISOString();
}

/**
 * Checks whether an expiration timestamp has elapsed.
 */
export function isReceiptExpired(expiresAt: string): boolean {
  if (!expiresAt) return false;
  return new Date().getTime() > new Date(expiresAt).getTime();
}

/**
 * Seeds initial mock counter transactions into localStorage if empty.
 */
function getInitialMockReceipts(): ReceiptRecord[] {
  const now = new Date();

  const d1 = new Date(now.getTime() - 2 * 60 * 60 * 1000); // 2 hours ago
  const d2 = new Date(now.getTime() - 4 * 60 * 60 * 1000); // 4 hours ago
  const dYesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000); // yesterday

  return [
    {
      id: 'mock-rec-001',
      receiptNumber: 'NB-2026-X8Y1-4921',
      userId: null,
      customerName: 'Marcus Vance',
      customerEmail: 'marcus.vance@gmail.com',
      useCase: 'Gaming',
      totalPrice: 84500,
      status: 'pending',
      createdAt: d1.toISOString(),
      expiresAt: getThreeHoursExpiryISO(d1),
      items: [
        { category: 'CPU', name: 'AMD Ryzen 5 7600X', specs: '6 Cores · 4.7 GHz', price: 13500 },
        { category: 'GPU', name: 'NVIDIA GeForce RTX 4070 SUPER', specs: '12GB GDDR6X', price: 38900 },
        { category: 'Motherboard', name: 'MSI B650 Gaming Plus WiFi', specs: 'AM5 · ATX', price: 10800 },
        { category: 'RAM', name: 'Corsair Vengeance RGB 32GB', specs: 'DDR5-6000 CL30', price: 7400 },
        { category: 'Storage', name: 'Samsung 990 PRO 1TB', specs: 'PCIe 4.0 NVMe', price: 6200 },
        { category: 'PSU', name: 'Corsair RM750e 750W', specs: '80+ Gold Fully Modular', price: 5800 },
        { category: 'Case', name: 'Lian Li LANCOOL 216', specs: 'Mid Tower E-ATX', price: 1900 },
      ],
    },
    {
      id: 'mock-rec-002',
      receiptNumber: 'NB-2026-T4Z9-8104',
      userId: null,
      customerName: 'Sophia Chen',
      customerEmail: 'sophia.chen@techmail.ph',
      useCase: 'Video Editing',
      totalPrice: 112400,
      status: 'scanned',
      createdAt: d2.toISOString(),
      expiresAt: getThreeHoursExpiryISO(d2),
      scannedAt: d1.toISOString(),
      scannedBy: 'admin-gilmore-01',
      scannedByName: 'Admin Gilmore Counter',
      items: [
        { category: 'CPU', name: 'Intel Core i7-14700K', specs: '20 Cores · 5.6 GHz', price: 24500 },
        { category: 'GPU', name: 'NVIDIA GeForce RTX 4070 Ti SUPER', specs: '16GB GDDR6X', price: 54000 },
        { category: 'Motherboard', name: 'ASUS TUF Gaming Z790-Plus', specs: 'LGA1700 · DDR5', price: 14200 },
        { category: 'RAM', name: 'G.Skill Trident Z5 64GB', specs: 'DDR5-6000 CL32', price: 12500 },
        { category: 'Storage', name: 'Crucial T500 2TB', specs: 'Gen4 NVMe 7400MB/s', price: 7200 },
      ],
    },
    {
      id: 'mock-rec-003',
      receiptNumber: 'NB-2026-K9M2-3318',
      userId: null,
      customerName: 'Rafael Mendoza',
      customerEmail: 'rafael.mendoza@outlook.com',
      useCase: '3D Rendering',
      totalPrice: 142000,
      status: 'scanned',
      createdAt: dYesterday.toISOString(),
      expiresAt: getThreeHoursExpiryISO(dYesterday),
      scannedAt: dYesterday.toISOString(),
      scannedBy: 'admin-gilmore-01',
      scannedByName: 'Admin Gilmore Counter',
      items: [
        { category: 'CPU', name: 'AMD Ryzen 9 7900X', specs: '12 Cores · 5.4 GHz', price: 26800 },
        { category: 'GPU', name: 'NVIDIA GeForce RTX 4080 SUPER', specs: '16GB GDDR6X', price: 68500 },
        { category: 'Motherboard', name: 'ASUS ROG STRIX B650E-F', specs: 'PCIe 5.0 · WiFi', price: 17200 },
        { category: 'RAM', name: 'Corsair Dominator Titanium 64GB', specs: 'DDR5-6000 CL30', price: 18500 },
        { category: 'Storage', name: 'Samsung 990 PRO 2TB', specs: 'PCIe 4.0 NVMe', price: 11000 },
      ],
    },
  ];
}

/**
 * Loads receipts stored in localStorage.
 */
function getLocalReceipts(): ReceiptRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = getInitialMockReceipts();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed: ReceiptRecord[] = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[receiptService] Failed to read local receipts:', err);
    return getInitialMockReceipts();
  }
}

/**
 * Saves receipts array to localStorage.
 */
function setLocalReceipts(receipts: ReceiptRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(receipts));
  } catch (err) {
    console.warn('[receiptService] Failed to write local receipts:', err);
  }
}

/**
 * Creates and registers a new QR receipt upon user download/action.
 * Automatically enforces 3-hour expiration from issuance.
 */
export async function createQrReceipt(
  receiptData: BuildReceiptData,
  userId?: string | null
): Promise<ReceiptRecord> {
  const now = new Date();
  const expiresAt = getThreeHoursExpiryISO(now);

  const newRecord: ReceiptRecord = {
    id: `rec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    receiptNumber: receiptData.receiptNumber,
    userId: userId || null,
    customerName: receiptData.customerName || 'Gilmore Customer',
    customerEmail: receiptData.customerEmail || null,
    useCase: receiptData.useCase || 'Custom PC',
    items: receiptData.items || [],
    totalPrice: receiptData.totalPrice || 0,
    status: 'pending',
    createdAt: now.toISOString(),
    expiresAt,
    scannedAt: null,
    scannedBy: null,
    scannedByName: null,
  };

  // 1. Write to local cache immediately
  const existing = getLocalReceipts();
  const filtered = existing.filter((r) => r.receiptNumber !== newRecord.receiptNumber);
  const updated = [newRecord, ...filtered];
  setLocalReceipts(updated);

  // 2. Persist to Supabase if available
  try {
    const { data, error } = await supabase.from('nb_qr_receipts').upsert(
      {
        receipt_number: newRecord.receiptNumber,
        user_id: newRecord.userId,
        customer_name: newRecord.customerName,
        customer_email: newRecord.customerEmail,
        use_case: newRecord.useCase,
        items: newRecord.items,
        total_price: newRecord.totalPrice,
        status: newRecord.status,
        created_at: newRecord.createdAt,
        expires_at: newRecord.expiresAt,
      },
      { onConflict: 'receipt_number' }
    ).select().single();

    if (error) {
      console.warn('[receiptService] Supabase insert warning (using local fallback):', error.message);
    } else if (data) {
      newRecord.id = data.id;
    }
  } catch (err) {
    console.warn('[receiptService] Network error during Supabase insert:', err);
  }

  // 3. Dispatch notification event for live views
  try {
    window.dispatchEvent(new CustomEvent('nb_receipt_created', { detail: newRecord }));
  } catch {
    // Ignore in non-browser environments
  }

  return newRecord;
}

/**
 * Retrieves a single receipt by receiptNumber.
 * Auto-detects expiration based on the 1-day rule.
 */
export async function getQrReceipt(receiptNumber: string): Promise<ReceiptRecord | null> {
  const cleanNumber = receiptNumber.trim().toUpperCase();

  // Try Supabase first
  try {
    const { data, error } = await supabase
      .from('nb_qr_receipts')
      .select('*')
      .eq('receipt_number', cleanNumber)
      .maybeSingle();

    if (!error && data) {
      const record: ReceiptRecord = {
        id: data.id,
        receiptNumber: data.receipt_number,
        userId: data.user_id,
        customerName: data.customer_name,
        customerEmail: data.customer_email,
        useCase: data.use_case,
        items: data.items || [],
        totalPrice: Number(data.total_price) || 0,
        status: data.status,
        createdAt: data.created_at,
        expiresAt: data.expires_at,
        scannedAt: data.scanned_at,
        scannedBy: data.scanned_by,
        scannedByName: data.scanned_by_name,
      };

      // Check auto-expiration if currently pending
      if (record.status === 'pending' && isReceiptExpired(record.expiresAt)) {
        record.status = 'expired';
      }

      return record;
    }
  } catch (err) {
    console.warn('[receiptService] Supabase fetch error, checking local store:', err);
  }

  // Fallback to local cache
  const local = getLocalReceipts();
  const match = local.find((r) => r.receiptNumber.toUpperCase() === cleanNumber);
  if (match) {
    if (match.status === 'pending' && isReceiptExpired(match.expiresAt)) {
      match.status = 'expired';
    }
    return match;
  }

  return null;
}

/**
 * Returns all active pending receipts created today.
 */
export async function getPendingReceipts(todayOnly = true): Promise<ReceiptRecord[]> {
  const local = getLocalReceipts();
  const now = new Date();
  const todayDateStr = now.toISOString().split('T')[0];

  // Try Supabase fetch
  try {
    let query = supabase.from('nb_qr_receipts').select('*').eq('status', 'pending');
    if (todayOnly) {
      query = query.gte('created_at', `${todayDateStr}T00:00:00.000Z`);
    }
    const { data, error } = await query.order('created_at', { ascending: false });

    if (!error && data && Array.isArray(data)) {
      const remote = data.map((d) => ({
        id: d.id,
        receiptNumber: d.receipt_number,
        userId: d.user_id,
        customerName: d.customer_name,
        customerEmail: d.customer_email,
        useCase: d.use_case,
        items: d.items || [],
        totalPrice: Number(d.total_price) || 0,
        status: (isReceiptExpired(d.expires_at) ? 'expired' : d.status) as 'pending' | 'scanned' | 'expired',
        createdAt: d.created_at,
        expiresAt: d.expires_at,
        scannedAt: d.scanned_at,
        scannedBy: d.scanned_by,
        scannedByName: d.scanned_by_name,
      }));

      // Return only truly pending non-expired
      return remote.filter((r) => r.status === 'pending');
    }
  } catch (err) {
    console.warn('[receiptService] Supabase getPendingReceipts error:', err);
  }

  // Fallback: local store
  return local.filter((r) => {
    if (r.status !== 'pending') return false;
    if (isReceiptExpired(r.expiresAt)) return false;
    if (todayOnly) {
      return r.createdAt.startsWith(todayDateStr);
    }
    return true;
  });
}

/**
 * Returns latest scanned receipts fulfilled by admin.
 */
export async function getScannedReceipts(limit = 50): Promise<ReceiptRecord[]> {
  try {
    const { data, error } = await supabase
      .from('nb_qr_receipts')
      .select('*')
      .eq('status', 'scanned')
      .order('scanned_at', { ascending: false })
      .limit(limit);

    if (!error && data && Array.isArray(data)) {
      return data.map((d) => ({
        id: d.id,
        receiptNumber: d.receipt_number,
        userId: d.user_id,
        customerName: d.customer_name,
        customerEmail: d.customer_email,
        useCase: d.use_case,
        items: d.items || [],
        totalPrice: Number(d.total_price) || 0,
        status: 'scanned',
        createdAt: d.created_at,
        expiresAt: d.expires_at,
        scannedAt: d.scanned_at,
        scannedBy: d.scanned_by,
        scannedByName: d.scanned_by_name,
      }));
    }
  } catch (err) {
    console.warn('[receiptService] Supabase getScannedReceipts error:', err);
  }

  // Fallback: local store
  const local = getLocalReceipts();
  return local
    .filter((r) => r.status === 'scanned')
    .sort((a, b) => new Date(b.scannedAt || b.createdAt).getTime() - new Date(a.scannedAt || a.createdAt).getTime())
    .slice(0, limit);
}

/**
 * Admin action: Marks a receipt as scanned and processed at Gilmore counter.
 * Emulates a completed store purchase.
 */
export async function markReceiptScanned(
  receiptNumber: string,
  adminId: string,
  adminName: string
): Promise<{ success: boolean; error?: string; record?: ReceiptRecord }> {
  const cleanNumber = receiptNumber.trim().toUpperCase();
  const existing = await getQrReceipt(cleanNumber);

  if (!existing) {
    return { success: false, error: 'Receipt not found. Please verify the QR reference.' };
  }

  if (existing.status === 'scanned') {
    return {
      success: false,
      error: `Receipt already processed on ${new Date(existing.scannedAt || '').toLocaleString('en-PH')}.`,
      record: existing,
    };
  }

  if (existing.status === 'expired' || isReceiptExpired(existing.expiresAt)) {
    return {
      success: false,
      error: 'This QR receipt has expired. Receipts are valid for 3 hours from issuance.',
      record: existing,
    };
  }

  const nowIso = new Date().toISOString();
  const updatedRecord: ReceiptRecord = {
    ...existing,
    status: 'scanned',
    scannedAt: nowIso,
    scannedBy: adminId,
    scannedByName: adminName,
  };

  // 1. Update local cache
  const local = getLocalReceipts();
  const updatedLocal = local.map((r) =>
    r.receiptNumber.toUpperCase() === cleanNumber ? updatedRecord : r
  );
  setLocalReceipts(updatedLocal);

  // 2. Persist to Supabase
  try {
    const { error } = await supabase
      .from('nb_qr_receipts')
      .update({
        status: 'scanned',
        scanned_at: nowIso,
        scanned_by: adminId,
        scanned_by_name: adminName,
      })
      .eq('receipt_number', cleanNumber);

    if (error) {
      console.warn('[receiptService] Supabase update warning:', error.message);
    }
  } catch (err) {
    console.warn('[receiptService] Network error during status update:', err);
  }

  // 3. Dispatch live event
  try {
    window.dispatchEvent(new CustomEvent('nb_receipt_scanned', { detail: updatedRecord }));
  } catch {
    // Ignore in non-browser environments
  }

  return { success: true, record: updatedRecord };
}

/**
 * Calculates component demand analytics and time-series data from scanned receipts.
 * Simulates real purchase trends per hardware component.
 */
export async function getScannedPartsAnalytics(
  timeframe: 'today' | '7d' | '30d' = '7d'
): Promise<PartAnalyticsResult> {
  const allScanned = await getScannedReceipts(200);
  const pendingReceipts = await getPendingReceipts(true);

  const now = new Date();
  let daysWindow = 7;
  if (timeframe === 'today') daysWindow = 1;
  else if (timeframe === '30d') daysWindow = 30;

  const cutoff = new Date(now.getTime() - daysWindow * 24 * 60 * 60 * 1000);

  const filteredScanned = allScanned.filter((r) => {
    const scanDate = r.scannedAt ? new Date(r.scannedAt) : new Date(r.createdAt);
    return scanDate >= cutoff;
  });

  // Calculate overall metrics
  const totalScannedOrders = filteredScanned.length;
  const totalScannedRevenue = filteredScanned.reduce((sum, r) => sum + r.totalPrice, 0);

  const todayStr = now.toISOString().split('T')[0];
  const todayScanned = allScanned.filter((r) => {
    const d = r.scannedAt ? r.scannedAt.split('T')[0] : r.createdAt.split('T')[0];
    return d === todayStr;
  });
  const todayScannedCount = todayScanned.length;
  const todayScannedRevenue = todayScanned.reduce((sum, r) => sum + r.totalPrice, 0);

  // Aggregate by component part
  const partMap = new Map<string, PartAnalyticsItem>();
  const categoryLeaders: Record<string, PartAnalyticsItem[]> = {};

  for (const receipt of filteredScanned) {
    for (const item of receipt.items) {
      const key = `${item.category}:::${item.name}`;
      const existing = partMap.get(key) || {
        name: item.name,
        category: item.category,
        price: item.price,
        count: 0,
        totalValue: 0,
      };
      existing.count += 1;
      existing.totalValue += item.price;
      partMap.set(key, existing);
    }
  }

  const allParts = Array.from(partMap.values()).sort((a, b) => b.count - a.count);

  for (const part of allParts) {
    if (!categoryLeaders[part.category]) {
      categoryLeaders[part.category] = [];
    }
    categoryLeaders[part.category].push(part);
  }

  // Generate Daily Time-Series Buckets for the Line Graph
  const bucketDays = timeframe === 'today' ? 1 : timeframe === '7d' ? 7 : 14;
  const timeSeries: DailyPartSeries[] = [];

  if (timeframe === 'today') {
    // 6 4-hour intervals for today
    for (let h = 0; h < 24; h += 4) {
      const label = `${h.toString().padStart(2, '0')}:00`;
      const intervalStart = new Date(now);
      intervalStart.setHours(h, 0, 0, 0);
      const intervalEnd = new Date(now);
      intervalEnd.setHours(h + 3, 59, 59, 999);

      const matching = filteredScanned.filter((r) => {
        const time = new Date(r.scannedAt || r.createdAt).getTime();
        return time >= intervalStart.getTime() && time <= intervalEnd.getTime();
      });

      timeSeries.push({
        date: label,
        label,
        count: matching.length,
        revenue: matching.reduce((sum, r) => sum + r.totalPrice, 0),
      });
    }
  } else {
    for (let i = bucketDays - 1; i >= 0; i--) {
      const targetDate = new Date(now);
      targetDate.setDate(targetDate.getDate() - i);
      const dateKey = targetDate.toISOString().split('T')[0];
      const label = targetDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

      const matching = filteredScanned.filter((r) => {
        const scanIso = r.scannedAt || r.createdAt;
        return scanIso.startsWith(dateKey);
      });

      timeSeries.push({
        date: dateKey,
        label,
        count: matching.length,
        revenue: matching.reduce((sum, r) => sum + r.totalPrice, 0),
      });
    }
  }

  return {
    topParts: allParts.slice(0, 10),
    categoryLeaders,
    timeSeries,
    totalScannedOrders,
    totalScannedRevenue,
    activePendingCount: pendingReceipts.length,
    todayScannedCount,
    todayScannedRevenue,
  };
}

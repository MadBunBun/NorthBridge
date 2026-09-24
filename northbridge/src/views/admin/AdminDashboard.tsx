import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import type { BuildReceiptData } from '../../models/BuildModel';
import { decodeReceiptData } from '../../models/BuildModel';
import { printBuildReceipt } from '../../lib/receiptPrintHelper';
import { BuildReceiptModal } from '../components/BuildReceiptModal';
import {
  getPendingReceipts,
  getScannedReceipts,
  getScannedPartsAnalytics,
  markReceiptScanned,
  createQrReceipt,
  getQrReceipt,
  isReceiptExpired,
  type ReceiptRecord,
  type PartAnalyticsResult,
  type PartAnalyticsItem,
} from '../../lib/receiptService';
import {
  fetchSiteContent,
  updateSiteContent,
  resetSiteContent,
  type SiteContent,
} from '../../lib/siteContentService';
import { AdminLayout } from './AdminShared';
import heroDefaultImage from '../../assets/hero.png';

interface AdminDashboardProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
}

/* ---------------------------------------------------------------------------
   Clean Inline SVG Icons (Strictly No Emojis)
--------------------------------------------------------------------------- */

const QrCodeIcon: React.FC<{ size?: number; className?: string }> = ({ size = 18, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="3" width="7" height="7" />
    <rect x="14" y="3" width="7" height="7" />
    <rect x="14" y="14" width="7" height="7" />
    <rect x="3" y="14" width="7" height="7" />
  </svg>
);

const ClockIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const CheckCircleIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <polyline points="22 4 12 14.01 9 11.01" />
  </svg>
);

const AlertTriangleIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

const UploadIcon: React.FC<{ size?: number; className?: string }> = ({ size = 18, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

const SearchIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const RefreshIcon: React.FC<{ size?: number; className?: string }> = ({ size = 14, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="23 4 23 10 17 10" />
    <polyline points="1 20 1 14 7 14" />
    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
  </svg>
);

const ImageIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <polyline points="21 15 16 10 5 21" />
  </svg>
);

const EyeIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const DownloadIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const XIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const formatPeso = (val: number): string => `₱${Math.round(val).toLocaleString('en-US')}`;

const TODAY_LABEL = new Date().toLocaleDateString('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});

const PART_CATEGORIES = ['All', 'CPU', 'GPU', 'RAM', 'Motherboard', 'Storage', 'PSU', 'Cooler', 'Case'];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ navigateTo, authVM }) => {
  // State: Receipts Lists
  const [pendingReceipts, setPendingReceipts] = useState<ReceiptRecord[]>([]);
  const [scannedReceipts, setScannedReceipts] = useState<ReceiptRecord[]>([]);
  const [analytics, setAnalytics] = useState<PartAnalyticsResult | null>(null);
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState<'today' | '7d' | '30d'>('7d');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [pendingSearch, setPendingSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // State: QR Drag & Drop Scanner
  const [isDragOver, setIsDragOver] = useState(false);
  const [scannedResult, setScannedResult] = useState<{
    receipt: ReceiptRecord | null;
    rawText: string;
    error: string | null;
    statusNote: string | null;
  } | null>(null);
  const [isScanningAction, setIsScanningAction] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'warning' | 'error' } | null>(null);

  const showNotification = useCallback((message: string, type: 'success' | 'warning' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  }, []);

  // State: Viewing full receipt modal for scanned QR
  const [viewingReceipt, setViewingReceipt] = useState<BuildReceiptData | null>(null);

  // Helper to convert ReceiptRecord to BuildReceiptData
  const buildReceiptFromRecord = useCallback((record: ReceiptRecord): BuildReceiptData => {
    return {
      receiptNumber: record.receiptNumber,
      date: new Date(record.createdAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      customerName: record.customerName,
      customerEmail: record.customerEmail || undefined,
      useCase: record.useCase,
      items: record.items || [],
      totalPrice: record.totalPrice,
    };
  }, []);

  const handleViewScannedReceipt = useCallback((record: ReceiptRecord) => {
    setViewingReceipt(buildReceiptFromRecord(record));
  }, [buildReceiptFromRecord]);

  const handleDownloadScannedReceipt = useCallback((record: ReceiptRecord) => {
    const data = buildReceiptFromRecord(record);
    printBuildReceipt(data);
    showNotification(`Receipt PDF dialog opened for ${record.receiptNumber}.`, 'success');
  }, [buildReceiptFromRecord, showNotification]);

  // State: Site Content Customization
  const [, setSiteContent] = useState<SiteContent>({ homeHeroImage: null, productsBannerImage: null });
  const [homeHeroInput, setHomeHeroInput] = useState('');
  const [productsBannerInput, setProductsBannerInput] = useState('');
  const [savingMedia, setSavingMedia] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const homeHeroFileInputRef = useRef<HTMLInputElement | null>(null);
  const productsBannerFileInputRef = useRef<HTMLInputElement | null>(null);

  // Admin info
  const adminName =
    (authVM.user?.user_metadata?.first_name as string | undefined) ||
    authVM.user?.email?.split('@')[0] ||
    'Gilmore Counter Admin';

  // Data Loading
  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    try {
      const [pending, scanned, analyticsData, content] = await Promise.all([
        getPendingReceipts(true),
        getScannedReceipts(30),
        getScannedPartsAnalytics(analyticsTimeframe),
        fetchSiteContent(),
      ]);
      setPendingReceipts(pending);
      setScannedReceipts(scanned);
      setAnalytics(analyticsData);
      setSiteContent(content);
      setHomeHeroInput(content.homeHeroImage || '');
      setProductsBannerInput(content.productsBannerImage || '');
    } catch (err) {
      console.error('Failed to load admin dashboard data:', err);
    } finally {
      setLoading(false);
    }
  }, [analyticsTimeframe]);

  useEffect(() => {
    loadDashboardData();

    // Listen for live events
    const handleCreated = () => loadDashboardData();
    const handleScanned = () => loadDashboardData();
    window.addEventListener('nb_receipt_created', handleCreated);
    window.addEventListener('nb_receipt_scanned', handleScanned);

    return () => {
      window.removeEventListener('nb_receipt_created', handleCreated);
      window.removeEventListener('nb_receipt_scanned', handleScanned);
    };
  }, [loadDashboardData]);

  // QR Code Decoding logic
  const processDecodedString = useCallback(async (codeString: string) => {
    let receiptNumber = '';

    try {
      const trimmed = codeString.trim();

      // 1. Check if it's a URL (e.g., http://localhost:5173/?receipt=...)
      if (trimmed.includes('receipt=')) {
        try {
          const urlObj = new URL(trimmed, window.location.origin);
          const receiptParam = urlObj.searchParams.get('receipt');
          if (receiptParam) {
            // First check if it's a legacy base64 encoded receipt payload
            const decodedObj = decodeReceiptData(receiptParam);
            if (decodedObj?.receiptNumber) {
              receiptNumber = decodedObj.receiptNumber;
            } else {
              // Direct receipt number parameter: ?receipt=NB-2026-X8Y1-4921
              receiptNumber = receiptParam.trim();
            }
          }
        } catch {
          const match = trimmed.match(/receipt=([^&]+)/i);
          if (match) {
            const paramVal = decodeURIComponent(match[1]).trim();
            const decodedObj = decodeReceiptData(paramVal);
            receiptNumber = decodedObj?.receiptNumber || paramVal;
          }
        }
      }

      // 2. Pattern match for official NorthBridge receipt number format: NB-YYYY-XXXX-XXXX
      if (!receiptNumber) {
        const nbMatch = trimmed.match(/NB-\d{4}-[A-Z0-9]+-\d+/i);
        if (nbMatch) {
          receiptNumber = nbMatch[0].toUpperCase();
        } else {
          receiptNumber = trimmed;
        }
      }
    } catch {
      receiptNumber = codeString.trim();
    }

    if (!receiptNumber) {
      setScannedResult({
        receipt: null,
        rawText: codeString,
        error: 'Unable to detect a valid NorthBridge receipt code from the scanned image.',
        statusNote: null,
      });
      return;
    }

    // Lookup receipt in store (Supabase + localStorage cache)
    let found = await getQrReceipt(receiptNumber);

    // Fallback: If not yet in database but payload was a valid base64 receipt, register on the fly
    if (!found) {
      try {
        let base64Candidate = '';
        if (codeString.includes('receipt=')) {
          const urlObj = new URL(codeString, window.location.origin);
          base64Candidate = urlObj.searchParams.get('receipt') || '';
        } else {
          base64Candidate = codeString.trim();
        }
        if (base64Candidate) {
          const decodedObj = decodeReceiptData(base64Candidate);
          if (decodedObj?.receiptNumber) {
            found = await createQrReceipt(decodedObj, authVM.user?.id);
          }
        }
      } catch {
        // Ignore fallback error
      }
    }

    if (!found) {
      setScannedResult({
        receipt: null,
        rawText: receiptNumber,
        error: `Receipt "${receiptNumber}" not found in database.`,
        statusNote: null,
      });
      return;
    }

    let note: string | null = null;
    if (found.status === 'scanned') {
      note = `Already verified on ${new Date(found.scannedAt || '').toLocaleString('en-PH')} by ${found.scannedByName || 'Staff'}`;
    } else if (found.status === 'expired' || isReceiptExpired(found.expiresAt)) {
      note = 'Receipt has expired (valid only on date of issue).';
    } else {
      note = 'Valid for today · Ready for Gilmore counter processing';
    }

    setScannedResult({
      receipt: found,
      rawText: receiptNumber,
      error: null,
      statusNote: note,
    });
  }, [authVM.user?.id]);

  const handleQrImageFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      showNotification('Please drop a valid image file (PNG, JPEG, WebP).', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          showNotification('Failed to initialize 2D canvas context for decoding.', 'error');
          return;
        }

        const w = img.width;
        const h = img.height;
        let decodedText: string | null = null;

        // Pass 1: Original dimensions with attemptBoth (handles inverted/dark mode QRs)
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(img, 0, 0);
        let imageData = ctx.getImageData(0, 0, w, h);
        let code = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
        if (code?.data) {
          decodedText = code.data;
        }

        // Pass 2: Multi-scale downscale for screenshots / high-resolution images
        if (!decodedText) {
          const maxDim = Math.max(w, h);
          const targetSizes = [1200, 800, 600, 400];
          for (const target of targetSizes) {
            if (maxDim > target * 1.15) {
              const scale = target / maxDim;
              const sw = Math.round(w * scale);
              const sh = Math.round(h * scale);
              canvas.width = sw;
              canvas.height = sh;
              ctx.drawImage(img, 0, 0, sw, sh);
              imageData = ctx.getImageData(0, 0, sw, sh);
              code = jsQR(imageData.data, sw, sh, { inversionAttempts: 'attemptBoth' });
              if (code?.data) {
                decodedText = code.data;
                break;
              }
            }
          }
        }

        // Pass 3: Upscale for small snipping-tool snips or cropped badges (< 500px)
        if (!decodedText && Math.max(w, h) < 500) {
          const scale = 800 / Math.max(w, h);
          const sw = Math.round(w * scale);
          const sh = Math.round(h * scale);
          canvas.width = sw;
          canvas.height = sh;

          // Attempt nearest-neighbor (sharp pixel edges)
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0, sw, sh);
          imageData = ctx.getImageData(0, 0, sw, sh);
          code = jsQR(imageData.data, sw, sh, { inversionAttempts: 'attemptBoth' });
          if (code?.data) {
            decodedText = code.data;
          } else {
            // Attempt smooth bilinear
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(img, 0, 0, sw, sh);
            imageData = ctx.getImageData(0, 0, sw, sh);
            code = jsQR(imageData.data, sw, sh, { inversionAttempts: 'attemptBoth' });
            if (code?.data) {
              decodedText = code.data;
            }
          }
        }

        // Pass 4: Adaptive contrast binarization for poor lighting or glare
        if (!decodedText) {
          const sampleW = Math.min(w, 1000);
          const sampleH = Math.round(h * (sampleW / w));
          canvas.width = sampleW;
          canvas.height = sampleH;
          ctx.drawImage(img, 0, 0, sampleW, sampleH);
          imageData = ctx.getImageData(0, 0, sampleW, sampleH);
          const d = imageData.data;
          let sum = 0;
          const len = d.length;
          for (let i = 0; i < len; i += 4) {
            sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          }
          const avg = sum / (len / 4);
          const binarized = new Uint8ClampedArray(len);
          for (let i = 0; i < len; i += 4) {
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            const v = lum > avg ? 255 : 0;
            binarized[i] = v;
            binarized[i + 1] = v;
            binarized[i + 2] = v;
            binarized[i + 3] = 255;
          }
          code = jsQR(binarized, sampleW, sampleH, { inversionAttempts: 'attemptBoth' });
          if (code?.data) {
            decodedText = code.data;
          }
        }

        if (decodedText) {
          processDecodedString(decodedText);
          showNotification('QR code decoded successfully!', 'success');
        } else {
          setScannedResult({
            receipt: null,
            rawText: '',
            error: 'No QR code could be detected in this image. Ensure the image contains a clear, well-lit QR code.',
            statusNote: null,
          });
          showNotification('No QR code detected in the uploaded image.', 'warning');
        }
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  }, [processDecodedString, showNotification]);

  // Fulfill / Redeem scanned receipt
  const handleFulfillOrder = async (receiptNum: string) => {
    setIsScanningAction(true);
    try {
      const res = await markReceiptScanned(
        receiptNum,
        authVM.user?.id || 'admin-terminal',
        adminName
      );

      if (res.success && res.record) {
        showNotification(`Order ${receiptNum} marked as scanned and verified!`, 'success');
        setScannedResult((prev) =>
          prev ? { ...prev, receipt: res.record!, statusNote: 'Verified and marked as scanned' } : null
        );
        loadDashboardData();
      } else {
        showNotification(res.error || 'Failed to process order.', 'error');
      }
    } catch {
      showNotification('An error occurred during order verification.', 'error');
    } finally {
      setIsScanningAction(false);
    }
  };

  // Site Media updates
  const handleSaveSiteContent = async () => {
    setSavingMedia(true);
    try {
      const updated = await updateSiteContent(
        {
          homeHeroImage: homeHeroInput.trim() || null,
          productsBannerImage: productsBannerInput.trim() || null,
        },
        authVM.user?.id
      );
      setSiteContent(updated);
      showNotification('Storefront media updated successfully.', 'success');
    } catch {
      showNotification('Failed to update storefront media.', 'error');
    } finally {
      setSavingMedia(false);
    }
  };

  const handleResetSiteMedia = async (target: 'homeHeroImage' | 'productsBannerImage') => {
    setSavingMedia(true);
    try {
      const updated = await resetSiteContent(target, authVM.user?.id);
      setSiteContent(updated);
      if (target === 'homeHeroImage') setHomeHeroInput('');
      if (target === 'productsBannerImage') setProductsBannerInput('');
      showNotification(`Reset ${target === 'homeHeroImage' ? 'Homepage Hero' : 'Products Banner'} to default.`, 'success');
    } catch {
      showNotification('Failed to reset media.', 'error');
    } finally {
      setSavingMedia(false);
    }
  };

  const handleMediaFileUpload = (file: File, target: 'home' | 'products') => {
    if (!file.type.startsWith('image/')) {
      showNotification('Please select an image file.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (target === 'home') {
        setHomeHeroInput(dataUrl);
      } else {
        setProductsBannerInput(dataUrl);
      }
      showNotification('Image loaded into preview. Click "Save Changes" to publish.', 'success');
    };
    reader.readAsDataURL(file);
  };

  // Filtered lists
  const filteredPending = useMemo(() => {
    if (!pendingSearch.trim()) return pendingReceipts;
    const q = pendingSearch.toLowerCase();
    return pendingReceipts.filter(
      (r) =>
        r.receiptNumber.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        (r.customerEmail && r.customerEmail.toLowerCase().includes(q))
    );
  }, [pendingReceipts, pendingSearch]);

  // Line graph calculations
  const chartData = useMemo(() => {
    if (!analytics?.timeSeries || analytics.timeSeries.length === 0) return null;
    const maxVal = Math.max(...analytics.timeSeries.map((d) => d.count), 5);
    const height = 180;
    const width = 640;
    const padding = 36;
    const plotW = width - padding * 2;
    const plotH = height - padding * 2;

    const points = analytics.timeSeries.map((d, idx) => {
      const x = padding + (idx / Math.max(analytics.timeSeries.length - 1, 1)) * plotW;
      const y = height - padding - (d.count / maxVal) * plotH;
      return { x, y, ...d };
    });

    const pathString = points.reduce((acc, p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`;
      const prev = points[idx - 1];
      const cx = (prev.x + p.x) / 2;
      return `${acc} C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
    }, '');

    const areaString = `${pathString} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;

    return { points, pathString, areaString, maxVal, width, height, padding };
  }, [analytics]);

  const activeCategoryParts: PartAnalyticsItem[] = useMemo(() => {
    if (!analytics) return [];
    if (selectedCategory === 'All') return analytics.topParts;
    return analytics.categoryLeaders[selectedCategory] || [];
  }, [analytics, selectedCategory]);

  return (
    <AdminLayout
      title="Admin Dashboard"
      subtitle={`${TODAY_LABEL} · Gilmore IT Counter Terminal`}
      currentPage="admin-dashboard"
      navigateTo={navigateTo}
      authVM={authVM}
    >
      {/* Toast Notification */}
      {notification && (
        <div className={`admin-notification-toast ${notification.type}`}>
          {notification.type === 'success' && <CheckCircleIcon size={16} />}
          {notification.type === 'warning' && <AlertTriangleIcon size={16} />}
          {notification.type === 'error' && <AlertTriangleIcon size={16} />}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Top Metrics Cards */}
      <div className="admin-card-grid">
        <div className="admin-stat-card">
          <p className="admin-stat-label">Today's Scanned Orders</p>
          <p className="admin-stat-value">{analytics?.todayScannedCount ?? 0}</p>
          <p className="admin-stat-sub">
            {formatPeso(analytics?.todayScannedRevenue ?? 0)} counter revenue
          </p>
        </div>

        <div className="admin-stat-card">
          <p className="admin-stat-label">Active Pending Validations</p>
          <p className="admin-stat-value text-amber">{analytics?.activePendingCount ?? 0}</p>
          <p className="admin-stat-sub">Valid until 11:59 PM today</p>
        </div>

        <div className="admin-stat-card">
          <p className="admin-stat-label">Total Scanned Orders</p>
          <p className="admin-stat-value">{analytics?.totalScannedOrders ?? 0}</p>
          <p className="admin-stat-sub">
            {formatPeso(analytics?.totalScannedRevenue ?? 0)} total fulfilled
          </p>
        </div>

        <div className="admin-stat-card">
          <p className="admin-stat-label">Most Ordered Part</p>
          <p className="admin-stat-value text-truncate" style={{ fontSize: '18px' }}>
            {analytics?.topParts[0]?.name || 'No scans yet'}
          </p>
          <p className="admin-stat-sub">
            {analytics?.topParts[0]
              ? `${analytics.topParts[0].count} orders · ${analytics.topParts[0].category}`
              : 'Emulated purchases'}
          </p>
        </div>
      </div>

      {/* Interactive QR Scanner & Dropzone */}
      <div className="admin-panel qr-scanner-panel">
        <div className="panel-header">
          <div>
            <span className="panel-eyebrow">COUNTER CHECKOUT TOOL</span>
            <h2 className="panel-title">Drag &amp; Drop QR Code Scanner</h2>
            <p className="panel-subtitle">
              Drop customer QR receipt images to decode and verify build validity, or click to browse.
            </p>
          </div>

          <button
            type="button"
            className="btn-panel-action"
            onClick={() => loadDashboardData()}
            title="Refresh dashboard data"
          >
            <RefreshIcon size={14} />
            <span>Refresh</span>
          </button>
        </div>

        <div
          className={`qr-dropzone ${isDragOver ? 'drag-over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            if (e.dataTransfer.files?.[0]) {
              handleQrImageFile(e.dataTransfer.files[0]);
            }
          }}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: 'none' }}
            accept="image/*"
            onChange={(e) => {
              if (e.target.files?.[0]) {
                handleQrImageFile(e.target.files[0]);
              }
            }}
          />

          <div className="dropzone-icon-box">
            <QrCodeIcon size={36} />
          </div>

          <div className="dropzone-text-group">
            <p className="dropzone-primary-text">
              Drag and drop QR code image file here, or <span className="highlight-link">browse file</span>
            </p>
            <p className="dropzone-secondary-text">
              Accepts PNG, JPG, or WebP exported receipts · Validates 1-day expiration automatically
            </p>
          </div>
        </div>

        {/* Scanned Receipt Preview Dialog */}
        {scannedResult && (
          <div className="scanned-preview-card">
            {scannedResult.error ? (
              <div className="scan-error-row">
                <AlertTriangleIcon size={18} className="text-rose" />
                <div className="scan-error-content">
                  <span className="error-title">Verification Issue</span>
                  <p className="error-desc">{scannedResult.error}</p>
                </div>
                <button
                  type="button"
                  className="btn-dismiss-scan"
                  onClick={() => setScannedResult(null)}
                  title="Dismiss error"
                  aria-label="Dismiss error"
                >
                  <XIcon size={16} />
                </button>
              </div>
            ) : scannedResult.receipt ? (
              <div className="scan-success-wrapper">
                <div className="scan-success-grid">
                  <div className="scan-info-col">
                    <div className="scan-meta-header">
                      <span className="receipt-ref-pill">{scannedResult.receipt.receiptNumber}</span>
                      <span className={`status-pill pill-${scannedResult.receipt.status}`}>
                        {scannedResult.receipt.status === 'pending' && 'Valid Today · Pending'}
                        {scannedResult.receipt.status === 'scanned' && 'Verified & Scanned'}
                        {scannedResult.receipt.status === 'expired' && 'Expired'}
                      </span>
                    </div>

                    <p className="scan-customer-name">{scannedResult.receipt.customerName}</p>
                    <p className="scan-customer-sub">
                      {scannedResult.receipt.useCase} Build · {scannedResult.receipt.items.length} Components
                    </p>
                    <p className="scan-status-note">{scannedResult.statusNote}</p>
                  </div>

                  <div className="scan-action-col">
                    <div className="scan-price-box">
                      <span className="price-tag">Amount Due</span>
                      <span className="price-val">{formatPeso(scannedResult.receipt.totalPrice)}</span>
                    </div>

                    <div className="scan-btn-group">
                      <button
                        type="button"
                        className="btn-scan-action btn-scan-view"
                        onClick={() => handleViewScannedReceipt(scannedResult.receipt!)}
                        title="View itemized receipt quotation and component specifications"
                      >
                        <EyeIcon size={15} />
                        <span>View Receipt</span>
                      </button>

                      <button
                        type="button"
                        className="btn-scan-action btn-scan-download"
                        onClick={() => handleDownloadScannedReceipt(scannedResult.receipt!)}
                        title="Download official Gilmore receipt quotation as PDF or print"
                      >
                        <DownloadIcon size={15} />
                        <span>Download PDF</span>
                      </button>

                      {scannedResult.receipt.status === 'pending' && (
                        <button
                          type="button"
                          className="btn-fulfill-scan"
                          onClick={() => handleFulfillOrder(scannedResult.receipt!.receiptNumber)}
                          disabled={isScanningAction}
                        >
                          <CheckCircleIcon size={16} />
                          <span>{isScanningAction ? 'Fulfilling…' : 'Process Order & Mark Scanned'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-dismiss-scan"
                  onClick={() => setScannedResult(null)}
                  title="Close preview"
                  aria-label="Close preview"
                >
                  <XIcon size={16} />
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Dual Boxes: Pending Unscanned QRs vs Recently Scanned Orders */}
      <div className="dual-cards-row">
        {/* Box A: Active Pending QRs (Created Today) */}
        <div className="admin-panel half-panel">
          <div className="panel-header">
            <div>
              <div className="header-badge-row">
                <span className="panel-eyebrow">COUNTER QUEUE</span>
                <span className="badge-count count-amber">{filteredPending.length}</span>
              </div>
              <h3 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ClockIcon size={18} className="text-amber" />
                <span>Pending In-Store Validations</span>
              </h3>
              <p className="panel-subtitle">
                QR receipts generated today awaiting customer presentation and counter scanning.
              </p>
            </div>
          </div>

          <div className="table-search-row">
            <SearchIcon size={14} className="search-icon-muted" />
            <input
              type="text"
              className="table-search-input"
              placeholder="Search by customer name or receipt #..."
              value={pendingSearch}
              onChange={(e) => setPendingSearch(e.target.value)}
            />
          </div>

          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Receipt #</th>
                  <th>Customer</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredPending.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="table-empty-row">
                      {loading ? 'Loading pending receipts…' : 'No pending receipts awaiting validation today.'}
                    </td>
                  </tr>
                ) : (
                  filteredPending.map((rec) => (
                    <tr key={rec.id}>
                      <td className="font-mono highlight-link">{rec.receiptNumber}</td>
                      <td>
                        <div className="customer-cell">
                          <span className="customer-name">{rec.customerName}</span>
                          <span className="customer-usecase">{rec.useCase}</span>
                        </div>
                      </td>
                      <td className="font-mono">{formatPeso(rec.totalPrice)}</td>
                      <td>
                        <span className="status-pill pill-pending">Valid Today</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Box B: Latest Users / Orders Scanned by Admin */}
        <div className="admin-panel half-panel">
          <div className="panel-header">
            <div>
              <div className="header-badge-row">
                <span className="panel-eyebrow">FULFILLED ORDERS</span>
                <span className="badge-count count-emerald">{scannedReceipts.length}</span>
              </div>
              <h3 className="panel-title">Recently Scanned Orders</h3>
              <p className="panel-subtitle">
                Builds verified and fulfilled by counter staff (emulating completed purchases).
              </p>
            </div>
          </div>

          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Receipt #</th>
                  <th>Customer</th>
                  <th>Total</th>
                  <th>Scanned By</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {scannedReceipts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="table-empty-row">
                      {loading ? 'Loading scanned receipts…' : 'No scanned orders on record yet.'}
                    </td>
                  </tr>
                ) : (
                  scannedReceipts.slice(0, 10).map((rec) => (
                    <tr key={rec.id}>
                      <td className="font-mono">{rec.receiptNumber}</td>
                      <td>
                        <span className="customer-name">{rec.customerName}</span>
                      </td>
                      <td className="font-mono text-emerald">{formatPeso(rec.totalPrice)}</td>
                      <td>
                        <span className="admin-handler-tag">{rec.scannedByName || 'Admin'}</span>
                      </td>
                      <td className="date-cell">
                        {rec.scannedAt
                          ? new Date(rec.scannedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : 'Recent'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Part Purchase Demand Line Graph & Analytics */}
      <div className="admin-panel analytics-graph-panel">
        <div className="panel-header">
          <div>
            <span className="panel-eyebrow">COMPONENT DEMAND TELEMETRY</span>
            <h2 className="panel-title">Component Purchase Frequency</h2>
            <p className="panel-subtitle">
              Real-time trend analysis of most scanned and ordered hardware components across counter transactions.
            </p>
          </div>

          <div className="timeframe-pill-group">
            {(['today', '7d', '30d'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                className={`timeframe-pill-btn ${analyticsTimeframe === tf ? 'active' : ''}`}
                onClick={() => setAnalyticsTimeframe(tf)}
              >
                {tf === 'today' ? 'Today' : tf === '7d' ? 'Past 7 Days' : 'Past 30 Days'}
              </button>
            ))}
          </div>
        </div>

        {/* Category Pills Bar */}
        <div className="category-pills-bar">
          {PART_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`cat-pill-btn ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* SVG Line Graph */}
        <div className="graph-container">
          {chartData ? (
            <svg
              className="line-chart-svg"
              viewBox={`0 0 ${chartData.width} ${chartData.height}`}
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="curveGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#1200B7" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
                const y = chartData.height - chartData.padding - pct * (chartData.height - chartData.padding * 2);
                return (
                  <line
                    key={pct}
                    x1={chartData.padding}
                    y1={y}
                    x2={chartData.width - chartData.padding}
                    y2={y}
                    stroke="rgba(255, 255, 255, 0.08)"
                    strokeDasharray="4 4"
                  />
                );
              })}

              {/* Area Under Curve */}
              <path d={chartData.areaString} fill="url(#curveGradient)" />

              {/* Line Curve */}
              <path
                d={chartData.pathString}
                fill="none"
                stroke="#10b981"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Data Points */}
              {chartData.points.map((pt, i) => (
                <g key={i} className="chart-point-group">
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4"
                    fill="#10b981"
                    stroke="#0B0714"
                    strokeWidth="2"
                  />
                  <text
                    x={pt.x}
                    y={chartData.height - 10}
                    textAnchor="middle"
                    fill="rgba(255, 255, 255, 0.45)"
                    fontSize="10"
                    fontFamily="Outfit, sans-serif"
                  >
                    {pt.label}
                  </text>
                  <title>{`${pt.label}: ${pt.count} orders (${formatPeso(pt.revenue)})`}</title>
                </g>
              ))}
            </svg>
          ) : (
            <div className="graph-empty-state">No transaction trends available for this timeframe.</div>
          )}
        </div>

        {/* Top Scanned Components Leaderboard */}
        <div className="top-components-section">
          <h4 className="sub-section-title">
            Top Ordered {selectedCategory === 'All' ? 'Components' : selectedCategory} (Emulated Purchases)
          </h4>

          <div className="top-components-grid">
            {activeCategoryParts.length === 0 ? (
              <p className="empty-parts-note">No scanned orders for this category yet.</p>
            ) : (
              activeCategoryParts.slice(0, 6).map((part, index) => (
                <div key={`${part.category}-${part.name}`} className="part-leader-card">
                  <div className="part-rank">#{index + 1}</div>
                  <div className="part-info">
                    <span className="part-cat-tag">{part.category}</span>
                    <span className="part-name-title">{part.name}</span>
                    <div className="part-stats-row">
                      <span className="stat-count">{part.count} ordered</span>
                      <span className="stat-dot">·</span>
                      <span className="stat-price">{formatPeso(part.price)}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Section: Homepage Picture & Products Banner Customization */}
      <div className="admin-panel storefront-customization-panel">
        <div className="panel-header">
          <div>
            <span className="panel-eyebrow">STOREFRONT CONTENT &amp; MEDIA</span>
            <h2 className="panel-title">Storefront Image &amp; Banner Customization</h2>
            <p className="panel-subtitle">
              Update the Homepage Hero visual and the Products catalog banner with real-time live preview.
            </p>
          </div>

          <button
            type="button"
            className="btn-save-content"
            onClick={handleSaveSiteContent}
            disabled={savingMedia}
          >
            <CheckCircleIcon size={15} />
            <span>{savingMedia ? 'Saving Changes…' : 'Save Changes'}</span>
          </button>
        </div>

        <div className="media-editors-grid">
          {/* Box 1: Homepage Hero Visual */}
          <div className="media-editor-box">
            <div className="media-box-header">
              <span className="media-box-title">Homepage Hero Visual</span>
              <button
                type="button"
                className="btn-reset-media"
                onClick={() => handleResetSiteMedia('homeHeroImage')}
                disabled={savingMedia}
              >
                Reset to Default
              </button>
            </div>

            <div className="media-preview-container hero-preview-aspect">
              {homeHeroInput ? (
                <img
                  src={homeHeroInput}
                  alt="Homepage Hero Preview"
                  className="media-preview-img"
                  onError={() => showNotification('Homepage image failed to load. Check URL.', 'warning')}
                />
              ) : (
                <div className="default-hero-preview">
                  <img src={heroDefaultImage} alt="Default Hero" className="default-img-thumb" />
                  <span className="default-preview-label">Default Hero Asset</span>
                </div>
              )}
            </div>

            <div className="media-inputs-col">
              <div className="input-group">
                <label className="input-label">Image URL or Web Link</label>
                <input
                  type="text"
                  className="media-text-input"
                  placeholder="https://... (or choose file below)"
                  value={homeHeroInput}
                  onChange={(e) => setHomeHeroInput(e.target.value)}
                />
              </div>

              <div className="file-upload-row">
                <input
                  type="file"
                  ref={homeHeroFileInputRef}
                  style={{ display: 'none' }}
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleMediaFileUpload(e.target.files[0], 'home');
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn-upload-file"
                  onClick={() => homeHeroFileInputRef.current?.click()}
                >
                  <UploadIcon size={14} />
                  <span>Upload Image File</span>
                </button>
                <span className="input-hint">PNG, JPG, or WebP recommended (600x450 ratio)</span>
              </div>
            </div>
          </div>

          {/* Box 2: Products Page Banner */}
          <div className="media-editor-box">
            <div className="media-box-header">
              <span className="media-box-title">Products Page Banner</span>
              <button
                type="button"
                className="btn-reset-media"
                onClick={() => handleResetSiteMedia('productsBannerImage')}
                disabled={savingMedia}
              >
                Reset to Default
              </button>
            </div>

            <div className="media-preview-container banner-preview-aspect">
              {productsBannerInput ? (
                <img
                  src={productsBannerInput}
                  alt="Products Banner Preview"
                  className="media-preview-img"
                  onError={() => showNotification('Products banner image failed to load. Check URL.', 'warning')}
                />
              ) : (
                <div className="default-banner-preview">
                  <ImageIcon size={32} className="muted-preview-icon" />
                  <span className="default-preview-label">Default Catalog Banner Styling</span>
                </div>
              )}
            </div>

            <div className="media-inputs-col">
              <div className="input-group">
                <label className="input-label">Banner Image URL</label>
                <input
                  type="text"
                  className="media-text-input"
                  placeholder="https://... (or choose file below)"
                  value={productsBannerInput}
                  onChange={(e) => setProductsBannerInput(e.target.value)}
                />
              </div>

              <div className="file-upload-row">
                <input
                  type="file"
                  ref={productsBannerFileInputRef}
                  style={{ display: 'none' }}
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleMediaFileUpload(e.target.files[0], 'products');
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn-upload-file"
                  onClick={() => productsBannerFileInputRef.current?.click()}
                >
                  <UploadIcon size={14} />
                  <span>Upload Banner File</span>
                </button>
                <span className="input-hint">Wide horizontal image recommended (1200x340 ratio)</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        /* Admin Dashboard Styles */
        .admin-panel {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.08), rgba(94, 43, 79, 0.08));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 20px;
          padding: 24px 28px;
          display: flex;
          flex-direction: column;
          gap: 20px;
          backdrop-filter: blur(12px);
        }

        .panel-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          flex-wrap: wrap;
        }

        .panel-eyebrow {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.1em;
          color: #8ca0ff;
          text-transform: uppercase;
          display: block;
          margin-bottom: 2px;
        }

        .panel-title {
          font-size: 20px;
          font-weight: 700;
          margin: 0 0 4px;
        }

        .panel-subtitle {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.55);
          margin: 0;
        }

        .btn-panel-action {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: #ffffff;
          padding: 6px 14px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }

        .btn-panel-action:hover {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(255, 255, 255, 0.25);
        }

        /* Notifications */
        .admin-notification-toast {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 18px;
          border-radius: 12px;
          font-size: 13px;
          font-weight: 600;
          animation: fadeIn 0.2s ease;
        }

        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .admin-notification-toast.success {
          background: rgba(16, 185, 129, 0.18);
          border: 1px solid rgba(16, 185, 129, 0.35);
          color: #34d399;
        }

        .admin-notification-toast.warning {
          background: rgba(245, 158, 11, 0.18);
          border: 1px solid rgba(245, 158, 11, 0.35);
          color: #fbbf24;
        }

        .admin-notification-toast.error {
          background: rgba(239, 68, 68, 0.18);
          border: 1px solid rgba(239, 68, 68, 0.35);
          color: #f87171;
        }

        /* Dropzone */
        .qr-dropzone {
          border: 2px dashed rgba(255, 255, 255, 0.2);
          border-radius: 16px;
          padding: 36px 24px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          gap: 12px;
          background: rgba(255, 255, 255, 0.02);
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .qr-dropzone:hover, .qr-dropzone.drag-over {
          border-color: #8ca0ff;
          background: rgba(140, 160, 255, 0.05);
        }

        .dropzone-icon-box {
          color: #8ca0ff;
        }

        .dropzone-primary-text {
          font-size: 14px;
          font-weight: 600;
          margin: 0 0 4px;
          color: #ffffff;
        }

        .highlight-link {
          color: #8ca0ff;
          text-decoration: underline;
        }

        .dropzone-secondary-text {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.5);
          margin: 0;
        }

        /* Preview Card */
        .scanned-preview-card {
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 14px;
          padding: 16px 20px;
        }

        .scan-error-row {
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }

        .scan-error-content {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .error-title {
          font-size: 13px;
          font-weight: 700;
          color: #f87171;
        }

        .error-desc {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.75);
          margin: 0;
        }

        .scan-success-grid {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          flex-wrap: wrap;
        }

        .scan-info-col {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .scan-meta-header {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .receipt-ref-pill {
          font-family: 'JetBrains Mono', monospace;
          font-size: 13px;
          font-weight: 800;
          color: #8ca0ff;
        }

        .scan-customer-name {
          font-size: 16px;
          font-weight: 700;
          margin: 2px 0 0;
        }

        .scan-customer-sub {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.55);
          margin: 0;
        }

        .scan-status-note {
          font-size: 12px;
          font-weight: 600;
          color: #34d399;
          margin: 4px 0 0;
        }

        .scan-action-col {
          display: flex;
          align-items: center;
          gap: 18px;
        }

        .scan-price-box {
          display: flex;
          flex-direction: column;
          text-align: right;
        }

        .price-tag {
          font-size: 10px;
          color: rgba(255, 255, 255, 0.5);
          text-transform: uppercase;
        }

        .price-val {
          font-size: 20px;
          font-weight: 800;
          font-family: 'JetBrains Mono', monospace;
          color: #ffffff;
        }

        .scan-success-wrapper {
          position: relative;
          width: 100%;
        }

        .btn-dismiss-scan {
          position: absolute;
          top: -6px;
          right: -6px;
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.4);
          cursor: pointer;
          padding: 6px;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s ease;
        }

        .btn-dismiss-scan:hover {
          color: #ffffff;
          background: rgba(255, 255, 255, 0.08);
        }

        .scan-btn-group {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .btn-scan-action {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 9px 14px;
          font-size: 13px;
          font-weight: 600;
          border-radius: 9px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          color: #ffffff;
          cursor: pointer;
          transition: all 0.2s ease;
          white-space: nowrap;
        }

        .btn-scan-action:hover {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(255, 255, 255, 0.28);
          transform: translateY(-1px);
        }

        .btn-scan-view:hover {
          color: #8ca0ff;
          border-color: rgba(140, 160, 255, 0.4);
        }

        .btn-scan-download:hover {
          color: #34d399;
          border-color: rgba(52, 211, 153, 0.4);
        }

        .btn-fulfill-scan {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: #10b981;
          color: #042f2e;
          border: none;
          padding: 9px 16px;
          border-radius: 9px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s ease;
          white-space: nowrap;
        }

        .btn-fulfill-scan:hover:not(:disabled) {
          background: #059669;
          transform: translateY(-1px);
        }

        /* Dual Cards Row */
        .dual-cards-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 20px;
        }

        @media (max-width: 1024px) {
          .dual-cards-row {
            grid-template-columns: 1fr;
          }
        }

        .half-panel {
          min-height: 380px;
        }

        .header-badge-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .badge-count {
          font-size: 11px;
          font-weight: 700;
          font-family: 'JetBrains Mono', monospace;
          padding: 2px 7px;
          border-radius: 6px;
        }

        .count-amber {
          background: rgba(245, 158, 11, 0.2);
          color: #fbbf24;
        }

        .count-emerald {
          background: rgba(16, 185, 129, 0.2);
          color: #34d399;
        }

        .table-search-row {
          display: flex;
          align-items: center;
          gap: 8px;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 8px;
          padding: 6px 12px;
        }

        .search-icon-muted {
          color: rgba(255, 255, 255, 0.4);
        }

        .table-search-input {
          background: transparent;
          border: none;
          outline: none;
          color: #ffffff;
          font-size: 12px;
          flex: 1;
        }

        /* Table */
        .admin-table-container {
          overflow-x: auto;
        }

        .admin-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
        }

        .admin-table th {
          text-align: left;
          padding: 8px 10px;
          color: rgba(255, 255, 255, 0.5);
          font-weight: 600;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          font-size: 11px;
          text-transform: uppercase;
        }

        .admin-table td {
          padding: 10px 10px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          vertical-align: middle;
        }

        .table-empty-row {
          text-align: center;
          padding: 36px 10px !important;
          color: rgba(255, 255, 255, 0.4);
        }

        .customer-cell {
          display: flex;
          flex-direction: column;
        }

        .customer-name {
          font-weight: 600;
          color: #ffffff;
        }

        .customer-usecase {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.45);
        }

        .admin-handler-tag {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.7);
        }

        .date-cell {
          font-family: 'JetBrains Mono', monospace;
          color: rgba(255, 255, 255, 0.5);
          font-size: 11px;
        }

        .btn-quick-scan {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          background: rgba(16, 185, 129, 0.15);
          color: #34d399;
          border: 1px solid rgba(16, 185, 129, 0.3);
          padding: 4px 10px;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s;
        }

        .btn-quick-scan:hover {
          background: #10b981;
          color: #042f2e;
        }

        .status-pill {
          display: inline-block;
          font-size: 10px;
          font-weight: 700;
          font-family: 'JetBrains Mono', monospace;
          padding: 2px 7px;
          border-radius: 4px;
          text-transform: uppercase;
        }

        .pill-pending {
          background: rgba(245, 158, 11, 0.15);
          color: #fbbf24;
          border: 1px solid rgba(245, 158, 11, 0.3);
        }

        .pill-scanned {
          background: rgba(16, 185, 129, 0.15);
          color: #34d399;
          border: 1px solid rgba(16, 185, 129, 0.3);
        }

        .pill-expired {
          background: rgba(239, 68, 68, 0.15);
          color: #f87171;
          border: 1px solid rgba(239, 68, 68, 0.3);
        }

        /* Line Graph Section */
        .timeframe-pill-group {
          display: flex;
          align-items: center;
          gap: 6px;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 4px;
        }

        .timeframe-pill-btn {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.6);
          padding: 6px 12px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }

        .timeframe-pill-btn.active {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #ffffff;
        }

        .category-pills-bar {
          display: flex;
          align-items: center;
          gap: 8px;
          overflow-x: auto;
          padding-bottom: 4px;
        }

        .cat-pill-btn {
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: rgba(255, 255, 255, 0.65);
          padding: 6px 14px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: all 0.2s;
        }

        .cat-pill-btn:hover {
          color: #ffffff;
          border-color: rgba(255, 255, 255, 0.25);
        }

        .cat-pill-btn.active {
          background: #8ca0ff;
          color: #0a0510;
          border-color: #8ca0ff;
          font-weight: 700;
        }

        .graph-container {
          width: 100%;
          height: 190px;
          background: rgba(0, 0, 0, 0.25);
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 12px;
          padding: 10px;
          box-sizing: border-box;
        }

        .line-chart-svg {
          width: 100%;
          height: 100%;
          overflow: visible;
        }

        .graph-empty-state {
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          color: rgba(255, 255, 255, 0.4);
          font-size: 13px;
        }

        .top-components-section {
          margin-top: 10px;
        }

        .sub-section-title {
          font-size: 13px;
          font-weight: 700;
          color: rgba(255, 255, 255, 0.85);
          margin: 0 0 12px;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }

        .top-components-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
          gap: 12px;
        }

        .part-leader-card {
          display: flex;
          align-items: center;
          gap: 12px;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 12px 14px;
        }

        .part-rank {
          font-size: 14px;
          font-weight: 800;
          font-family: 'JetBrains Mono', monospace;
          color: #8ca0ff;
          width: 24px;
        }

        .part-info {
          display: flex;
          flex-direction: column;
          gap: 2px;
          flex: 1;
          min-width: 0;
        }

        .part-cat-tag {
          font-size: 9px;
          font-weight: 700;
          text-transform: uppercase;
          color: #34d399;
        }

        .part-name-title {
          font-size: 12px;
          font-weight: 700;
          color: #ffffff;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .part-stats-row {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          color: rgba(255, 255, 255, 0.5);
        }

        .stat-count {
          color: #8ca0ff;
          font-weight: 600;
        }

        .stat-price {
          font-family: 'JetBrains Mono', monospace;
        }

        /* Storefront Customization Section */
        .btn-save-content {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #ffffff;
          border: 1px solid rgba(255, 255, 255, 0.2);
          padding: 10px 18px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s;
        }

        .btn-save-content:hover:not(:disabled) {
          border-color: rgba(255, 255, 255, 0.4);
          transform: translateY(-1px);
        }

        .media-editors-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
        }

        @media (max-width: 1024px) {
          .media-editors-grid {
            grid-template-columns: 1fr;
          }
        }

        .media-editor-box {
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 14px;
          padding: 18px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .media-box-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .media-box-title {
          font-size: 14px;
          font-weight: 700;
        }

        .btn-reset-media {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.45);
          font-size: 11px;
          cursor: pointer;
          text-decoration: underline;
        }

        .btn-reset-media:hover {
          color: #f87171;
        }

        .media-preview-container {
          width: 100%;
          border-radius: 12px;
          overflow: hidden;
          background: #000000;
          border: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .hero-preview-aspect {
          height: 220px;
        }

        .banner-preview-aspect {
          height: 140px;
        }

        .media-preview-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .default-hero-preview {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          padding: 20px;
        }

        .default-img-thumb {
          max-height: 120px;
          object-fit: contain;
        }

        .default-banner-preview {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }

        .muted-preview-icon {
          color: rgba(255, 255, 255, 0.3);
        }

        .default-preview-label {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.4);
        }

        .media-inputs-col {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .input-group {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .input-label {
          font-size: 11px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.6);
        }

        .media-text-input {
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 8px;
          padding: 8px 12px;
          color: #ffffff;
          font-size: 12px;
          outline: none;
        }

        .media-text-input:focus {
          border-color: #8ca0ff;
        }

        .file-upload-row {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .btn-upload-file {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: #ffffff;
          padding: 6px 12px;
          border-radius: 8px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }

        .btn-upload-file:hover {
          background: rgba(255, 255, 255, 0.12);
        }

        .input-hint {
          font-size: 10px;
          color: rgba(255, 255, 255, 0.4);
        }

        .font-mono {
          font-family: 'JetBrains Mono', monospace;
        }

        .text-amber {
          color: #fbbf24;
        }

        .text-emerald {
          color: #34d399;
        }

        .text-rose {
          color: #f87171;
        }
      `}</style>

      {/* Scanned Receipt Inspection & PDF Modal */}
      {viewingReceipt && (
        <BuildReceiptModal
          isOpen={Boolean(viewingReceipt)}
          onClose={() => setViewingReceipt(null)}
          receiptData={viewingReceipt}
          authVM={authVM}
        />
      )}
    </AdminLayout>
  );
};

import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';
import type { BuildReceiptData, ReceiptItem, CommunityBuild, CommunityBuildPart } from '../../models/BuildModel';
import { encodeReceiptData } from '../../models/BuildModel';
import type { Category, Product } from '../../models/ProductModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { uploadImageToR2 } from '../../lib/storageService';
import { cleanPartName } from '../BuilderView';

interface SlotState {
  chosen: Product | null;
  alternatives: Product[];
  source: 'ai' | 'manual' | null;
}

interface BuildCompletionModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'receipt' | 'upload';
  slots?: Record<Category, SlotState>;
  receiptData?: BuildReceiptData | null;
  totalPrice?: number;
  useCase?: string;
  authVM?: ReturnType<typeof useAuthViewModel>;
  onPublished?: (newBuild: CommunityBuild) => void;
}

export const BuildCompletionModal: React.FC<BuildCompletionModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'receipt',
  slots,
  receiptData,
  totalPrice,
  useCase = 'Gaming',
  authVM,
  onPublished,
}) => {
  const [activeTab, setActiveTab] = useState<'receipt' | 'upload'>(initialTab);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  // Upload tab states
  const [title, setTitle] = useState(`${useCase} Custom PC Build`);
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  // Sync initial tab whenever modal is opened
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setUploadSuccess(false);
      setUploadError(null);
    }
  }, [isOpen, initialTab]);

  // Derive author name
  const authorName =
    authVM?.user?.user_metadata?.first_name
      ? `${authVM.user.user_metadata.first_name} ${authVM.user.user_metadata.last_name || ''}`.trim()
      : authVM?.user?.email?.split('@')[0] || 'Gilmore Builder';

  // Active parts list
  const activeParts: CommunityBuildPart[] = useMemo(() => {
    if (!slots) return [];
    return (Object.entries(slots) as [Category, SlotState][])
      .filter(([_, slot]) => Boolean(slot.chosen))
      .map(([cat, slot]) => ({
        category: cat,
        name: cleanPartName(slot.chosen!.name, slot.chosen!.brand),
        specs: Object.entries(slot.chosen!.specs || {})
          .slice(0, 2)
          .map(([k, v]) => `${k}: ${v}`)
          .join(' · '),
        price: slot.chosen!.price,
      }));
  }, [slots]);

  // Derive full receipt data
  const receipt: BuildReceiptData = useMemo(() => {
    if (receiptData) return receiptData;

    const items: ReceiptItem[] = activeParts.map((p) => ({
      category: p.category,
      name: p.name,
      specs: p.specs,
      price: p.price,
    }));

    const computedTotal = totalPrice ?? items.reduce((sum, item) => sum + item.price, 0);

    const timestamp = new Date().toLocaleDateString('en-PH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const receiptNum = `NB-${new Date().getFullYear()}-${Date.now().toString(36).slice(-4).toUpperCase()}-${randomSuffix}`;

    return {
      receiptNumber: receiptNum,
      date: timestamp,
      customerName: authorName,
      customerEmail: authVM?.user?.email,
      useCase: useCase || 'Custom PC',
      items,
      totalPrice: computedTotal,
    };
  }, [receiptData, activeParts, totalPrice, authorName, useCase, authVM]);

  // Generate QR Code data URL
  useEffect(() => {
    if (!isOpen) return;

    try {
      const encoded = encodeReceiptData(receipt);
      const shareUrl = `${window.location.origin}${window.location.pathname}?receipt=${encoded}`;

      QRCode.toDataURL(shareUrl, {
        width: 320,
        margin: 2,
        color: {
          dark: '#0a0b0d',
          light: '#ffffff',
        },
      })
        .then((url) => setQrDataUrl(url))
        .catch((err) => console.error('Failed to render QR Code:', err));
    } catch (err) {
      console.error('Failed to encode receipt link:', err);
    }
  }, [isOpen, receipt]);

  if (!isOpen) return null;

  // Handlers
  const handlePrint = () => {
    window.print();
  };

  const handleCopyLink = () => {
    try {
      const encoded = encodeReceiptData(receipt);
      const shareUrl = `${window.location.origin}${window.location.pathname}?receipt=${encoded}`;
      navigator.clipboard.writeText(shareUrl).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    } catch (err) {
      console.warn('Failed to copy receipt link:', err);
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `NorthBridge-${receipt.receiptNumber}-QR.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handlePublish = async () => {
    if (!title.trim()) {
      setUploadError('Please provide a title for your build.');
      return;
    }

    setUploading(true);
    setUploadError(null);

    try {
      let finalImageUrl: string | undefined = undefined;

      if (imageFile) {
        const uploadResult = await uploadImageToR2(imageFile, 'builds');
        finalImageUrl = uploadResult.publicUrl;
      }

      const newBuild: CommunityBuild = {
        id: `build-${Date.now()}`,
        author: authorName,
        title: title.trim(),
        description:
          description.trim() ||
          `Custom Gilmore build configured with ${activeParts.length} components for ${useCase.toLowerCase()} performance.`,
        imageUrl: finalImageUrl,
        price: receipt.totalPrice,
        likes: 0,
        parts: activeParts,
      };

      try {
        const existingRaw = localStorage.getItem('nb_community_builds');
        const existing: CommunityBuild[] = existingRaw ? JSON.parse(existingRaw) : [];
        localStorage.setItem('nb_community_builds', JSON.stringify([newBuild, ...existing]));
      } catch (err) {
        console.warn('Failed to store community build locally:', err);
      }

      onPublished?.(newBuild);
      setUploadSuccess(true);
      setTimeout(() => {
        onClose();
        setUploadSuccess(false);
      }, 1500);
    } catch (err: any) {
      console.error('[BuildCompletionModal] Publish error:', err);
      setUploadError(err.message || 'Failed to upload photo or publish build.');
    } finally {
      setUploading(false);
    }
  };

  // Financial calculations
  const vatRate = 0.12;
  const netOfVat = Math.round(receipt.totalPrice / (1 + vatRate));
  const vatAmount = receipt.totalPrice - netOfVat;

  return (
    <div className="completion-modal-backdrop" onClick={onClose}>
      <div
        className="completion-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Top Header & Tab Controls (Hidden during print) */}
        <div className="modal-top-bar receipt-no-print">
          <div>
            <span className="modal-eyebrow">BUILD COMPLETED</span>
            <h2 className="modal-title">Your Custom PC Is Ready!</h2>
            <p className="modal-subtitle">
              Choose an action: get your in-store redeemable QR receipt or upload your completed rig to the community showcase.
            </p>
          </div>

          <button type="button" className="btn-close-modal" onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>

        {/* Tab Switcher (Hidden during print) */}
        <div className="modal-tab-nav receipt-no-print">
          <button
            type="button"
            className={`tab-nav-btn ${activeTab === 'receipt' ? 'active' : ''}`}
            onClick={() => setActiveTab('receipt')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
            </svg>
            <span>In-Store QR Receipt (Redeem In-Store)</span>
          </button>

          <button
            type="button"
            className={`tab-nav-btn ${activeTab === 'upload' ? 'active' : ''}`}
            onClick={() => setActiveTab('upload')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <span>Upload to Completed Builds</span>
          </button>
        </div>

        {/* ================= TAB 1: IN-STORE QR RECEIPT ================= */}
        {activeTab === 'receipt' && (
          <div className="tab-content receipt-tab-view">
            {/* Quick Action Toolbar */}
            <div className="receipt-action-toolbar receipt-no-print">
              <div className="redeem-instore-banner">
                <span className="redeem-badge">REDEEM IN-STORE</span>
                <span className="redeem-text">
                  Show or scan this QR code at our Gilmore IT checkout counter for immediate parts pickup, reservation, and assembly!
                </span>
              </div>

              <div className="toolbar-buttons">
                <button
                  type="button"
                  className="btn-toolbar btn-download-qr-main"
                  onClick={handleDownloadQr}
                  title="Download high-resolution QR code image to your device"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  <span>Download QR Code</span>
                </button>

                <button
                  type="button"
                  className="btn-toolbar btn-print-main"
                  onClick={handlePrint}
                  title="Print official receipt or save as PDF"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="6 9 6 2 18 2 18 9" />
                    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                    <rect x="6" y="14" width="12" height="8" />
                  </svg>
                  <span>Print / Save PDF</span>
                </button>

                <button
                  type="button"
                  className="btn-toolbar btn-share-link"
                  onClick={handleCopyLink}
                  title="Copy shareable link"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>{copied ? 'Copied!' : 'Share Link'}</span>
                </button>
              </div>
            </div>

            {/* Printable Receipt Paper Canvas */}
            <div id="printable-receipt" className="receipt-paper">
              {/* Receipt Header */}
              <div className="receipt-header">
                <div className="receipt-brand">
                  <div className="receipt-logo-mark">
                    <span className="logo-letter">N</span>
                  </div>
                  <div>
                    <h1 className="receipt-store-title">NORTHBRIDGE GILMORE IT</h1>
                    <p className="receipt-store-subtitle">Official Custom PC Build Receipt & Specification Document</p>
                    <p className="receipt-store-address">
                      Gilmore Avenue, New Manila, Quezon City · Tel: (02) 8721-XXXX · https://northbridge.ph
                    </p>
                  </div>
                </div>

                <div className="receipt-meta-box">
                  <div className="meta-badge">IN-STORE REDEEMABLE</div>
                  <div className="meta-row">
                    <span className="meta-label">Receipt No:</span>
                    <span className="meta-val highlight-ref">{receipt.receiptNumber}</span>
                  </div>
                  <div className="meta-row">
                    <span className="meta-label">Date:</span>
                    <span className="meta-val">{receipt.date}</span>
                  </div>
                </div>
              </div>

              <hr className="receipt-divider" />

              {/* Client & Profile Info */}
              <div className="receipt-info-grid">
                <div className="info-block">
                  <span className="info-label">CLIENT / BUILDER</span>
                  <p className="info-value">{receipt.customerName}</p>
                  {receipt.customerEmail && <p className="info-sub">{receipt.customerEmail}</p>}
                </div>

                <div className="info-block">
                  <span className="info-label">BUILD PROFILE / TIER</span>
                  <p className="info-value">{receipt.useCase} Specification</p>
                  <p className="info-sub">Custom Component Assembly</p>
                </div>

                <div className="info-block">
                  <span className="info-label">WARRANTY & SUPPORT</span>
                  <p className="info-value">1-Year Gilmore Store Warranty</p>
                  <p className="info-sub">Plus Official Manufacturer Warranty</p>
                </div>
              </div>

              {/* Component Items Breakdown Table */}
              <div className="receipt-table-wrapper">
                <table className="receipt-table">
                  <thead>
                    <tr>
                      <th className="th-item">Component & Category</th>
                      <th className="th-qty">Qty</th>
                      <th className="th-price">Unit Price</th>
                      <th className="th-amount">Amount (PHP)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receipt.items.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="empty-parts-cell">
                          No components selected in this build.
                        </td>
                      </tr>
                    ) : (
                      receipt.items.map((item, idx) => (
                        <tr key={`${item.category}-${idx}`}>
                          <td className="td-item">
                            <div className="item-cat-badge">{item.category}</div>
                            <div className="item-details">
                              <div className="item-name">{item.name}</div>
                              {item.specs && <div className="item-specs">{item.specs}</div>}
                            </div>
                          </td>
                          <td className="td-qty">1</td>
                          <td className="td-price">₱{item.price.toLocaleString('en-PH')}</td>
                          <td className="td-amount">₱{item.price.toLocaleString('en-PH')}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* QR Code & Totals Split */}
              <div className="receipt-summary-container">
                {/* Downloadable QR Code Card */}
                <div className="receipt-qr-card">
                  <div className="qr-image-wrap">
                    {qrDataUrl ? (
                      <img src={qrDataUrl} alt="Receipt QR Code" className="qr-code-img" />
                    ) : (
                      <div className="qr-loading">Generating QR…</div>
                    )}
                  </div>
                  <div className="qr-instructions">
                    <span className="qr-title">SCAN OR DOWNLOAD QR</span>
                    <p className="qr-desc">
                      Scan with your smartphone camera to view this digital receipt anywhere, or present it at our Gilmore counter to redeem your build.
                    </p>
                    {qrDataUrl && (
                      <button
                        type="button"
                        className="btn-download-qr-link receipt-no-print"
                        onClick={handleDownloadQr}
                      >
                        ⬇ Download QR Code Image (.PNG)
                      </button>
                    )}
                  </div>
                </div>

                {/* Financial Totals */}
                <div className="receipt-totals-card">
                  <div className="totals-row">
                    <span>Components Subtotal:</span>
                    <span className="totals-val">₱{receipt.totalPrice.toLocaleString('en-PH')}</span>
                  </div>
                  <div className="totals-row sub-row">
                    <span>Net of VAT:</span>
                    <span className="totals-val">₱{netOfVat.toLocaleString('en-PH')}</span>
                  </div>
                  <div className="totals-row sub-row">
                    <span>VAT (12% Included):</span>
                    <span className="totals-val">₱{vatAmount.toLocaleString('en-PH')}</span>
                  </div>
                  <hr className="totals-divider" />
                  <div className="totals-row grand-total-row">
                    <div>
                      <span className="grand-total-label">TOTAL AMOUNT DUE</span>
                      <span className="vat-badge">VAT INCLUSIVE</span>
                    </div>
                    <span className="grand-total-val">₱{receipt.totalPrice.toLocaleString('en-PH')}</span>
                  </div>
                </div>
              </div>

              {/* Official Store Footer */}
              <div className="receipt-footer">
                <div className="footer-notes">
                  <p className="footer-highlight">Thank you for building with NorthBridge Gilmore IT!</p>
                  <p className="footer-disclaimer">
                    This document serves as an authentic system build receipt and parts quotation. Present this QR receipt or printed document to our Gilmore service counter for warranty claims or assembly pickup.
                  </p>
                </div>
                <div className="footer-stamp">
                  <div className="stamp-box">
                    <span className="stamp-icon">🛡️</span>
                    <span className="stamp-text">NORTHBRIDGE VERIFIED</span>
                    <span className="stamp-sub">GILMORE IT HUB</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: UPLOAD TO COMPLETED BUILDS ================= */}
        {activeTab === 'upload' && (
          <div className="tab-content upload-tab-view">
            {uploadSuccess ? (
              <div className="upload-success-view">
                <div className="success-icon">✓</div>
                <h3>Build Published Successfully!</h3>
                <p>Your custom PC rig has been published to the Completed Builds Showcase.</p>
              </div>
            ) : (
              <div className="upload-form-body">
                {/* Photo Dropzone */}
                <div className="photo-upload-section">
                  <label className="field-label">PC Photo (Cloudflare R2)</label>
                  <label className={`photo-dropzone${uploading ? ' uploading' : ''}`}>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      hidden
                      disabled={uploading}
                    />
                    {imagePreview ? (
                      <div className="preview-wrap">
                        <img src={imagePreview} alt="PC preview" className="photo-preview-img" />
                        <span className="change-photo-badge">Change Photo</span>
                      </div>
                    ) : (
                      <div className="dropzone-empty">
                        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                          <circle cx="12" cy="13" r="4" />
                        </svg>
                        <span className="dropzone-title">Click or drop a picture of your PC</span>
                        <span className="dropzone-hint">
                          Compressed to WebP client-side and securely hosted on Cloudflare R2
                        </span>
                      </div>
                    )}
                  </label>
                </div>

                {/* Build Details */}
                <div className="form-group">
                  <label className="field-label">Build Title</label>
                  <input
                    type="text"
                    className="form-input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Gilmore Stealth · 1440p High FPS Gaming Rig"
                    disabled={uploading}
                  />
                </div>

                <div className="form-group">
                  <label className="field-label">Builder Description / Notes</label>
                  <textarea
                    className="form-textarea"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Share cable management tips, thermals, game benchmarks, or Gilmore pickup experience..."
                    disabled={uploading}
                  />
                </div>

                {/* Parts Summary Pill Box */}
                <div className="parts-summary-box">
                  <div className="parts-summary-head">
                    <span className="summary-title">Included Components ({activeParts.length})</span>
                    <span className="summary-total">₱{receipt.totalPrice.toLocaleString('en-PH')}</span>
                  </div>
                  <div className="parts-summary-list">
                    {activeParts.map((p) => (
                      <div className="parts-summary-item" key={p.category}>
                        <span className="part-cat">{p.category}:</span>
                        <span className="part-val">{p.name}</span>
                        <span className="part-cost">₱{p.price.toLocaleString('en-PH')}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {uploadError && <div className="modal-error-banner">{uploadError}</div>}

                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={onClose}
                    disabled={uploading}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-primary-publish"
                    onClick={handlePublish}
                    disabled={uploading || activeParts.length === 0}
                  >
                    {uploading ? 'Uploading to R2…' : 'Publish to Completed Builds'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <style>{`
        .completion-modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(4, 4, 10, 0.88);
          backdrop-filter: blur(10px);
          display: flex;
          align-items: flex-start;
          justify-content: center;
          padding: 24px 16px;
          z-index: 10000;
          overflow-y: auto;
          animation: modalFadeIn 0.2s ease;
        }

        @keyframes modalFadeIn {
          from { opacity: 0; transform: scale(0.98); }
          to { opacity: 1; transform: scale(1); }
        }

        .completion-modal-card {
          width: 100%;
          max-width: 860px;
          background: #0d091b;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 20px;
          padding: 28px;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.75);
          display: flex;
          flex-direction: column;
          gap: 18px;
          color: #ffffff;
          box-sizing: border-box;
        }

        .modal-top-bar {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          padding-bottom: 16px;
        }

        .modal-eyebrow {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.1em;
          color: #8ca0ff;
          text-transform: uppercase;
        }

        .modal-title {
          font-size: 22px;
          font-weight: 800;
          margin: 4px 0 6px;
        }

        .modal-subtitle {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.65);
          margin: 0;
          line-height: 1.4;
        }

        .btn-close-modal {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 22px;
          cursor: pointer;
          padding: 4px 8px;
          border-radius: 6px;
        }

        .btn-close-modal:hover {
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
        }

        /* Tabs Nav */
        .modal-tab-nav {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          background: rgba(255, 255, 255, 0.04);
          padding: 6px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.08);
        }

        .tab-nav-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 10px 14px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 700;
          color: rgba(255, 255, 255, 0.65);
          background: transparent;
          border: none;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .tab-nav-btn:hover {
          color: #ffffff;
          background: rgba(255, 255, 255, 0.06);
        }

        .tab-nav-btn.active {
          color: #ffffff;
          background: linear-gradient(135deg, #4f46e5, #7c3aed);
          box-shadow: 0 4px 12px rgba(79, 70, 229, 0.35);
        }

        /* Action Toolbar */
        .receipt-action-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: rgba(16, 185, 129, 0.06);
          border: 1px solid rgba(16, 185, 129, 0.25);
          border-radius: 12px;
          padding: 12px 18px;
          gap: 16px;
        }

        .redeem-instore-banner {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .redeem-badge {
          display: inline-block;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #10b981;
          text-transform: uppercase;
        }

        .redeem-text {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.85);
          line-height: 1.35;
        }

        .toolbar-buttons {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .btn-toolbar {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 12px;
          font-size: 12px;
          font-weight: 600;
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.2s ease;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: rgba(255, 255, 255, 0.06);
          color: #ffffff;
        }

        .btn-toolbar:hover {
          background: rgba(255, 255, 255, 0.12);
        }

        .btn-download-qr-main {
          background: #10b981;
          border-color: #10b981;
          color: #000000;
          font-weight: 700;
        }

        .btn-download-qr-main:hover {
          background: #059669;
          border-color: #059669;
          color: #ffffff;
        }

        .btn-print-main {
          background: #6366f1;
          border-color: #6366f1;
          color: #ffffff;
        }

        .btn-print-main:hover {
          background: #4f46e5;
        }

        /* Printable Receipt Document */
        .receipt-paper {
          background: #0f1016;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 16px;
          padding: 32px 36px;
          box-shadow: 0 16px 40px rgba(0, 0, 0, 0.6);
          margin-top: 14px;
        }

        .receipt-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 20px;
        }

        .receipt-brand {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .receipt-logo-mark {
          width: 44px;
          height: 44px;
          background: linear-gradient(135deg, #6366f1, #aa3bff);
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .logo-letter {
          color: #ffffff;
          font-weight: 900;
          font-size: 22px;
        }

        .receipt-store-title {
          font-size: 19px;
          font-weight: 800;
          letter-spacing: 0.04em;
          color: #ffffff;
          margin: 0 0 3px;
        }

        .receipt-store-subtitle {
          font-size: 12px;
          font-weight: 600;
          color: #8ca0ff;
          margin: 0 0 3px;
        }

        .receipt-store-address {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.5);
          margin: 0;
        }

        .receipt-meta-box {
          text-align: right;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 10px 14px;
          min-width: 220px;
        }

        .meta-badge {
          display: inline-block;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #10b981;
          background: rgba(16, 185, 129, 0.12);
          border: 1px solid rgba(16, 185, 129, 0.3);
          border-radius: 4px;
          padding: 2px 6px;
          margin-bottom: 6px;
        }

        .meta-row {
          display: flex;
          justify-content: space-between;
          font-size: 12px;
          gap: 8px;
          margin-top: 3px;
        }

        .meta-label {
          color: rgba(255, 255, 255, 0.5);
        }

        .meta-val {
          font-weight: 600;
          color: rgba(255, 255, 255, 0.85);
          font-family: 'JetBrains Mono', monospace;
        }

        .meta-val.highlight-ref {
          color: #8ca0ff;
          font-weight: 700;
        }

        .receipt-divider {
          border: none;
          height: 1px;
          background: rgba(255, 255, 255, 0.1);
          margin: 20px 0;
        }

        .receipt-info-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 16px;
          margin-bottom: 22px;
        }

        .info-block {
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 10px;
          padding: 12px 14px;
        }

        .info-label {
          display: block;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.06em;
          color: rgba(255, 255, 255, 0.45);
          margin-bottom: 4px;
        }

        .info-value {
          font-size: 13px;
          font-weight: 700;
          color: #ffffff;
          margin: 0 0 2px;
        }

        .info-sub {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.5);
          margin: 0;
        }

        /* Table */
        .receipt-table-wrapper {
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 12px;
          overflow: hidden;
          margin-bottom: 22px;
        }

        .receipt-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
        }

        .receipt-table th {
          background: rgba(255, 255, 255, 0.05);
          padding: 10px 14px;
          text-align: left;
          font-size: 11px;
          font-weight: 700;
          color: rgba(255, 255, 255, 0.6);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }

        .receipt-table th.th-qty, .receipt-table td.td-qty {
          text-align: center;
          width: 50px;
        }

        .receipt-table th.th-price, .receipt-table td.td-price {
          text-align: right;
          width: 120px;
        }

        .receipt-table th.th-amount, .receipt-table td.td-amount {
          text-align: right;
          width: 130px;
        }

        .receipt-table td {
          padding: 10px 14px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          vertical-align: middle;
        }

        .receipt-table tbody tr:last-child td {
          border-bottom: none;
        }

        .td-item {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .item-cat-badge {
          display: inline-block;
          font-size: 10px;
          font-weight: 700;
          color: #8ca0ff;
          background: rgba(99, 102, 241, 0.15);
          border: 1px solid rgba(99, 102, 241, 0.3);
          border-radius: 4px;
          padding: 2px 7px;
          min-width: 76px;
          text-align: center;
        }

        .item-details {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .item-name {
          font-weight: 600;
          color: #ffffff;
        }

        .item-specs {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.45);
        }

        .td-qty {
          color: rgba(255, 255, 255, 0.7);
        }

        .td-price {
          color: rgba(255, 255, 255, 0.6);
          font-family: 'JetBrains Mono', monospace;
        }

        .td-amount {
          font-weight: 700;
          color: #ffffff;
          font-family: 'JetBrains Mono', monospace;
        }

        .empty-parts-cell {
          text-align: center;
          padding: 20px;
          color: rgba(255, 255, 255, 0.5);
          font-style: italic;
        }

        /* Totals & QR */
        .receipt-summary-container {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 18px;
          margin-bottom: 22px;
        }

        .receipt-qr-card {
          display: flex;
          align-items: center;
          gap: 16px;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 14px 16px;
        }

        .qr-image-wrap {
          width: 96px;
          height: 96px;
          background: #ffffff;
          border-radius: 8px;
          padding: 4px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .qr-code-img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }

        .qr-instructions {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .qr-title {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.06em;
          color: #8ca0ff;
        }

        .qr-desc {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.6);
          line-height: 1.35;
          margin: 0;
        }

        .btn-download-qr-link {
          align-self: flex-start;
          background: transparent;
          border: none;
          color: #10b981;
          font-size: 11px;
          font-weight: 700;
          padding: 3px 0;
          cursor: pointer;
          text-decoration: underline;
        }

        .btn-download-qr-link:hover {
          color: #34d399;
        }

        .receipt-totals-card {
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 14px 18px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 6px;
        }

        .totals-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.7);
        }

        .totals-row.sub-row {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.45);
        }

        .totals-val {
          font-weight: 600;
          font-family: 'JetBrains Mono', monospace;
          color: rgba(255, 255, 255, 0.85);
        }

        .totals-divider {
          border: none;
          height: 1px;
          background: rgba(255, 255, 255, 0.1);
          margin: 4px 0;
        }

        .grand-total-row {
          margin-top: 4px;
        }

        .grand-total-label {
          display: block;
          font-size: 12px;
          font-weight: 800;
          color: #ffffff;
        }

        .vat-badge {
          display: inline-block;
          font-size: 9px;
          color: rgba(255, 255, 255, 0.4);
        }

        .grand-total-val {
          font-size: 20px;
          font-weight: 900;
          color: #10b981;
          font-family: 'JetBrains Mono', monospace;
        }

        /* Footer */
        .receipt-footer {
          border-top: 1px dashed rgba(255, 255, 255, 0.12);
          padding-top: 16px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
        }

        .footer-notes {
          max-width: 500px;
        }

        .footer-highlight {
          font-size: 12px;
          font-weight: 700;
          color: #ffffff;
          margin: 0 0 4px;
        }

        .footer-disclaimer {
          font-size: 10px;
          color: rgba(255, 255, 255, 0.4);
          line-height: 1.4;
          margin: 0;
        }

        .footer-stamp {
          flex-shrink: 0;
        }

        .stamp-box {
          border: 2px dashed rgba(16, 185, 129, 0.5);
          border-radius: 8px;
          padding: 8px 12px;
          text-align: center;
          background: rgba(16, 185, 129, 0.04);
        }

        .stamp-icon {
          font-size: 16px;
          display: block;
        }

        .stamp-text {
          display: block;
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 0.06em;
          color: #10b981;
        }

        .stamp-sub {
          display: block;
          font-size: 8px;
          font-weight: 700;
          color: rgba(255, 255, 255, 0.4);
        }

        /* Upload Tab Form */
        .upload-form-body {
          display: flex;
          flex-direction: column;
          gap: 16px;
          margin-top: 8px;
        }

        .field-label {
          display: block;
          font-size: 12px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.7);
          margin-bottom: 6px;
        }

        .photo-dropzone {
          display: block;
          border: 2px dashed rgba(255, 255, 255, 0.2);
          border-radius: 14px;
          padding: 22px;
          text-align: center;
          cursor: pointer;
          background: rgba(255, 255, 255, 0.02);
          transition: all 0.2s ease;
        }

        .photo-dropzone:hover {
          border-color: #6366f1;
          background: rgba(99, 102, 241, 0.05);
        }

        .dropzone-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          color: rgba(255, 255, 255, 0.7);
        }

        .dropzone-title {
          font-size: 14px;
          font-weight: 600;
        }

        .dropzone-hint {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.4);
        }

        .preview-wrap {
          position: relative;
          width: 100%;
          max-height: 240px;
          overflow: hidden;
          border-radius: 10px;
        }

        .photo-preview-img {
          width: 100%;
          height: auto;
          max-height: 240px;
          object-fit: cover;
          border-radius: 10px;
        }

        .change-photo-badge {
          position: absolute;
          bottom: 10px;
          right: 10px;
          background: rgba(0, 0, 0, 0.75);
          backdrop-filter: blur(4px);
          font-size: 11px;
          font-weight: 600;
          padding: 5px 10px;
          border-radius: 6px;
          color: #ffffff;
        }

        .form-input, .form-textarea {
          width: 100%;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 10px;
          padding: 10px 14px;
          color: #ffffff;
          font-size: 14px;
          box-sizing: border-box;
          font-family: inherit;
        }

        .form-input:focus, .form-textarea:focus {
          outline: none;
          border-color: #8ca0ff;
        }

        .parts-summary-box {
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 14px;
        }

        .parts-summary-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding-bottom: 8px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          margin-bottom: 10px;
        }

        .summary-title {
          font-size: 12px;
          font-weight: 700;
          color: rgba(255, 255, 255, 0.7);
          text-transform: uppercase;
        }

        .summary-total {
          font-size: 16px;
          font-weight: 800;
          color: #10b981;
        }

        .parts-summary-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
          max-height: 130px;
          overflow-y: auto;
        }

        .parts-summary-item {
          display: flex;
          align-items: center;
          font-size: 12px;
          gap: 8px;
        }

        .part-cat {
          font-weight: 700;
          color: #8ca0ff;
          min-width: 80px;
        }

        .part-val {
          flex: 1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          color: rgba(255, 255, 255, 0.85);
        }

        .part-cost {
          font-weight: 600;
          color: rgba(255, 255, 255, 0.6);
        }

        .modal-error-banner {
          background: rgba(239, 68, 68, 0.15);
          border: 1px solid rgba(239, 68, 68, 0.4);
          color: #fca5a5;
          padding: 10px 14px;
          border-radius: 8px;
          font-size: 13px;
        }

        .modal-footer {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
          padding-top: 10px;
        }

        .btn-ghost {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: rgba(255, 255, 255, 0.7);
          padding: 10px 18px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
        }

        .btn-ghost:hover {
          background: rgba(255, 255, 255, 0.05);
          color: #ffffff;
        }

        .btn-primary-publish {
          background: linear-gradient(135deg, #4f46e5, #7c3aed);
          border: none;
          color: #ffffff;
          padding: 10px 20px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 4px 12px rgba(79, 70, 229, 0.35);
        }

        .btn-primary-publish:hover {
          background: linear-gradient(135deg, #4338ca, #6d28d9);
        }

        .upload-success-view {
          text-align: center;
          padding: 40px 20px;
        }

        .success-icon {
          width: 50px;
          height: 50px;
          border-radius: 50%;
          background: #10b981;
          color: #000;
          font-size: 28px;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 16px;
        }

        /* Responsive */
        @media (max-width: 720px) {
          .completion-modal-card {
            padding: 20px 16px;
          }
          .receipt-paper {
            padding: 20px 16px;
          }
          .receipt-action-toolbar {
            flex-direction: column;
            align-items: flex-start;
          }
          .toolbar-buttons {
            width: 100%;
            justify-content: flex-start;
            flex-wrap: wrap;
          }
          .receipt-header {
            flex-direction: column;
          }
          .receipt-meta-box {
            text-align: left;
            width: 100%;
          }
          .receipt-info-grid {
            grid-template-columns: 1fr;
          }
          .receipt-summary-container {
            grid-template-columns: 1fr;
          }
          .receipt-footer {
            flex-direction: column;
            align-items: flex-start;
          }
        }

        /* Print styles */
        @media print {
          body {
            background: #ffffff !important;
            color: #000000 !important;
          }

          body * {
            visibility: hidden;
          }

          #printable-receipt, #printable-receipt * {
            visibility: visible;
          }

          #printable-receipt {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: #ffffff !important;
            color: #000000 !important;
            border: 1px solid #cccccc !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            padding: 24px !important;
            margin: 0 !important;
          }

          .receipt-no-print {
            display: none !important;
          }

          .receipt-store-title {
            color: #000000 !important;
          }

          .receipt-store-subtitle, .info-label, .meta-label, .receipt-store-address, .item-specs, .td-price {
            color: #444444 !important;
          }

          .item-name, .info-value, .meta-val, .td-amount {
            color: #000000 !important;
          }

          .receipt-meta-box, .info-block, .receipt-table-wrapper, .receipt-qr-card, .receipt-totals-card {
            background: #fafafa !important;
            border-color: #dddddd !important;
          }

          .receipt-table th {
            background: #f0f0f0 !important;
            color: #000000 !important;
            border-bottom-color: #cccccc !important;
          }

          .receipt-table td {
            border-bottom-color: #eeeeee !important;
          }

          .item-cat-badge {
            background: #eef2ff !important;
            color: #3730a3 !important;
            border-color: #c7d2fe !important;
          }

          .grand-total-val {
            color: #047857 !important;
          }

          .receipt-footer {
            border-top-color: #cccccc !important;
          }

          .footer-highlight {
            color: #000000 !important;
          }

          .footer-disclaimer {
            color: #555555 !important;
          }

          .stamp-box {
            border-color: #047857 !important;
            background: #f0fdf4 !important;
          }

          .stamp-text {
            color: #047857 !important;
          }
        }
      `}</style>
    </div>
  );
};

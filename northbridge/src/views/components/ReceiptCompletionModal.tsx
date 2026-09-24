import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import type { BuildReceiptData, ReceiptItem } from '../../models/BuildModel';
import { createQrReceipt } from '../../lib/receiptService';
import { printBuildReceipt } from '../../lib/receiptPrintHelper';
import type { Category, Product } from '../../models/ProductModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { cleanPartName } from '../BuilderView';

interface SlotState {
  chosen: Product | null;
  alternatives: Product[];
  source: 'ai' | 'manual' | null;
}

interface ReceiptCompletionModalProps {
  isOpen: boolean;
  onClose: () => void;
  slots?: Record<Category, SlotState>;
  receiptData?: BuildReceiptData | null;
  totalPrice?: number;
  useCase?: string;
  authVM?: ReturnType<typeof useAuthViewModel>;
}

export const ReceiptCompletionModal: React.FC<ReceiptCompletionModalProps> = ({
  isOpen,
  onClose,
  slots,
  receiptData,
  totalPrice,
  useCase = 'Gaming',
  authVM,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  // Derive author name
  const authorName =
    authVM?.user?.user_metadata?.first_name
      ? `${authVM.user.user_metadata.first_name} ${authVM.user.user_metadata.last_name || ''}`.trim()
      : authVM?.user?.email?.split('@')[0] || 'Gilmore Builder';

  // Active parts list
  const activeParts = useMemo(() => {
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

  // Generate QR Code data URL preview purely on client
  useEffect(() => {
    if (!isOpen) return;

    try {
      const receiptUrl = `${window.location.origin}${window.location.pathname}?receipt=${receipt.receiptNumber}`;

      QRCode.toDataURL(receiptUrl, {
        width: 360,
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
  const handlePrint = async () => {
    try {
      await createQrReceipt(receipt, authVM?.user?.id);
    } catch (err) {
      console.warn('Failed to register receipt on print:', err);
    }
    printBuildReceipt(receipt);
  };

  const handleCopyLink = () => {
    try {
      const receiptUrl = `${window.location.origin}${window.location.pathname}?receipt=${receipt.receiptNumber}`;
      navigator.clipboard.writeText(receiptUrl).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    } catch (err) {
      console.warn('Failed to copy receipt link:', err);
    }
  };

  const handleDownloadQr = async () => {
    if (!qrDataUrl) return;
    try {
      // Register in database & cache with 3-hour expiration rule upon download
      await createQrReceipt(receipt, authVM?.user?.id);
    } catch (err) {
      console.warn('Failed to register receipt on download:', err);
    }
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `NorthBridge-${receipt.receiptNumber}-QR.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
        {/* Top Header (Hidden during print) */}
        <div className="modal-top-bar receipt-no-print">
          <div>
            <span className="modal-eyebrow">BUILD COMPLETED</span>
            <h2 className="modal-title">Your Custom PC Is Ready!</h2>
          </div>

          <button type="button" className="btn-close-modal" onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>

        <div className="tab-content receipt-tab-view">
          {/* 3-Hour Validity Explanation Banner */}
          <div className="validity-callout-banner receipt-no-print">
            <div className="validity-icon-box">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <div className="validity-content">
              <div className="validity-header-row">
                <span className="validity-title">VALID FOR 3 HOURS</span>
                <span className="validity-badge">Expires in 3 Hours</span>
              </div>
              <p className="validity-text">
                This QR receipt remains valid for 3 hours once downloaded or printed.
                Present this QR code or bring the printed document to our NorthBridge Gilmore IT checkout counter for immediate
                parts reservation, inspection, and counter assembly. Receipts expire after 3 hours to guarantee live stock
                and pricing accuracy.
              </p>
            </div>
          </div>

          {/* Combined Redeem In-Store + QR panel */}
          <div className="redeem-instore-banner receipt-no-print">
            <div className="redeem-body">
              <div className="qr-image-wrap">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Receipt QR Code" className="qr-code-img" />
                ) : (
                  <div className="qr-loading">Generating QR…</div>
                )}
              </div>

              <div className="redeem-info">
                <span className="redeem-badge">REDEEM IN-STORE</span>
                <p className="redeem-text">
                  Show or scan this QR code at our Gilmore IT checkout counter for immediate parts pickup, reservation, and assembly!
                </p>

                <div className="toolbar-buttons">
                  {qrDataUrl && (
                    <button
                      type="button"
                      className="btn-toolbar btn-download-qr-btn"
                      onClick={handleDownloadQr}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="7 10 12 15 17 10" />
                        <line x1="12" y1="15" x2="12" y2="3" />
                      </svg>
                      <span>Download QR Code</span>
                    </button>
                  )}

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
            </div>
          </div>

          {/* Printable Receipt Paper Canvas */}
          <div id="printable-receipt" className="receipt-paper">
          {/* Receipt Header */}
          <div className="receipt-header">
            <div className="header-card account-user-card">
              <span className="info-label">ACCOUNT USER</span>
              <p className="info-value">{receipt.customerName}</p>
              <p className="info-sub">{receipt.customerEmail || 'No account linked'}</p>
              <p className="info-sub">{receipt.useCase}</p>
            </div>

            <div className="header-card receipt-brand">
              <h1 className="receipt-store-title">NORTHBRIDGE GILMORE IT</h1>

              <div className="receipt-meta-inline">
                <span className="meta-badge">IN-STORE REDEEMABLE</span>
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
          </div>

            <hr className="receipt-divider" />

            {/* Component Items Breakdown Table */}
            <div className="receipt-table-wrapper">
              <table className="receipt-table">
                <thead>
                  <tr>
                    <th className="th-item">Component & Category</th>
                    <th className="th-price">Unit Price</th>
                    <th className="th-amount">Amount (PHP)</th>
                  </tr>
                </thead>
                <tbody>
                  {receipt.items.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="empty-parts-cell">
                        No components selected in this build.
                      </td>
                    </tr>
                  ) : (
                    receipt.items.map((item, idx) => (
                      <tr key={`${item.category}-${idx}`}>
                        <td className="td-item">
                          <div className="item-details">
                            <div className="item-cat-badge">{item.category}</div>
                            <div className="item-name">{item.name}</div>
                            {item.specs && <div className="item-specs">{item.specs}</div>}
                          </div>
                        </td>
                        <td className="td-price">₱{item.price.toLocaleString('en-PH')}</td>
                        <td className="td-amount">₱{item.price.toLocaleString('en-PH')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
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
        </div>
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
          margin: 4px 0 0;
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

        /* Top Panels: Redeem In-Store + Scan/Download QR */

        .redeem-instore-banner {
          display: flex;
          flex-direction: column;
          gap: 14px;
          width: 100%;
          background: rgba(16, 185, 129, 0.06);
          border: 1px solid rgba(16, 185, 129, 0.25);
          border-radius: 12px;
          padding: 16px 20px;
          box-sizing: border-box;
        }

        .redeem-badge {
          display: inline-block;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #10b981;
          text-transform: uppercase;
        }

        .redeem-body {
          display: flex;
          align-items: center;
          gap: 18px;
        }

        .redeem-info {
          display: flex;
          flex-direction: column;
          gap: 12px;
          flex: 1;
          min-width: 0;
        }

        .redeem-text {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.85);
          line-height: 1.35;
          margin: 0;
        }

        .toolbar-buttons {
          display: flex;
          align-items: stretch;
          gap: 10px;
          flex-wrap: wrap;
        }

        .btn-toolbar {
          flex: 1;
          min-width: 140px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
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

        .btn-download-qr-btn {
          background: #10b981;
          border-color: #10b981;
          color: #000000;
        }

        .btn-download-qr-btn:hover {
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
          display: grid;
          grid-template-columns: 1fr 1fr;
          align-items: stretch;
          gap: 20px;
        }

        .header-card {
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 10px;
          padding: 18px 20px;
        }

        .receipt-brand {
          display: flex;
          flex-direction: column;
        }

        .receipt-store-title {
          font-size: 19px;
          font-weight: 800;
          letter-spacing: 0.04em;
          color: #ffffff;
          margin: 0 0 3px;
        }

        .receipt-meta-inline {
          display: flex;
          flex-direction: column;
          gap: 4px;
          margin-top: 10px;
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

      .account-user-card {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .info-label {
        display: block;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.06em;
        color: rgba(255, 255, 255, 0.45);
        margin-bottom: 8px;
      }

      .info-value {
        font-size: 17px;
        font-weight: 700;
        color: #ffffff;
        margin: 0 0 6px;
      }

      .info-sub {
        font-size: 13px;
        color: rgba(255, 255, 255, 0.6);
        margin: 0 0 3px;
        line-height: 1.5;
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

        .item-details {
          display: flex;
          flex-direction: column;
          gap: 4px;
          align-items: flex-start;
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
        }

        .item-name {
          font-weight: 600;
          color: #ffffff;
        }

        .item-specs {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.45);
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

        /* QR Card */

        .qr-image-wrap {
          width: 120px;
          height: 120px;
          background: #ffffff;
          border-radius: 8px;
          padding: 6px;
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

        .qr-loading {
          font-size: 10px;
          color: #666;
          text-align: center;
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
          margin-bottom: 22px;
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

        /* Responsive */
        @media (max-width: 720px) {
          .completion-modal-card {
            padding: 20px 16px;
          }
          .receipt-paper {
            padding: 20px 16px;
          }
          .redeem-body {
            flex-direction: column;
            align-items: flex-start;
          }
          .receipt-header {
            grid-template-columns: 1fr;
          }
          .receipt-footer {
            flex-direction: column;
            align-items: flex-start;
          }
        }

        /* Validity Callout Banner */
        .validity-callout-banner {
          display: flex;
          align-items: flex-start;
          gap: 14px;
          background: rgba(245, 158, 11, 0.08);
          border: 1px solid rgba(245, 158, 11, 0.28);
          border-radius: 12px;
          padding: 14px 18px;
          margin-bottom: 12px;
          box-sizing: border-box;
        }

        .validity-icon-box {
          color: #fbbf24;
          margin-top: 2px;
          flex-shrink: 0;
        }

        .validity-content {
          display: flex;
          flex-direction: column;
          gap: 4px;
          flex: 1;
        }

        .validity-header-row {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .validity-title {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #fbbf24;
        }

        .validity-badge {
          font-size: 10px;
          font-weight: 700;
          font-family: 'JetBrains Mono', monospace;
          background: rgba(245, 158, 11, 0.18);
          color: #fde68a;
          padding: 2px 8px;
          border-radius: 4px;
          border: 1px solid rgba(245, 158, 11, 0.35);
        }

        .validity-text {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.85);
          line-height: 1.45;
          margin: 0;
        }

        /* Print styles: strictly 1 clean page */
        @media print {
          @page {
            size: portrait;
            margin: 8mm 10mm;
          }

          html, body {
            height: auto !important;
            overflow: visible !important;
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          /* Hide outer app components and modal controls */
          .receipt-no-print,
          .topbar-root,
          footer,
          .modal-top-bar,
          .completion-modal-backdrop,
          .completion-modal-card {
            background: transparent !important;
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
            min-height: auto !important;
            position: static !important;
          }

          #printable-receipt {
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            background: #ffffff !important;
            color: #000000 !important;
            border: 1px solid #cbd5e1 !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            padding: 16px 20px !important;
            margin: 0 !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          .receipt-header,
          .receipt-table-wrapper,
          .receipt-totals-card,
          .receipt-footer {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          .receipt-table th {
            background: #f1f5f9 !important;
            color: #334155 !important;
            border-bottom: 2px solid #cbd5e1 !important;
          }

          .receipt-table td {
            border-bottom: 1px solid #f1f5f9 !important;
            padding: 6px 8px !important;
          }

          .receipt-store-title {
            color: #000000 !important;
          }

          .grand-total-val {
            color: #047857 !important;
          }

          .stamp-box {
            border-color: #047857 !important;
            background: #f0fdf4 !important;
          }
        }
      `}</style>
    </div>
  );
};
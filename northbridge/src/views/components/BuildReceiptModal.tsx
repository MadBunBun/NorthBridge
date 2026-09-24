import React, { useState, useEffect, useMemo } from 'react';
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

interface BuildReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  receiptData?: BuildReceiptData | null;
  slots?: Record<Category, SlotState>;
  totalPrice?: number;
  useCase?: string;
  authVM?: ReturnType<typeof useAuthViewModel>;
}

export const BuildReceiptModal: React.FC<BuildReceiptModalProps> = ({
  isOpen,
  onClose,
  receiptData,
  slots,
  totalPrice,
  useCase,
  authVM,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  // Derive full receipt data either from passed receiptData prop or active slots/build state
  const receipt: BuildReceiptData = useMemo(() => {
    if (receiptData) return receiptData;

    const items: ReceiptItem[] = slots
      ? (Object.entries(slots) as [Category, SlotState][])
          .filter(([_, slot]) => Boolean(slot.chosen))
          .map(([cat, slot]) => ({
            category: cat,
            name: cleanPartName(slot.chosen!.name, slot.chosen!.brand),
            specs: Object.entries(slot.chosen!.specs || {})
              .slice(0, 2)
              .map(([k, v]) => `${k}: ${v}`)
              .join(' · '),
            price: slot.chosen!.price,
          }))
      : [];

    const computedTotal = totalPrice ?? items.reduce((sum, item) => sum + item.price, 0);

    const userName =
      authVM?.user?.user_metadata?.first_name
        ? `${authVM.user.user_metadata.first_name} ${authVM.user.user_metadata.last_name || ''}`.trim()
        : authVM?.user?.email?.split('@')[0] || 'Gilmore Builder';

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
      customerName: userName,
      customerEmail: authVM?.user?.email,
      useCase: useCase || 'Custom PC',
      items,
      totalPrice: computedTotal,
    };
  }, [receiptData, slots, totalPrice, useCase, authVM]);

  // Generate QR code for mobile scanning preview purely on client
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
        .catch((err) => console.error('QR code generation failed:', err));
    } catch (err) {
      console.error('Error preparing QR share link:', err);
    }
  }, [isOpen, receipt]);

  if (!isOpen) return null;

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
      await createQrReceipt(receipt, authVM?.user?.id);
    } catch (err) {
      console.warn('Failed to register receipt on download:', err);
    }
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `NorthBridge-${receipt.receiptNumber}-QR.png`;
    link.click();
  };

  // Financial calculations
  const vatRate = 0.12;
  const netOfVat = Math.round(receipt.totalPrice / (1 + vatRate));
  const vatAmount = receipt.totalPrice - netOfVat;

  return (
    <div className="receipt-modal-backdrop" onClick={onClose}>
      <div
        className="receipt-modal-container"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Top Control Bar (Hidden on print) */}
        <div className="receipt-control-bar receipt-no-print">
          <div className="control-bar-left">
            <span className="control-tag">DIGITAL RECEIPT & QUOTATION</span>
            <span className="control-sub">Ready to print, download as PDF, or scan via mobile QR</span>
          </div>

          <div className="control-bar-actions">
            <button
              type="button"
              className="btn-receipt-action btn-copy"
              onClick={handleCopyLink}
              title="Copy public link to this receipt"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <span>{copied ? 'Link Copied!' : 'Share Link'}</span>
            </button>

            <button
              type="button"
              className="btn-receipt-action btn-print"
              onClick={handlePrint}
              title="Print document or Save as PDF"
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
              className="btn-receipt-close"
              onClick={onClose}
              aria-label="Close modal"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Printable Receipt Paper Canvas */}
        <div id="printable-receipt" className="receipt-paper">
          {/* Header Section */}
          <div className="receipt-header">
            <div className="receipt-brand">
              <div className="receipt-logo-mark">
                <span className="logo-letter">N</span>
                <div className="logo-pulse" />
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
              <div className="meta-badge">VERIFIED SPECIFICATION</div>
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

          {/* Customer & Build Metadata */}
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

          {/* Totals & QR Verification Split */}
          <div className="receipt-summary-container">
            {/* QR Code Card */}
            <div className="receipt-qr-card">
              <div className="qr-image-wrap">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Receipt QR Code" className="qr-code-img" />
                ) : (
                  <div className="qr-loading">Generating QR…</div>
                )}
              </div>
              <div className="qr-instructions">
                <span className="qr-title">SCAN TO VERIFY RECEIPT</span>
                <p className="qr-desc">
                  Scan this QR code with any smartphone camera to open and inspect this digital receipt document instantly.
                </p>
                {qrDataUrl && (
                  <button
                    type="button"
                    className="btn-download-qr receipt-no-print"
                    onClick={handleDownloadQr}
                  >
                    Download QR Image
                  </button>
                )}
              </div>
            </div>

            {/* Financial Calculations Table */}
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

          {/* Official Gilmore Store Footer & Disclaimer */}
          <div className="receipt-footer">
            <div className="footer-notes">
              <p className="footer-highlight">Thank you for building with NorthBridge Gilmore IT!</p>
              <p className="footer-disclaimer">
                This document serves as an authentic system build receipt and parts quotation. Bring this QR receipt or printed document to our Gilmore service counter for warranty claims or assembly pickup.
              </p>
            </div>
            <div className="footer-stamp">
              <div className="stamp-box">
                <span className="stamp-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <polyline points="9 12 11 14 15 10" />
                  </svg>
                </span>
                <span className="stamp-text">NORTHBRIDGE VERIFIED</span>
                <span className="stamp-sub">GILMORE IT HUB</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .receipt-modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(4, 4, 10, 0.88);
          backdrop-filter: blur(10px);
          display: flex;
          align-items: flex-start;
          justify-content: center;
          padding: 30px 16px;
          z-index: 10000;
          overflow-y: auto;
          animation: receiptFadeIn 0.2s ease;
        }

        @keyframes receiptFadeIn {
          from { opacity: 0; transform: scale(0.98); }
          to { opacity: 1; transform: scale(1); }
        }

        .receipt-modal-container {
          width: 100%;
          max-width: 820px;
          display: flex;
          flex-direction: column;
          gap: 16px;
          color: #ffffff;
        }

        .receipt-control-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: #13141c;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 14px;
          padding: 12px 20px;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
        }

        .control-bar-left {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .control-tag {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #8ca0ff;
          text-transform: uppercase;
        }

        .control-sub {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.65);
        }

        .control-bar-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .btn-receipt-action {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 8px 14px;
          font-size: 13px;
          font-weight: 600;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          cursor: pointer;
          transition: all 0.2s ease;
          background: rgba(255, 255, 255, 0.06);
          color: #ffffff;
        }

        .btn-receipt-action:hover {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(255, 255, 255, 0.25);
        }

        .btn-receipt-action.btn-print {
          background: #6366f1;
          border-color: #6366f1;
          color: #ffffff;
        }

        .btn-receipt-action.btn-print:hover {
          background: #4f46e5;
          border-color: #4f46e5;
        }

        .btn-receipt-close {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 20px;
          cursor: pointer;
          padding: 6px 10px;
          border-radius: 6px;
        }

        .btn-receipt-close:hover {
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
        }

        /* Printable Receipt Document Styling */
        .receipt-paper {
          background: #0f1016;
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 18px;
          padding: 36px 40px;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.7);
          position: relative;
          overflow: hidden;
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
          width: 46px;
          height: 46px;
          background: linear-gradient(135deg, #6366f1, #aa3bff);
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          box-shadow: 0 4px 15px rgba(99, 102, 241, 0.35);
        }

        .logo-letter {
          color: #ffffff;
          font-weight: 900;
          font-size: 24px;
          letter-spacing: -0.05em;
        }

        .receipt-store-title {
          font-size: 20px;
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
          margin: 22px 0;
        }

        .receipt-info-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 16px;
          margin-bottom: 24px;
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

        /* Table Styling */
        .receipt-table-wrapper {
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 12px;
          overflow: hidden;
          margin-bottom: 24px;
        }

        .receipt-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
        }

        .receipt-table th {
          background: rgba(255, 255, 255, 0.05);
          padding: 10px 16px;
          text-align: left;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.05em;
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
          padding: 12px 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          vertical-align: middle;
        }

        .receipt-table tbody tr:last-child td {
          border-bottom: none;
        }

        .receipt-table tbody tr:hover {
          background: rgba(255, 255, 255, 0.02);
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
          padding: 24px;
          color: rgba(255, 255, 255, 0.5);
          font-style: italic;
        }

        /* Totals & QR Section */
        .receipt-summary-container {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 20px;
          margin-bottom: 24px;
        }

        .receipt-qr-card {
          display: flex;
          align-items: center;
          gap: 16px;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 14px 18px;
        }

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
          color: #000;
          font-weight: 600;
          text-align: center;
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

        .btn-download-qr {
          align-self: flex-start;
          background: transparent;
          border: none;
          color: #a5b4fc;
          font-size: 11px;
          font-weight: 600;
          padding: 2px 0;
          cursor: pointer;
          text-decoration: underline;
        }

        .btn-download-qr:hover {
          color: #ffffff;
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
          letter-spacing: 0.04em;
        }

        .vat-badge {
          display: inline-block;
          font-size: 9px;
          color: rgba(255, 255, 255, 0.4);
          letter-spacing: 0.05em;
        }

        .grand-total-val {
          font-size: 20px;
          font-weight: 900;
          color: #10b981;
          font-family: 'JetBrains Mono', monospace;
        }

        /* Footer Section */
        .receipt-footer {
          border-top: 1px dashed rgba(255, 255, 255, 0.12);
          padding-top: 18px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
        }

        .footer-notes {
          max-width: 480px;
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
          margin-bottom: 2px;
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

        /* Responsive */
        @media (max-width: 720px) {
          .receipt-paper {
            padding: 24px 20px;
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

        /* PRINT STYLES: STRICTLY 1 CLEAN PAGE (FIXES 4 COPIES / PAGES BUG) */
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

          .receipt-no-print,
          .topbar-root,
          footer,
          .receipt-control-bar,
          .receipt-modal-backdrop,
          .receipt-modal-container {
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

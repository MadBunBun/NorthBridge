import React, { useState, useEffect } from 'react';
import type { BuildReceiptData } from '../models/BuildModel';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import { getQrReceipt, markReceiptScanned, isReceiptExpired, type ReceiptRecord } from '../lib/receiptService';
import { printBuildReceipt } from '../lib/receiptPrintHelper';
import logo from '../assets/logo.svg';

interface ReceiptViewProps {
  receiptData: BuildReceiptData;
  onClose?: () => void;
  authVM?: ReturnType<typeof useAuthViewModel>;
}

/* ---------------------------------------------------------------------------
   Clean Inline SVG Icons (Strictly No Emojis)
--------------------------------------------------------------------------- */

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

const ShieldCheckIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <polyline points="9 12 11 14 15 10" />
  </svg>
);

const PrinterIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="6 9 6 2 18 2 18 9" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="8" />
  </svg>
);

const CopyIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const ReceiptView: React.FC<ReceiptViewProps> = ({
  receiptData,
  onClose,
  authVM,
}) => {
  const [record, setRecord] = useState<ReceiptRecord | null>(null);
  const [copied, setCopied] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  // Load latest database state for this receipt
  useEffect(() => {
    let isMounted = true;
    getQrReceipt(receiptData.receiptNumber).then((data) => {
      if (isMounted && data) {
        setRecord(data);
      }
    });

    const handleScanned = (e: Event) => {
      const customEvent = e as CustomEvent<ReceiptRecord>;
      if (customEvent.detail?.receiptNumber === receiptData.receiptNumber) {
        setRecord(customEvent.detail);
      }
    };

    window.addEventListener('nb_receipt_scanned', handleScanned);
    return () => {
      isMounted = false;
      window.removeEventListener('nb_receipt_scanned', handleScanned);
    };
  }, [receiptData.receiptNumber]);

  const handlePrint = () => {
    printBuildReceipt(receiptData);
  };

  const handleCopyLink = () => {
    try {
      navigator.clipboard.writeText(window.location.href).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    } catch {
      // Fallback
    }
  };

  const handleAdminScan = async () => {
    if (!authVM?.isAdmin) return;
    setProcessing(true);
    setActionMessage(null);

    const adminName =
      authVM.user?.user_metadata?.first_name
        ? `${authVM.user.user_metadata.first_name} ${authVM.user.user_metadata.last_name || ''}`.trim()
        : 'Gilmore Counter Staff';

    const res = await markReceiptScanned(
      receiptData.receiptNumber,
      authVM.user?.id || 'admin-terminal',
      adminName
    );

    setProcessing(false);
    if (res.success && res.record) {
      setRecord(res.record);
      setActionMessage('Receipt successfully verified and marked as scanned.');
    } else {
      setActionMessage(res.error || 'Failed to update receipt status.');
    }
  };

  // Determine current status
  const currentStatus: 'pending' | 'scanned' | 'expired' =
    record?.status ??
    (record?.expiresAt && isReceiptExpired(record.expiresAt)
      ? 'expired'
      : 'pending');

  const vatRate = 0.12;
  const netOfVat = Math.round(receiptData.totalPrice / (1 + vatRate));
  const vatAmount = receiptData.totalPrice - netOfVat;

  return (
    <div className="receipt-view-root">
      {/* Top Nav Controls (Hidden on print) */}
      <div className="receipt-top-bar receipt-no-print">
        <div className="top-bar-brand">
          <img src={logo} alt="NorthBridge Logo" className="brand-logo" />
          <div>
            <span className="brand-title">NorthBridge Gilmore IT</span>
            <span className="brand-sub">Official Digital Receipt & Verification</span>
          </div>
        </div>

        <div className="top-bar-actions">
          <button type="button" className="btn-action btn-print" onClick={handlePrint}>
            <PrinterIcon size={15} />
            <span>Print / Save PDF (1 Page)</span>
          </button>

          <button type="button" className="btn-action" onClick={handleCopyLink}>
            <CopyIcon size={15} />
            <span>{copied ? 'Link Copied' : 'Share Receipt'}</span>
          </button>

          {onClose && (
            <button type="button" className="btn-action btn-close" onClick={onClose}>
              Close
            </button>
          )}
        </div>
      </div>

      <div className="receipt-content-container">
        {/* Status & Validity Information Banner (Hidden on print) */}
        <div className={`receipt-validity-banner receipt-no-print status-${currentStatus}`}>
          <div className="banner-left">
            <div className="banner-icon-box">
              {currentStatus === 'pending' && <ClockIcon size={20} />}
              {currentStatus === 'scanned' && <CheckCircleIcon size={20} />}
              {currentStatus === 'expired' && <AlertTriangleIcon size={20} />}
            </div>

            <div className="banner-text">
              <div className="status-badge-row">
                {currentStatus === 'pending' && (
                  <span className="status-pill pill-pending">
                    Valid Today · Expires at 11:59 PM
                  </span>
                )}
                {currentStatus === 'scanned' && (
                  <span className="status-pill pill-scanned">
                    Verified & Redeemed at Gilmore Counter
                  </span>
                )}
                {currentStatus === 'expired' && (
                  <span className="status-pill pill-expired">
                    Expired · Valid Only on Date of Issue
                  </span>
                )}
              </div>

              <p className="banner-desc">
                {currentStatus === 'pending' && (
                  <>
                    This receipt quotation is active for in-store pickup until 11:59 PM today. Present this screen
                    or the printed copy at our Gilmore service counter for hardware verification and assembly.
                  </>
                )}
                {currentStatus === 'scanned' && (
                  <>
                    Order verified and fulfilled by{' '}
                    <strong>{record?.scannedByName || 'NorthBridge Counter Staff'}</strong> on{' '}
                    {record?.scannedAt ? new Date(record.scannedAt).toLocaleString('en-PH') : 'today'}.
                  </>
                )}
                {currentStatus === 'expired' && (
                  <>
                    This receipt was generated on an earlier date and has expired. Daily expiration guarantees real-time
                    stock and current Gilmore catalog pricing. Please generate an updated receipt before visiting.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="banner-right">
            <div className="device-security-pill">
              <ShieldCheckIcon size={14} />
              <span>In-Store Counter Verification Required</span>
            </div>
            <p className="device-security-sub">
              Viewing or scanning on a mobile device displays receipt verification only. Redemption requires scanning at an
              authorized NorthBridge staff counter.
            </p>
          </div>
        </div>

        {/* Admin Quick Action (Only for logged-in Admin, Hidden on print) */}
        {authVM?.isAdmin && (
          <div className="admin-action-bar receipt-no-print">
            <div className="admin-bar-info">
              <span className="admin-tag">ADMIN TERMINAL ACTION</span>
              <p className="admin-desc">
                You are logged in as an authorized admin. Confirm customer presence and mark this build as fulfilled.
              </p>
            </div>

            {currentStatus === 'pending' ? (
              <button
                type="button"
                className="btn-admin-scan"
                onClick={handleAdminScan}
                disabled={processing}
              >
                <CheckCircleIcon size={16} />
                <span>{processing ? 'Processing Order…' : 'Process Order & Mark Scanned'}</span>
              </button>
            ) : (
              <span className="admin-status-note">
                {currentStatus === 'scanned' ? 'Receipt marked as redeemed' : 'Receipt has expired'}
              </span>
            )}

            {actionMessage && <p className="admin-feedback">{actionMessage}</p>}
          </div>
        )}

        {/* Printable Official Receipt Canvas (Strictly 1 Page in Print) */}
        <div id="printable-receipt" className="receipt-paper">
          <div className="receipt-header">
            <div className="header-card account-user-card">
              <span className="info-label">CUSTOMER DETAILS</span>
              <p className="info-value">{receiptData.customerName}</p>
              <p className="info-sub">{receiptData.customerEmail || 'No account linked'}</p>
              <p className="info-sub">{receiptData.useCase} Configuration</p>
            </div>

            <div className="header-card receipt-brand">
              <h1 className="receipt-store-title">NORTHBRIDGE GILMORE IT</h1>
              <p className="receipt-store-address">Gilmore IT and Computer Peripheral Equipment Trading · Quezon City</p>

              <div className="receipt-meta-inline">
                <div className="meta-row">
                  <span className="meta-label">Receipt No:</span>
                  <span className="meta-val highlight-ref">{receiptData.receiptNumber}</span>
                </div>
                <div className="meta-row">
                  <span className="meta-label">Date Issued:</span>
                  <span className="meta-val">{receiptData.date}</span>
                </div>
                <div className="meta-row">
                  <span className="meta-label">Validity:</span>
                  <span className="meta-val">Valid on date of issuance (until 11:59 PM)</span>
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
                  <th className="th-item">Component &amp; Category</th>
                  <th className="th-price">Unit Price</th>
                  <th className="th-amount">Amount (PHP)</th>
                </tr>
              </thead>
              <tbody>
                {receiptData.items.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="empty-parts-cell">
                      No components selected in this build.
                    </td>
                  </tr>
                ) : (
                  receiptData.items.map((item, idx) => (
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
              <span className="totals-val">₱{receiptData.totalPrice.toLocaleString('en-PH')}</span>
            </div>
            <div className="totals-row sub-row">
              <span>Net of VAT (12%):</span>
              <span className="totals-val">₱{netOfVat.toLocaleString('en-PH')}</span>
            </div>
            <div className="totals-row sub-row">
              <span>VAT Amount (12% Included):</span>
              <span className="totals-val">₱{vatAmount.toLocaleString('en-PH')}</span>
            </div>
            <hr className="totals-divider" />
            <div className="totals-row grand-total-row">
              <div>
                <span className="grand-total-label">TOTAL AMOUNT DUE</span>
                <span className="vat-badge">VAT INCLUSIVE</span>
              </div>
              <span className="grand-total-val">₱{receiptData.totalPrice.toLocaleString('en-PH')}</span>
            </div>
          </div>

          {/* Footer Terms & Counter Disclaimer */}
          <div className="receipt-footer">
            <div className="footer-left">
              <span className="footer-highlight">AUTHENTIC SYSTEM QUOTATION &amp; SPECIFICATION SHEET</span>
              <p className="footer-disclaimer">
                This document serves as an authentic system build quotation and parts reservation ticket. Valid for in-store
                redemption only on the date of issuance. Present this document or the accompanying QR code at the NorthBridge
                service counter for parts inspection, warranty claims, and assembly scheduling.
              </p>
            </div>

            <div className="stamp-box">
              <span className="stamp-tag">GILMORE IT VERIFICATION</span>
              <span className="stamp-text">
                {currentStatus === 'scanned' ? 'VERIFIED & COMPLETED' : 'OFFICIAL QUOTATION'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .receipt-view-root {
          min-height: 100vh;
          background: #0B0714;
          color: #FFFFFF;
          padding: 24px 20px 60px;
          box-sizing: border-box;
          font-family: 'Outfit', system-ui, -apple-system, sans-serif;
        }

        .receipt-top-bar {
          max-width: 900px;
          margin: 0 auto 20px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.25), rgba(94, 43, 79, 0.25));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 16px 20px;
          backdrop-filter: blur(10px);
        }

        .top-bar-brand {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .brand-logo {
          width: 32px;
          height: 32px;
        }

        .brand-title {
          display: block;
          font-size: 16px;
          font-weight: 700;
        }

        .brand-sub {
          display: block;
          font-size: 11px;
          color: rgba(255, 255, 255, 0.5);
        }

        .top-bar-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .btn-action {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.14);
          color: #FFFFFF;
          padding: 9px 14px;
          border-radius: 10px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .btn-action:hover {
          background: rgba(255, 255, 255, 0.16);
          border-color: rgba(255, 255, 255, 0.3);
        }

        .btn-print {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          border-color: rgba(255, 255, 255, 0.25);
        }

        .btn-close {
          background: transparent;
          border-color: rgba(255, 255, 255, 0.1);
        }

        .receipt-content-container {
          max-width: 900px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        /* Validity Banner */
        .receipt-validity-banner {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 20px;
          border-radius: 16px;
          padding: 18px 22px;
          border: 1px solid rgba(255, 255, 255, 0.12);
        }

        .receipt-validity-banner.status-pending {
          background: rgba(245, 158, 11, 0.06);
          border-color: rgba(245, 158, 11, 0.25);
        }

        .receipt-validity-banner.status-scanned {
          background: rgba(16, 185, 129, 0.06);
          border-color: rgba(16, 185, 129, 0.25);
        }

        .receipt-validity-banner.status-expired {
          background: rgba(239, 68, 68, 0.06);
          border-color: rgba(239, 68, 68, 0.25);
        }

        .banner-left {
          display: flex;
          align-items: flex-start;
          gap: 14px;
          flex: 1;
        }

        .banner-icon-box {
          margin-top: 2px;
        }

        .status-pending .banner-icon-box { color: #fbbf24; }
        .status-scanned .banner-icon-box { color: #34d399; }
        .status-expired .banner-icon-box { color: #f87171; }

        .banner-text {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .status-badge-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .status-pill {
          display: inline-block;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          padding: 4px 10px;
          border-radius: 6px;
          font-family: 'JetBrains Mono', monospace;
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

        .banner-desc {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.8);
          line-height: 1.45;
          margin: 0;
        }

        .banner-right {
          max-width: 280px;
          text-align: right;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 6px;
        }

        .device-security-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 600;
          color: #93c5fd;
          background: rgba(59, 130, 246, 0.12);
          border: 1px solid rgba(59, 130, 246, 0.25);
          padding: 4px 8px;
          border-radius: 6px;
        }

        .device-security-sub {
          font-size: 10px;
          color: rgba(255, 255, 255, 0.5);
          line-height: 1.35;
          margin: 0;
        }

        /* Admin Action Bar */
        .admin-action-bar {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.3), rgba(94, 43, 79, 0.3));
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 14px;
          padding: 16px 20px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
        }

        .admin-tag {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.1em;
          color: #8ca0ff;
          display: block;
          margin-bottom: 2px;
        }

        .admin-desc {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.8);
          margin: 0;
        }

        .btn-admin-scan {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: #10b981;
          color: #042f2e;
          border: none;
          padding: 10px 18px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.2s;
        }

        .btn-admin-scan:hover:not(:disabled) {
          background: #059669;
        }

        .admin-status-note {
          font-size: 12px;
          font-weight: 600;
          color: #34d399;
          font-family: 'JetBrains Mono', monospace;
        }

        .admin-feedback {
          font-size: 12px;
          color: #f3f4f6;
          margin-top: 4px;
        }

        /* Printable Receipt Canvas */
        .receipt-paper {
          background: #ffffff;
          color: #0a0b0d;
          border-radius: 16px;
          padding: 36px 40px;
          box-shadow: 0 16px 40px rgba(0, 0, 0, 0.6);
          display: flex;
          flex-direction: column;
          gap: 22px;
          box-sizing: border-box;
        }

        .receipt-header {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 28px;
        }

        .header-card {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .account-user-card {
          border-left: 3px solid #1200b7;
          padding-left: 14px;
        }

        .info-label {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.1em;
          color: #64748b;
          text-transform: uppercase;
        }

        .info-value {
          font-size: 16px;
          font-weight: 700;
          color: #0f172a;
          margin: 0;
        }

        .info-sub {
          font-size: 12px;
          color: #64748b;
          margin: 0;
        }

        .receipt-brand {
          text-align: right;
        }

        .receipt-store-title {
          font-size: 18px;
          font-weight: 900;
          letter-spacing: 0.05em;
          color: #0f172a;
          margin: 0;
        }

        .receipt-store-address {
          font-size: 10px;
          color: #64748b;
          margin: 2px 0 10px;
        }

        .receipt-meta-inline {
          display: flex;
          flex-direction: column;
          gap: 3px;
          align-items: flex-end;
        }

        .meta-row {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 11px;
        }

        .meta-label {
          color: #64748b;
          font-weight: 500;
        }

        .meta-val {
          color: #0f172a;
          font-weight: 600;
          font-family: 'JetBrains Mono', monospace;
        }

        .highlight-ref {
          font-weight: 800;
          color: #1200b7;
        }

        .receipt-divider {
          border: none;
          border-top: 1px dashed #cbd5e1;
          margin: 0;
        }

        /* Table */
        .receipt-table-wrapper {
          overflow-x: auto;
        }

        .receipt-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
        }

        .receipt-table th {
          text-align: left;
          padding: 8px 12px;
          background: #f1f5f9;
          color: #475569;
          font-weight: 700;
          font-size: 10px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          border-bottom: 2px solid #cbd5e1;
        }

        .receipt-table td {
          padding: 10px 12px;
          border-bottom: 1px solid #f1f5f9;
          vertical-align: top;
        }

        .th-price, .td-price {
          text-align: right;
          width: 120px;
          font-family: 'JetBrains Mono', monospace;
        }

        .th-amount, .td-amount {
          text-align: right;
          width: 130px;
          font-weight: 700;
          font-family: 'JetBrains Mono', monospace;
        }

        .item-details {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .item-cat-badge {
          display: inline-block;
          font-size: 9px;
          font-weight: 700;
          text-transform: uppercase;
          color: #1200b7;
          background: #ede9fe;
          padding: 2px 6px;
          border-radius: 4px;
          width: fit-content;
        }

        .item-name {
          font-weight: 700;
          color: #0f172a;
          font-size: 13px;
        }

        .item-specs {
          font-size: 11px;
          color: #64748b;
        }

        /* Totals */
        .receipt-totals-card {
          margin-left: auto;
          width: 320px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          padding: 14px 18px;
        }

        .totals-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 12px;
          color: #475569;
        }

        .totals-val {
          font-weight: 600;
          color: #0f172a;
          font-family: 'JetBrains Mono', monospace;
        }

        .totals-divider {
          border: none;
          border-top: 1px solid #cbd5e1;
          margin: 4px 0;
        }

        .grand-total-row {
          font-size: 14px;
          font-weight: 800;
          color: #0f172a;
        }

        .grand-total-label {
          display: block;
          font-size: 12px;
          font-weight: 800;
        }

        .vat-badge {
          display: block;
          font-size: 9px;
          color: #64748b;
          font-weight: 600;
        }

        .grand-total-val {
          font-size: 18px;
          font-weight: 900;
          color: #047857;
          font-family: 'JetBrains Mono', monospace;
        }

        /* Footer */
        .receipt-footer {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 24px;
          border-top: 1px solid #e2e8f0;
          padding-top: 16px;
        }

        .footer-left {
          flex: 1;
        }

        .footer-highlight {
          display: block;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 0.1em;
          color: #0f172a;
          margin-bottom: 4px;
        }

        .footer-disclaimer {
          font-size: 10px;
          color: #64748b;
          line-height: 1.4;
          margin: 0;
        }

        .stamp-box {
          border: 2px dashed #047857;
          border-radius: 8px;
          padding: 8px 14px;
          text-align: center;
          background: #f0fdf4;
        }

        .stamp-tag {
          display: block;
          font-size: 8px;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #047857;
        }

        .stamp-text {
          display: block;
          font-size: 12px;
          font-weight: 900;
          color: #047857;
          font-family: 'JetBrains Mono', monospace;
        }

        /* =========================================================================
           PRINT STYLES: STRICTLY 1 CLEAN PAGE (FIXES 4 COPIES / PAGES BUG)
        ========================================================================= */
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

          /* Hide all app containers, headers, topbars, footers, non-receipt elements */
          .receipt-no-print,
          .topbar-root,
          footer,
          .receipt-top-bar,
          .receipt-validity-banner,
          .admin-action-bar {
            display: none !important;
          }

          .receipt-view-root {
            padding: 0 !important;
            margin: 0 !important;
            background: #ffffff !important;
            min-height: auto !important;
          }

          .receipt-content-container {
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          #printable-receipt {
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            box-shadow: none !important;
            border: 1px solid #cbd5e1 !important;
            border-radius: 0 !important;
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

          .receipt-table td,
          .receipt-table th {
            padding: 6px 8px !important;
          }
        }
      `}</style>
    </div>
  );
};

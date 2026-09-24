// NorthBridge: High-Fidelity Receipt PDF & Print Generation Helper
// Renders an isolated, official Gilmore IT quotation/receipt into an iframe
// ensuring 100% single-page crisp output with zero webpage chrome.

import type { BuildReceiptData } from '../models/BuildModel';

export function printBuildReceipt(receipt: BuildReceiptData): void {
  const vatRate = 0.12;
  const netOfVat = Math.round(receipt.totalPrice / (1 + vatRate));
  const vatAmount = receipt.totalPrice - netOfVat;

  const itemsRows = receipt.items.length === 0
    ? `<tr><td colspan="3" style="text-align:center; padding:18px; color:#64748b; font-style:italic;">No components selected in this build.</td></tr>`
    : receipt.items
        .map(
          (item) => `
      <tr>
        <td style="padding: 7px 10px; border-bottom: 1px solid #f1f5f9; vertical-align: top;">
          <div style="display:inline-block; font-size:9px; font-weight:700; text-transform:uppercase; color:#1200b7; background:#ede9fe; padding:2px 6px; border-radius:3px; margin-bottom:2px;">
            ${escapeHtml(item.category)}
          </div>
          <div style="font-weight:700; color:#0f172a; font-size:12px;">${escapeHtml(item.name)}</div>
          ${item.specs ? `<div style="font-size:10px; color:#64748b;">${escapeHtml(item.specs)}</div>` : ''}
        </td>
        <td style="padding: 7px 10px; border-bottom: 1px solid #f1f5f9; text-align:right; font-family:'JetBrains Mono',monospace; font-size:11px; color:#334155;">
          ₱${item.price.toLocaleString('en-PH')}
        </td>
        <td style="padding: 7px 10px; border-bottom: 1px solid #f1f5f9; text-align:right; font-family:'JetBrains Mono',monospace; font-size:12px; font-weight:700; color:#0f172a;">
          ₱${item.price.toLocaleString('en-PH')}
        </td>
      </tr>
    `
        )
        .join('');

  const printHtml = `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <title>Receipt - ${escapeHtml(receipt.receiptNumber)}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;600;700;800&display=swap');

          @page {
            size: portrait;
            margin: 6mm 10mm;
          }

          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
          }

          body {
            font-family: 'Outfit', system-ui, -apple-system, sans-serif;
            background: #ffffff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            font-size: 11px;
            line-height: 1.35;
          }

          .receipt-paper {
            width: 100%;
            max-width: 100%;
            background: #ffffff;
            border: 1px solid #cbd5e1;
            padding: 20px 24px;
            display: flex;
            flex-direction: column;
            gap: 14px;
          }

          .receipt-header {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 20px;
          }

          .account-card {
            border-left: 3px solid #1200b7;
            padding-left: 12px;
          }

          .info-label {
            font-size: 9px;
            font-weight: 800;
            letter-spacing: 0.08em;
            color: #64748b;
            text-transform: uppercase;
          }

          .info-name {
            font-size: 15px;
            font-weight: 800;
            color: #0f172a;
            margin: 2px 0 0;
          }

          .info-sub {
            font-size: 11px;
            color: #64748b;
          }

          .brand-card {
            text-align: right;
          }

          .store-title {
            font-size: 17px;
            font-weight: 900;
            letter-spacing: 0.04em;
            color: #0f172a;
          }

          .store-sub {
            font-size: 9px;
            color: #64748b;
            margin: 1px 0 6px;
          }

          .meta-row {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 6px;
            font-size: 11px;
          }

          .meta-label {
            color: #64748b;
            font-size: 10px;
          }

          .meta-val {
            font-family: 'JetBrains Mono', monospace;
            font-weight: 700;
            color: #0f172a;
          }

          .highlight-ref {
            color: #1200b7;
            font-size: 12px;
            font-weight: 800;
          }

          .divider {
            border: none;
            border-top: 1px dashed #cbd5e1;
            margin: 2px 0;
          }

          table.receipt-table {
            width: 100%;
            border-collapse: collapse;
          }

          table.receipt-table th {
            background: #f1f5f9;
            color: #334155;
            font-weight: 800;
            font-size: 9px;
            letter-spacing: 0.06em;
            text-transform: uppercase;
            padding: 6px 10px;
            border-bottom: 2px solid #cbd5e1;
            text-align: left;
          }

          .totals-card {
            margin-left: auto;
            width: 300px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 10px 14px;
            display: flex;
            flex-direction: column;
            gap: 4px;
          }

          .totals-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 11px;
            color: #475569;
          }

          .totals-val {
            font-family: 'JetBrains Mono', monospace;
            font-weight: 700;
            color: #0f172a;
          }

          .grand-total-row {
            border-top: 1px solid #cbd5e1;
            padding-top: 6px;
            margin-top: 2px;
          }

          .grand-total-val {
            font-family: 'JetBrains Mono', monospace;
            font-size: 17px;
            font-weight: 900;
            color: #047857;
          }

          .receipt-footer {
            display: flex;
            align-items: flex-end;
            justify-content: space-between;
            gap: 20px;
            border-top: 1px solid #e2e8f0;
            padding-top: 12px;
            margin-top: 4px;
          }

          .footer-left {
            flex: 1;
          }

          .footer-highlight {
            font-size: 9px;
            font-weight: 800;
            letter-spacing: 0.06em;
            color: #0f172a;
            display: block;
            margin-bottom: 2px;
          }

          .footer-desc {
            font-size: 9px;
            color: #64748b;
            line-height: 1.35;
          }

          .stamp-box {
            border: 2px dashed #047857;
            border-radius: 6px;
            padding: 6px 12px;
            text-align: center;
            background: #f0fdf4;
            flex-shrink: 0;
          }

          .stamp-tag {
            font-size: 8px;
            font-weight: 800;
            color: #047857;
            display: block;
          }

          .stamp-text {
            font-family: 'JetBrains Mono', monospace;
            font-size: 11px;
            font-weight: 900;
            color: #047857;
            display: block;
          }
        </style>
      </head>
      <body>
        <div class="receipt-paper">
          <div class="receipt-header">
            <div class="account-card">
              <span class="info-label">CUSTOMER DETAILS</span>
              <p class="info-name">${escapeHtml(receipt.customerName)}</p>
              <p class="info-sub">${escapeHtml(receipt.customerEmail || 'No account linked')}</p>
              <p class="info-sub" style="font-weight:600; color:#1200b7;">${escapeHtml(receipt.useCase)} Configuration</p>
            </div>

            <div class="brand-card">
              <h1 class="store-title">NORTHBRIDGE GILMORE IT</h1>
              <p class="store-sub">Gilmore IT and Computer Peripheral Equipment Trading · Quezon City</p>
              <div class="meta-row">
                <span class="meta-label">Receipt No:</span>
                <span class="meta-val highlight-ref">${escapeHtml(receipt.receiptNumber)}</span>
              </div>
              <div class="meta-row">
                <span class="meta-label">Date Issued:</span>
                <span class="meta-val">${escapeHtml(receipt.date)}</span>
              </div>
              <div class="meta-row">
                <span class="meta-label">Validity:</span>
                <span class="meta-val" style="color:#b45309;">Valid for 3 hours from issuance</span>
              </div>
            </div>
          </div>

          <hr class="divider" />

          <table class="receipt-table">
            <thead>
              <tr>
                <th style="width:58%;">Component &amp; Category</th>
                <th style="width:20%; text-align:right;">Unit Price</th>
                <th style="width:22%; text-align:right;">Amount (PHP)</th>
              </tr>
            </thead>
            <tbody>
              ${itemsRows}
            </tbody>
          </table>

          <div class="totals-card">
            <div class="totals-row">
              <span>Components Subtotal:</span>
              <span class="totals-val">₱${receipt.totalPrice.toLocaleString('en-PH')}</span>
            </div>
            <div class="totals-row" style="font-size:10px; color:#64748b;">
              <span>Net of VAT (12%):</span>
              <span class="totals-val">₱${netOfVat.toLocaleString('en-PH')}</span>
            </div>
            <div class="totals-row" style="font-size:10px; color:#64748b;">
              <span>VAT Amount (12%):</span>
              <span class="totals-val">₱${vatAmount.toLocaleString('en-PH')}</span>
            </div>
            <div class="totals-row grand-total-row">
              <div>
                <span style="font-size:11px; font-weight:800; color:#0f172a; display:block;">TOTAL AMOUNT DUE</span>
                <span style="font-size:8px; font-weight:700; color:#64748b;">VAT INCLUSIVE</span>
              </div>
              <span class="grand-total-val">₱${receipt.totalPrice.toLocaleString('en-PH')}</span>
            </div>
          </div>

          <div class="receipt-footer">
            <div class="footer-left">
              <span class="footer-highlight">AUTHENTIC SYSTEM QUOTATION &amp; SPECIFICATION SHEET</span>
              <p class="footer-desc">
                This document serves as an authentic system build quotation and parts reservation ticket. Valid for in-store
                redemption only on the date of issuance. Present this document or the accompanying QR code at the NorthBridge
                service counter for parts inspection, warranty claims, and assembly scheduling.
              </p>
            </div>

            <div class="stamp-box">
              <span class="stamp-tag">GILMORE IT VERIFICATION</span>
              <span class="stamp-text">OFFICIAL QUOTATION</span>
            </div>
          </div>
        </div>
      </body>
    </html>
  `;

  // Create isolated invisible iframe for printing
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document || iframe.contentDocument;
  if (!doc) {
    window.print();
    return;
  }

  doc.open();
  doc.write(printHtml);
  doc.close();

  iframe.contentWindow?.focus();
  setTimeout(() => {
    try {
      iframe.contentWindow?.print();
    } catch (err) {
      console.warn('Iframe print failed, falling back to window.print():', err);
      window.print();
    } finally {
      setTimeout(() => {
        try {
          document.body.removeChild(iframe);
        } catch {
          // ignore
        }
      }, 1500);
    }
  }, 250);
}

function escapeHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

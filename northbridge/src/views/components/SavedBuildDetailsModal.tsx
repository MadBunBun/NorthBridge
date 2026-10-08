import React from 'react';
import type { SavedBuild } from '../../models/BuildModel';
import { cleanPartName } from '../BuilderView';
import { formatPeso } from '../../lib/formatters';

interface SavedBuildDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  build: SavedBuild | null;
  onLoadIntoBuilder: (build: SavedBuild) => void;
  onUploadToCommunity: (build: SavedBuild) => void;
  onDeleteBuild: (buildId: string) => void;
}

export const SavedBuildDetailsModal: React.FC<SavedBuildDetailsModalProps> = ({
  isOpen,
  onClose,
  build,
  onLoadIntoBuilder,
  onUploadToCommunity,
  onDeleteBuild,
}) => {
  if (!isOpen || !build) return null;

  const partsList = Object.entries(build.parts)
    .filter(([_, prod]) => Boolean(prod))
    .map(([category, prod]) => ({
      category,
      product: prod!,
      cleanName: cleanPartName(prod!.name, prod!.brand),
      specs: Object.entries(prod!.specs || {})
        .slice(0, 3)
        .map(([k, v]) => `${k}: ${v}`)
        .join(' · '),
      price: prod!.price,
    }));

  return (
    <div className="build-details-backdrop" onClick={onClose}>
      <div
        className="build-details-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="build-details-header">
          <div>
            <span className="build-details-eyebrow">SAVED RIG OVERVIEW</span>
            <h2 className="build-details-title">{build.name}</h2>
            <p className="build-details-subtitle">
              Saved {new Date(build.createdAt).toLocaleDateString()} · {partsList.length} component{partsList.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            className="build-details-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        {/* Total Cost Highlight */}
        <div className="build-details-cost-banner">
          <div className="cost-banner-left">
            <span className="cost-banner-label">Estimated Total Price</span>
            <span className="cost-banner-sub">Inclusive of selected components</span>
          </div>
          <div className="cost-banner-amount">
            {formatPeso(build.totalPrice)}
          </div>
        </div>

        {/* Components Table */}
        <div className="build-details-table-wrap">
          <table className="build-details-table">
            <thead>
              <tr>
                <th className="th-comp">Component</th>
                <th className="th-specs">Specifications</th>
                <th className="th-price">Price</th>
              </tr>
            </thead>
            <tbody>
              {partsList.length === 0 ? (
                <tr>
                  <td colSpan={3} className="empty-parts-cell">
                    No components found in this saved build.
                  </td>
                </tr>
              ) : (
                partsList.map((item) => (
                  <tr key={item.category}>
                    <td className="td-comp">
                      <div className="comp-info">
                        <span className="comp-cat-tag">{item.category}</span>
                        <span className="comp-name">{item.cleanName}</span>
                      </div>
                    </td>
                    <td className="td-specs">
                      <span className="specs-text">{item.specs || '—'}</span>
                    </td>
                    <td className="td-price">
                      {formatPeso(item.price)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Action Buttons Footer */}
        <div className="build-details-footer">
          <button
            type="button"
            className="btn-action-danger"
            onClick={() => {
              onDeleteBuild(build.id);
              onClose();
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
            <span>Delete</span>
          </button>

          <div className="footer-right-actions">
            <button
              type="button"
              className="btn-action-ghost"
              onClick={() => {
                onLoadIntoBuilder(build);
                onClose();
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
              <span>Load into Builder</span>
            </button>

            <button
              type="button"
              className="btn-action-primary"
              onClick={() => {
                onClose();
                onUploadToCommunity(build);
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              <span>Upload to Community</span>
            </button>
          </div>
        </div>
      </div>

      <style>{`
        .build-details-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(4, 4, 10, 0.88);
          backdrop-filter: blur(10px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px 16px;
          z-index: 10000;
          overflow-y: auto;
          animation: detailsFadeIn 0.2s ease;
        }

        @keyframes detailsFadeIn {
          from { opacity: 0; transform: scale(0.98); }
          to { opacity: 1; transform: scale(1); }
        }

        .build-details-card {
          width: 100%;
          max-width: 680px;
          max-height: 90vh;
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
          overflow: hidden;
        }

        .build-details-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          padding-bottom: 16px;
        }

        .build-details-eyebrow {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.1em;
          color: #8ca0ff;
          text-transform: uppercase;
        }

        .build-details-title {
          font-size: 22px;
          font-weight: 800;
          margin: 4px 0 4px;
          color: #ffffff;
        }

        .build-details-subtitle {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.65);
          margin: 0;
        }

        .build-details-close-btn {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 20px;
          cursor: pointer;
          padding: 4px 8px;
          border-radius: 6px;
          transition: background 0.15s, color 0.15s;
        }

        .build-details-close-btn:hover {
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
        }

        .build-details-cost-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: linear-gradient(135deg, rgba(99, 102, 241, 0.15), rgba(139, 92, 246, 0.15));
          border: 1px solid rgba(139, 92, 246, 0.25);
          border-radius: 12px;
          padding: 14px 18px;
        }

        .cost-banner-left {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .cost-banner-label {
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.05em;
          color: rgba(255, 255, 255, 0.7);
          text-transform: uppercase;
        }

        .cost-banner-sub {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.5);
        }

        .cost-banner-amount {
          font-size: 22px;
          font-weight: 800;
          color: #a5b4fc;
        }

        .build-details-table-wrap {
          flex: 1;
          overflow-y: auto;
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.02);
        }

        .build-details-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
        }

        .build-details-table th {
          text-align: left;
          padding: 10px 14px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.05em;
          text-transform: uppercase;
          color: rgba(255, 255, 255, 0.5);
          background: rgba(255, 255, 255, 0.04);
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }

        .th-price {
          text-align: right !important;
        }

        .build-details-table td {
          padding: 10px 14px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.04);
          vertical-align: middle;
        }

        .build-details-table tr:last-child td {
          border-bottom: none;
        }

        .comp-info {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .comp-cat-tag {
          font-size: 10px;
          font-weight: 700;
          padding: 3px 6px;
          border-radius: 4px;
          background: rgba(140, 160, 255, 0.15);
          color: #8ca0ff;
          min-width: 44px;
          text-align: center;
          text-transform: uppercase;
        }

        .comp-name {
          font-weight: 600;
          color: #ffffff;
        }

        .specs-text {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.5);
          line-height: 1.4;
        }

        .td-price {
          text-align: right;
          font-weight: 700;
          color: rgba(255, 255, 255, 0.9);
          white-space: nowrap;
        }

        .empty-parts-cell {
          text-align: center;
          padding: 24px;
          color: rgba(255, 255, 255, 0.4);
        }

        .build-details-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          padding-top: 16px;
        }

        .footer-right-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .btn-action-danger {
          background: transparent;
          border: 1px solid rgba(239, 68, 68, 0.3);
          color: #f87171;
          border-radius: 10px;
          padding: 8px 14px;
          font-size: 12px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          transition: background 0.15s, border-color 0.15s;
        }

        .btn-action-danger:hover {
          background: rgba(239, 68, 68, 0.12);
          border-color: rgba(239, 68, 68, 0.5);
        }

        .btn-action-ghost {
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: rgba(255, 255, 255, 0.85);
          border-radius: 10px;
          padding: 8px 16px;
          font-size: 12px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          transition: background 0.15s, color 0.15s;
        }

        .btn-action-ghost:hover {
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
        }

        .btn-action-primary {
          background: linear-gradient(135deg, #6366f1, #8b5cf6);
          border: none;
          color: #ffffff;
          border-radius: 10px;
          padding: 8px 18px;
          font-size: 12px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          box-shadow: 0 4px 14px rgba(99, 102, 241, 0.35);
          transition: opacity 0.15s, transform 0.15s;
        }

        .btn-action-primary:hover {
          opacity: 0.92;
          transform: translateY(-1px);
        }
      `}</style>
    </div>
  );
};

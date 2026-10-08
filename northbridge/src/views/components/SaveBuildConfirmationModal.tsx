import React, { useState, useEffect } from 'react';
import type { Category, Product } from '../../models/ProductModel';
import { cleanPartName } from '../BuilderView';
import { formatPeso } from '../../lib/formatters';

interface SlotState {
  chosen: Product | null;
  alternatives: Product[];
  source: 'ai' | 'manual' | null;
}

interface SaveBuildConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  slots: Record<Category, SlotState>;
  totalPrice: number;
  initialBuildName: string;
  onConfirmSave: (buildName: string) => void;
  onNavigateToProfile?: () => void;
  onStartNewBuild?: () => void;
}

export const SaveBuildConfirmationModal: React.FC<SaveBuildConfirmationModalProps> = ({
  isOpen,
  onClose,
  slots,
  totalPrice,
  initialBuildName,
  onConfirmSave,
  onNavigateToProfile,
  onStartNewBuild,
}) => {
  const [name, setName] = useState(initialBuildName || 'My Custom Build');
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(initialBuildName || 'My Custom Build');
      setIsSaved(false);
      setError(null);
    }
  }, [isOpen, initialBuildName]);

  if (!isOpen) return null;

  const chosenParts = (Object.entries(slots) as [Category, SlotState][])
    .filter(([_, slot]) => Boolean(slot.chosen))
    .map(([cat, slot]) => ({
      category: cat,
      product: slot.chosen!,
      name: cleanPartName(slot.chosen!.name, slot.chosen!.brand),
      specs: Object.entries(slot.chosen!.specs || {})
        .slice(0, 2)
        .map(([k, v]) => `${k}: ${v}`)
        .join(' · '),
      price: slot.chosen!.price,
    }));

  const handleSave = () => {
    if (!name.trim()) {
      setError('Please provide a name for your build.');
      return;
    }
    setError(null);
    try {
      onConfirmSave(name.trim());
      setIsSaved(true);
    } catch (err: any) {
      setError(err?.message || 'Failed to save build. Please try again.');
    }
  };

  return (
    <div className="save-modal-backdrop" onClick={onClose}>
      <div
        className="save-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="save-modal-header">
          <div>
            <span className="save-modal-eyebrow">SAVE TO PROFILE</span>
            <h2 className="save-modal-title">
              {isSaved ? 'Build Saved!' : 'Save Build to Profile'}
            </h2>
            <p className="save-modal-subtitle">
              {isSaved
                ? 'Your build is securely saved to your user profile.'
                : 'Save this configuration to your account so you can revisit, inspect, or share it anytime.'}
            </p>
          </div>
          <button
            type="button"
            className="save-modal-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        {isSaved ? (
          <div className="save-success-panel">
            <div className="save-success-icon-wrap">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h3 className="save-success-heading">"{name.trim()}" is ready</h3>
            <p className="save-success-text">
              You can now check component details, load it back into the Builder, or share it with the Gilmore community anytime from your Profile.
            </p>

            <div className="save-success-actions">
              {onNavigateToProfile && (
                <button
                  type="button"
                  className="btn-modal-primary"
                  onClick={onNavigateToProfile}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                  <span>View in Profile</span>
                </button>
              )}

              {onStartNewBuild && (
                <button
                  type="button"
                  className="btn-modal-secondary"
                  onClick={onStartNewBuild}
                >
                  Start New Build
                </button>
              )}

              <button
                type="button"
                className="btn-modal-ghost"
                onClick={onClose}
              >
                Keep Editing
              </button>
            </div>
          </div>
        ) : (
          <div className="save-form-panel">
            {/* Build Name Input */}
            <div className="save-input-group">
              <label className="save-field-label" htmlFor="save-build-name-input">
                Build Name
              </label>
              <input
                id="save-build-name-input"
                type="text"
                className="save-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Gilmore 1440p Beast"
                autoFocus
              />
            </div>

            {/* Components Summary */}
            <div className="save-summary-box">
              <div className="save-summary-head">
                <span className="save-summary-count">
                  {chosenParts.length} Component{chosenParts.length === 1 ? '' : 's'} Selected
                </span>
                <span className="save-summary-total">
                  {formatPeso(totalPrice)}
                </span>
              </div>

              <div className="save-parts-list">
                {chosenParts.length === 0 ? (
                  <div className="save-empty-parts">No parts currently selected.</div>
                ) : (
                  chosenParts.map((item) => (
                    <div key={item.category} className="save-part-row">
                      <div className="save-part-cat">{item.category}</div>
                      <div className="save-part-info">
                        <div className="save-part-name">{item.name}</div>
                        {item.specs && <div className="save-part-specs">{item.specs}</div>}
                      </div>
                      <div className="save-part-price">
                        {formatPeso(item.price)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {error && <div className="save-error-message">{error}</div>}

            {/* Modal Actions */}
            <div className="save-modal-actions">
              <button
                type="button"
                className="btn-modal-ghost"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-modal-primary"
                onClick={handleSave}
                disabled={chosenParts.length === 0}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                </svg>
                <span>Save to Profile</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        .save-modal-backdrop {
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
          animation: saveModalFadeIn 0.2s ease;
        }

        @keyframes saveModalFadeIn {
          from { opacity: 0; transform: scale(0.98); }
          to { opacity: 1; transform: scale(1); }
        }

        .save-modal-card {
          width: 100%;
          max-width: 540px;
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

        .save-modal-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          padding-bottom: 16px;
        }

        .save-modal-eyebrow {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.1em;
          color: #8ca0ff;
          text-transform: uppercase;
        }

        .save-modal-title {
          font-size: 22px;
          font-weight: 800;
          margin: 4px 0 6px;
          color: #ffffff;
        }

        .save-modal-subtitle {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.65);
          margin: 0;
          line-height: 1.4;
        }

        .save-modal-close-btn {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 20px;
          cursor: pointer;
          padding: 4px 8px;
          border-radius: 6px;
          transition: background 0.15s, color 0.15s;
        }

        .save-modal-close-btn:hover {
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
        }

        .save-form-panel {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .save-input-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .save-field-label {
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.04em;
          color: rgba(255, 255, 255, 0.75);
          text-transform: uppercase;
        }

        .save-input {
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 10px;
          padding: 12px 14px;
          color: #ffffff;
          font-size: 14px;
          outline: none;
          transition: border-color 0.2s, background 0.2s;
        }

        .save-input:focus {
          border-color: #7b68ee;
          background: rgba(123, 104, 238, 0.08);
        }

        .save-summary-box {
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          overflow: hidden;
        }

        .save-summary-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px 16px;
          background: rgba(255, 255, 255, 0.05);
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          font-size: 13px;
        }

        .save-summary-count {
          color: rgba(255, 255, 255, 0.7);
          font-weight: 600;
        }

        .save-summary-total {
          font-size: 15px;
          font-weight: 800;
          color: #a5b4fc;
        }

        .save-parts-list {
          max-height: 220px;
          overflow-y: auto;
          padding: 8px 12px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .save-part-row {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 6px 8px;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.02);
        }

        .save-part-cat {
          font-size: 10px;
          font-weight: 700;
          padding: 3px 6px;
          border-radius: 4px;
          background: rgba(140, 160, 255, 0.15);
          color: #8ca0ff;
          min-width: 48px;
          text-align: center;
          text-transform: uppercase;
        }

        .save-part-info {
          flex: 1;
          min-width: 0;
        }

        .save-part-name {
          font-size: 13px;
          font-weight: 600;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .save-part-specs {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.5);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .save-part-price {
          font-size: 12px;
          font-weight: 700;
          color: rgba(255, 255, 255, 0.85);
          white-space: nowrap;
        }

        .save-empty-parts {
          padding: 16px;
          text-align: center;
          font-size: 13px;
          color: rgba(255, 255, 255, 0.4);
        }

        .save-error-message {
          color: #f87171;
          font-size: 13px;
          background: rgba(248, 113, 113, 0.1);
          border: 1px solid rgba(248, 113, 113, 0.2);
          padding: 8px 12px;
          border-radius: 8px;
        }

        .save-modal-actions {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 8px;
        }

        .btn-modal-ghost {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: rgba(255, 255, 255, 0.8);
          border-radius: 10px;
          padding: 10px 18px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s, color 0.15s, border-color 0.15s;
        }

        .btn-modal-ghost:hover {
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          border-color: rgba(255, 255, 255, 0.35);
        }

        .btn-modal-secondary {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #ffffff;
          border-radius: 10px;
          padding: 10px 18px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s;
        }

        .btn-modal-secondary:hover {
          background: rgba(255, 255, 255, 0.15);
        }

        .btn-modal-primary {
          background: linear-gradient(135deg, #6366f1, #8b5cf6);
          border: none;
          color: #ffffff;
          border-radius: 10px;
          padding: 10px 20px;
          font-size: 13px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          box-shadow: 0 4px 14px rgba(99, 102, 241, 0.35);
          transition: opacity 0.15s, transform 0.15s;
        }

        .btn-modal-primary:hover:not(:disabled) {
          opacity: 0.92;
          transform: translateY(-1px);
        }

        .btn-modal-primary:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        /* Success View */
        .save-success-panel {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          padding: 16px 8px;
          gap: 12px;
        }

        .save-success-icon-wrap {
          width: 60px;
          height: 60px;
          border-radius: 50%;
          background: rgba(34, 197, 94, 0.15);
          border: 1px solid rgba(34, 197, 94, 0.3);
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 4px;
        }

        .save-success-heading {
          font-size: 20px;
          font-weight: 800;
          color: #ffffff;
          margin: 0;
        }

        .save-success-text {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.65);
          max-width: 380px;
          margin: 0 0 12px;
          line-height: 1.5;
        }

        .save-success-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: center;
          gap: 10px;
          width: 100%;
        }
      `}</style>
    </div>
  );
};

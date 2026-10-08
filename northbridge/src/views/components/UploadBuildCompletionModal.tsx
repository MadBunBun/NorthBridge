import React, { useEffect, useMemo, useState } from 'react';
import type { BuildReceiptData, ReceiptItem, CommunityBuild, CommunityBuildPart } from '../../models/BuildModel';
import { saveCommunityBuild } from '../../models/BuildModel';
import type { Category, Product } from '../../models/ProductModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { uploadImageToR2 } from '../../lib/storageService';
import { cleanPartName } from '../BuilderView';
import { formatPeso } from '../../lib/formatters';

interface SlotState {
  chosen: Product | null;
  alternatives: Product[];
  source: 'ai' | 'manual' | null;
}

interface UploadBuildCompletionModalProps {
  isOpen: boolean;
  onClose: () => void;
  slots?: Record<Category, SlotState>;
  parts?: CommunityBuildPart[];
  initialTitle?: string;
  receiptData?: BuildReceiptData | null;
  totalPrice?: number;
  useCase?: string;
  authVM?: ReturnType<typeof useAuthViewModel>;
  onPublished?: (newBuild: CommunityBuild) => void;
}

export const UploadBuildCompletionModal: React.FC<UploadBuildCompletionModalProps> = ({
  isOpen,
  onClose,
  slots,
  parts,
  initialTitle,
  receiptData,
  totalPrice,
  useCase = 'Gaming',
  authVM,
  onPublished,
}) => {
  const [title, setTitle] = useState(initialTitle || '');
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  // Reset transient state whenever the modal is (re)opened
  useEffect(() => {
    if (isOpen) {
      setUploadSuccess(false);
      setUploadError(null);
      if (initialTitle) {
        setTitle(initialTitle);
      }
    }
  }, [isOpen, initialTitle]);

  // Derive author name
  const authorName =
    authVM?.user?.user_metadata?.first_name
      ? `${authVM.user.user_metadata.first_name} ${authVM.user.user_metadata.last_name || ''}`.trim()
      : authVM?.user?.email?.split('@')[0] || 'Gilmore Builder';

  // Active parts list
  const activeParts: CommunityBuildPart[] = useMemo(() => {
    if (parts && parts.length > 0) return parts;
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
  }, [slots, parts]);

  // Derive receipt-shaped data (only used here for totalPrice fallback)
  const receipt: BuildReceiptData = useMemo(() => {
    if (receiptData) return receiptData;

    const items: ReceiptItem[] = activeParts.map((p) => ({
      category: p.category,
      name: p.name,
      specs: p.specs,
      price: p.price,
    }));

    const computedTotal = totalPrice ?? items.reduce((sum, item) => sum + item.price, 0);

    return {
      receiptNumber: '',
      date: '',
      customerName: authorName,
      customerEmail: authVM?.user?.email,
      useCase: useCase || 'Custom PC',
      items,
      totalPrice: computedTotal,
    };
  }, [receiptData, activeParts, totalPrice, authorName, useCase, authVM]);

  if (!isOpen) return null;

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
        authorAvatarUrl: (authVM?.user?.user_metadata?.avatar_url as string | undefined) || undefined,
      };

      await saveCommunityBuild(newBuild, authVM?.user?.id);
      window.dispatchEvent(new Event('storage'));

      onPublished?.(newBuild);
      setUploadSuccess(true);
      setTimeout(() => {
        onClose();
        setUploadSuccess(false);
      }, 1500);
    } catch (err: any) {
      console.error('[UploadBuildCompletionModal] Publish error:', err);
      setUploadError(err.message || 'Failed to upload photo or publish build.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="completion-modal-backdrop" onClick={onClose}>
      <div
        className="completion-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Top Header */}
        <div className="modal-top-bar">
          <div>
            <span className="modal-eyebrow">BUILD COMPLETED</span>
            <h2 className="modal-title">Upload to Completed Builds</h2>
            <p className="modal-subtitle">
              Share your finished rig with the community showcase.
            </p>
          </div>

          <button type="button" className="btn-close-modal" onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>

        <div className="tab-content upload-tab-view">
          {uploadSuccess ? (
            <div className="upload-success-view">
              <div className="success-icon">✓</div>
              <h3>Build Published Successfully!</h3>
              <p>Your custom PC rig has been published to the Completed Builds Showcase.</p>
            </div>
          ) : (
            <div className="upload-form-body">
              {/* Account Info */}
              <div className="uploader-account-block">
                <span className="info-label">UPLOADING AS</span>
                <p className="info-value">{authorName}</p>
                <p className="info-sub">{authVM?.user?.email || 'No account linked'}</p>
              </div>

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

              {/* Parts Table Box */}
              <div className="receipt-table-wrapper">
                <table className="receipt-table">
                  <thead>
                    <tr>
                      <th className="th-item">Component & Category</th>
                      <th className="th-amount">Amount (PHP)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeParts.length === 0 ? (
                      <tr>
                        <td colSpan={2} className="empty-parts-cell">
                          No components selected in this build.
                        </td>
                      </tr>
                    ) : (
                      activeParts.map((p) => (
                        <tr key={p.category}>
                          <td className="td-item">
                            <div className="item-details">
                              <div className="item-cat-badge">{p.category}</div>
                              <div className="item-name">{p.name}</div>
                              {p.specs && <div className="item-specs">{p.specs}</div>}
                            </div>
                          </td>
                          <td className="td-amount">{formatPeso(p.price)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Parts Summary Header Box */}
              <div className="parts-summary-head">
                <span className="summary-title">Included Components ({activeParts.length})</span>
                <span className="summary-total">{formatPeso(receipt.totalPrice)}</span>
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
          max-width: 640px;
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

        .uploader-account-block {
          display: flex;
          flex-direction: column;
          gap: 4px;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 10px;
          padding: 14px 16px;
        }

        .uploader-account-block .info-label {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.06em;
          color: rgba(255, 255, 255, 0.45);
        }

        .uploader-account-block .info-value {
          font-size: 16px;
          font-weight: 700;
          color: #ffffff;
          margin: 0;
        }

        .uploader-account-block .info-sub {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.6);
          margin: 0;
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
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .parts-summary-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 12px 16px;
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

        .receipt-table-wrapper {
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 12px;
          overflow: hidden;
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
        }
      `}</style>
    </div>
  );
};
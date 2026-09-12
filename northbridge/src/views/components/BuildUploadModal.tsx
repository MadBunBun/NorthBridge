import React, { useState } from 'react';
import type { Category, Product } from '../../models/ProductModel';
import type { CommunityBuild, CommunityBuildPart } from '../../models/BuildModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { uploadImageToR2 } from '../../lib/storageService';
import { cleanPartName } from '../BuilderView';

interface SlotState {
  chosen: Product | null;
  alternatives: Product[];
  source: 'ai' | 'manual' | null;
}

interface BuildUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  slots: Record<Category, SlotState>;
  totalPrice: number;
  useCase: string;
  authVM?: ReturnType<typeof useAuthViewModel>;
  onPublished?: (newBuild: CommunityBuild) => void;
}

export const BuildUploadModal: React.FC<BuildUploadModalProps> = ({
  isOpen,
  onClose,
  slots,
  totalPrice,
  useCase,
  authVM,
  onPublished,
}) => {
  const [title, setTitle] = useState(`${useCase} Custom PC Build`);
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  // Extract author name from user metadata or email
  const authorName =
    authVM?.user?.user_metadata?.first_name ||
    authVM?.user?.email?.split('@')[0] ||
    'Community Builder';

  // Active parts list
  const activeParts: CommunityBuildPart[] = Object.entries(slots)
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handlePublish = async () => {
    if (!title.trim()) {
      setError('Please provide a title for your build.');
      return;
    }

    setUploading(true);
    setError(null);

    try {
      let finalImageUrl: string | undefined = undefined;

      // 1. Upload photo to Cloudflare R2 if selected
      if (imageFile) {
        const uploadResult = await uploadImageToR2(imageFile, 'builds');
        finalImageUrl = uploadResult.publicUrl;
      }

      // 2. Construct community build record
      const newBuild: CommunityBuild = {
        id: `build-${Date.now()}`,
        author: authorName,
        title: title.trim(),
        description: description.trim() || `Configured with ${activeParts.length} components for ${useCase.toLowerCase()} performance.`,
        imageUrl: finalImageUrl,
        price: totalPrice,
        likes: 0,
        parts: activeParts,
      };

      // 3. Persist to localStorage community list
      try {
        const existingRaw = localStorage.getItem('nb_community_builds');
        const existing: CommunityBuild[] = existingRaw ? JSON.parse(existingRaw) : [];
        localStorage.setItem('nb_community_builds', JSON.stringify([newBuild, ...existing]));
      } catch (err) {
        console.warn('Failed to persist community build locally:', err);
      }

      onPublished?.(newBuild);
      setSuccess(true);
      setTimeout(() => {
        onClose();
        setSuccess(false);
      }, 1500);
    } catch (err: any) {
      console.error('[BuildUploadModal] Publish error:', err);
      setError(err.message || 'Failed to upload image or publish build.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="build-upload-modal-overlay" onClick={onClose}>
      <div
        className="build-upload-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal-header">
          <div>
            <span className="modal-eyebrow">COMMUNITY SHOWCASE</span>
            <h2 className="modal-title">Publish Your Build</h2>
            <p className="modal-desc">
              Share your custom Gilmore IT setup with the NorthBridge community. Upload a photo of your rig to show it off!
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close modal">
            ×
          </button>
        </div>

        {success ? (
          <div className="upload-success-view">
            <div className="success-icon">✓</div>
            <h3>Build Published Successfully!</h3>
            <p>Your build is now visible in the Community builds showcase.</p>
          </div>
        ) : (
          <div className="modal-body">
            {/* PC Photo Upload Box */}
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
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    <span>Click or drop a photo of your PC build</span>
                    <span className="dropzone-hint">Automatically compressed to WebP and hosted on Cloudflare R2</span>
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
                placeholder="e.g., Midnight Beast · 1440p High FPS Rig"
                disabled={uploading}
              />
            </div>

            <div className="form-group">
              <label className="field-label">Builder Note / Description</label>
              <textarea
                className="form-textarea"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe your gaming experience, cable management, or thermals..."
                disabled={uploading}
              />
            </div>

            {/* Parts Summary Pill Box */}
            <div className="parts-summary-box">
              <div className="parts-summary-head">
                <span className="summary-title">Included Components ({activeParts.length})</span>
                <span className="summary-total">₱{totalPrice.toLocaleString('en-PH')}</span>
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

            {error && <div className="modal-error-banner">{error}</div>}

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onClose}
                disabled={uploading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handlePublish}
                disabled={uploading || activeParts.length === 0}
              >
                {uploading ? 'Uploading to R2…' : 'Publish Build'}
              </button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        .build-upload-modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(4, 4, 10, 0.85);
          backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
          z-index: 10000;
          overflow-y: auto;
          animation: modalFadeIn 0.2s ease;
        }

        @keyframes modalFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        .build-upload-modal-card {
          width: 100%;
          max-width: 680px;
          max-height: 90vh;
          overflow-y: auto;
          background: #0D091B;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 20px;
          padding: 28px;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.7);
          display: flex;
          flex-direction: column;
          gap: 20px;
          color: #FFFFFF;
          box-sizing: border-box;
        }

        .modal-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          padding-bottom: 16px;
        }

        .modal-eyebrow {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.1em;
          color: #8CA0FF;
          text-transform: uppercase;
        }

        .modal-title {
          font-size: 22px;
          font-weight: 700;
          margin: 4px 0 6px;
        }

        .modal-desc {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.65);
          margin: 0;
          line-height: 1.4;
        }

        .modal-close {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 26px;
          line-height: 1;
          cursor: pointer;
          padding: 4px;
        }

        .modal-body {
          display: flex;
          flex-direction: column;
          gap: 18px;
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
          padding: 20px;
          text-align: center;
          cursor: pointer;
          background: rgba(255, 255, 255, 0.02);
          transition: all 0.2s ease;
        }

        .photo-dropzone:hover {
          border-color: #6366F1;
          background: rgba(99, 102, 241, 0.05);
        }

        .dropzone-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          color: rgba(255, 255, 255, 0.7);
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
          color: #FFF;
        }

        .form-input, .form-textarea {
          width: 100%;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 10px;
          padding: 10px 14px;
          color: #FFF;
          font-size: 14px;
          box-sizing: border-box;
          font-family: inherit;
        }

        .form-input:focus, .form-textarea:focus {
          outline: none;
          border-color: #8CA0FF;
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
          letter-spacing: 0.05em;
        }

        .summary-total {
          font-size: 16px;
          font-weight: 800;
          color: #10B981;
        }

        .parts-summary-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
          max-height: 140px;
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
          color: #8CA0FF;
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
          color: #FCA5A5;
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

        .upload-success-view {
          text-align: center;
          padding: 40px 20px;
        }

        .success-icon {
          width: 50px;
          height: 50px;
          border-radius: 50%;
          background: #10B981;
          color: #000;
          font-size: 28px;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 16px;
        }
      `}</style>
    </div>
  );
};

import React, { useState, useEffect, useRef } from 'react';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import {
  fetchSiteContent,
  updateSiteContent,
  resetSiteContent,
  DEFAULT_HERO_CAROUSEL,
} from '../../lib/siteContentService';
import { AdminLayout } from './AdminShared';
import heroDefaultImage from '../../assets/hero.png';

interface AdminDesignsProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
}

export const AdminDesigns: React.FC<AdminDesignsProps> = ({ navigateTo, authVM }) => {
  // Carousel Slides State
  const [carouselSlides, setCarouselSlides] = useState<string[]>([]);
  // Products Banner State
  const [productsBannerInput, setProductsBannerInput] = useState('');

  // Status & Notification
  const [savingMedia, setSavingMedia] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' | 'warning' } | null>(null);

  // Live Carousel Preview state in Admin
  const [previewIndex, setPreviewIndex] = useState(0);

  // File Inputs
  const productsBannerFileInputRef = useRef<HTMLInputElement>(null);
  const newSlideFileInputRef = useRef<HTMLInputElement>(null);

  const showNotification = (message: string, type: 'success' | 'error' | 'warning') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Load existing site content
  useEffect(() => {
    fetchSiteContent().then((content) => {
      const slides = content.homeHeroImages && content.homeHeroImages.length > 0
        ? content.homeHeroImages
        : (content.homeHeroImage ? [content.homeHeroImage] : DEFAULT_HERO_CAROUSEL);
      setCarouselSlides(slides);
      setProductsBannerInput(content.productsBannerImage || '');
    });
  }, []);

  // 15-second rotation for the admin live preview
  useEffect(() => {
    const activeCount = carouselSlides.length > 0 ? carouselSlides.length : DEFAULT_HERO_CAROUSEL.length;
    const interval = setInterval(() => {
      setPreviewIndex((prev) => (prev + 1) % activeCount);
    }, 15000);
    return () => clearInterval(interval);
  }, [carouselSlides.length]);

  // Slide Management Handlers
  const handleAddSlide = (imageUrl: string) => {
    if (!imageUrl.trim()) return;
    setCarouselSlides((prev) => [...prev, imageUrl.trim()]);
    showNotification('New slide added to carousel.', 'success');
  };

  const handleUpdateSlide = (index: number, newUrl: string) => {
    setCarouselSlides((prev) => {
      const copy = [...prev];
      copy[index] = newUrl;
      return copy;
    });
  };

  const handleRemoveSlide = (index: number) => {
    if (carouselSlides.length <= 1) {
      showNotification('Carousel must have at least one slide.', 'warning');
      return;
    }
    setCarouselSlides((prev) => prev.filter((_, i) => i !== index));
    if (previewIndex >= carouselSlides.length - 1) {
      setPreviewIndex(0);
    }
    showNotification('Slide removed from carousel.', 'success');
  };

  const handleMoveSlide = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= carouselSlides.length) return;
    setCarouselSlides((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
  };

  const handleResetCarouselToDefault = () => {
    setCarouselSlides(DEFAULT_HERO_CAROUSEL);
    setPreviewIndex(0);
    showNotification('Reset carousel slides to default Gilmore IT showcase.', 'success');
  };

  const handleSlideFileUpload = (file: File) => {
    if (!file.type.startsWith('image/')) {
      showNotification('Please select a valid image file.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      handleAddSlide(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleBannerFileUpload = (file: File) => {
    if (!file.type.startsWith('image/')) {
      showNotification('Please select a valid image file.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setProductsBannerInput(dataUrl);
      showNotification('Products banner loaded into preview.', 'success');
    };
    reader.readAsDataURL(file);
  };

  // Save changes to Supabase & Local Cache
  const handleSaveAll = async () => {
    setSavingMedia(true);
    try {
      const validSlides = carouselSlides.filter((s) => s.trim().length > 0);
      const slidesToSave = validSlides.length > 0 ? validSlides : DEFAULT_HERO_CAROUSEL;

      await updateSiteContent(
        {
          homeHeroImages: slidesToSave,
          homeHeroImage: slidesToSave[0] || null,
          productsBannerImage: productsBannerInput.trim() || null,
        },
        authVM.user?.id
      );

      setCarouselSlides(slidesToSave);
      showNotification('Banner & Designs saved and published live to storefront!', 'success');
    } catch {
      showNotification('Failed to save storefront media.', 'error');
    } finally {
      setSavingMedia(false);
    }
  };

  const handleResetProductsBanner = async () => {
    setSavingMedia(true);
    try {
      await resetSiteContent('productsBannerImage', authVM.user?.id);
      setProductsBannerInput('');
      showNotification('Reset products catalog banner to default.', 'success');
    } catch {
      showNotification('Failed to reset banner.', 'error');
    } finally {
      setSavingMedia(false);
    }
  };

  const activeSlideList = carouselSlides.length > 0 ? carouselSlides : DEFAULT_HERO_CAROUSEL;
  const currentPreviewImage = activeSlideList[previewIndex % activeSlideList.length] || heroDefaultImage;

  return (
    <AdminLayout
      title="Banner & Designs"
      subtitle="Storefront Content, 15s Card Carousel & Catalog Banner Management"
      currentPage="admin-designs"
      navigateTo={navigateTo}
      authVM={authVM}
    >
      {/* Toast Notification */}
      {notification && (
        <div className={`admin-notification-toast ${notification.type}`}>
          {notification.type === 'success' && <CheckCircleIcon size={16} />}
          {notification.type !== 'success' && <AlertTriangleIcon size={16} />}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Top Header Actions Bar */}
      <div className="designs-top-bar">
        <div className="designs-top-info">
          <span className="designs-badge">STOREFRONT VISUAL CUSTOMIZATION</span>
          <p className="designs-desc">
            Edit your customer-facing Homepage 15-second card carousel and Products catalog banner. Changes take effect across the website instantly.
          </p>
        </div>

        <button
          type="button"
          className="btn-save-primary"
          onClick={handleSaveAll}
          disabled={savingMedia}
        >
          <CheckCircleIcon size={16} />
          <span>{savingMedia ? 'Publishing Changes…' : 'Save & Publish All'}</span>
        </button>
      </div>

      {/* Section 1: Homepage Hero Card Carousel */}
      <div className="admin-panel designs-panel">
        <div className="panel-header">
          <div>
            <span className="panel-eyebrow">HOMEPAGE HERO VISUAL</span>
            <h2 className="panel-title">15-Second Card Carousel</h2>
            <p className="panel-subtitle">
              The homepage displays a sleek card carousel that automatically rotates to a new build picture every 15 seconds.
            </p>
          </div>

          <div className="header-actions-group">
            <button
              type="button"
              className="btn-secondary"
              onClick={handleResetCarouselToDefault}
              disabled={savingMedia}
            >
              Reset to Default Slides
            </button>
            <button
              type="button"
              className="btn-accent"
              onClick={() => newSlideFileInputRef.current?.click()}
              disabled={savingMedia}
            >
              <UploadIcon size={14} />
              <span>Upload New Slide</span>
            </button>
            <input
              type="file"
              ref={newSlideFileInputRef}
              style={{ display: 'none' }}
              accept="image/*"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  handleSlideFileUpload(e.target.files[0]);
                }
              }}
            />
          </div>
        </div>

        {/* Carousel Live Interactive Preview Card */}
        <div className="carousel-preview-card">
          <div className="carousel-preview-header">
            <div className="preview-label-group">
              <span className="preview-live-dot" />
              <span className="preview-heading">Interactive Live Preview (Cycles every 15s)</span>
            </div>
            <span className="preview-counter">
              Card {((previewIndex % activeSlideList.length) + 1)} of {activeSlideList.length}
            </span>
          </div>

          <div className="carousel-frame">
            <img
              src={currentPreviewImage}
              alt="Carousel Live Preview"
              className="carousel-frame-img"
              onError={() => showNotification(`Slide ${(previewIndex % activeSlideList.length) + 1} image URL failed to load.`, 'warning')}
            />

            {/* Simulated Carousel Overlay Bar */}
            <div className="carousel-timer-bar">
              <div className="carousel-timer-progress" key={previewIndex} />
            </div>

            <div className="carousel-frame-controls">
              <button
                type="button"
                className="carousel-arrow-btn"
                onClick={() => setPreviewIndex((prev) => (prev - 1 + activeSlideList.length) % activeSlideList.length)}
                title="Previous Slide"
              >
                ‹
              </button>
              <div className="carousel-dots-wrap">
                {activeSlideList.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`carousel-dot ${previewIndex % activeSlideList.length === idx ? 'active' : ''}`}
                    onClick={() => setPreviewIndex(idx)}
                    title={`Jump to card ${idx + 1}`}
                  />
                ))}
              </div>
              <button
                type="button"
                className="carousel-arrow-btn"
                onClick={() => setPreviewIndex((prev) => (prev + 1) % activeSlideList.length)}
                title="Next Slide"
              >
                ›
              </button>
            </div>
          </div>
        </div>

        {/* Slides Management List */}
        <div className="slides-list-container">
          <div className="slides-list-head">
            <h3 className="slides-list-title">Carousel Slides ({activeSlideList.length})</h3>
            <span className="slides-list-hint">Rearrange order, edit image links, or upload new pictures below.</span>
          </div>

          <div className="slides-grid">
            {activeSlideList.map((slideUrl, idx) => (
              <div className="slide-item-card" key={idx}>
                <div className="slide-item-thumb-wrap">
                  <img src={slideUrl} alt={`Slide ${idx + 1}`} className="slide-item-thumb" />
                  <span className="slide-badge">Card {idx + 1}</span>
                </div>

                <div className="slide-item-body">
                  <div className="input-group">
                    <label className="input-label">Image URL / Data Source</label>
                    <input
                      type="text"
                      className="media-text-input"
                      placeholder="https://... or upload below"
                      value={slideUrl}
                      onChange={(e) => handleUpdateSlide(idx, e.target.value)}
                    />
                  </div>

                  <div className="slide-item-actions">
                    <div className="slide-move-group">
                      <button
                        type="button"
                        className="btn-icon"
                        disabled={idx === 0}
                        onClick={() => handleMoveSlide(idx, 'up')}
                        title="Move Earlier in Carousel"
                      >
                        ↑ Move Up
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        disabled={idx === activeSlideList.length - 1}
                        onClick={() => handleMoveSlide(idx, 'down')}
                        title="Move Later in Carousel"
                      >
                        ↓ Move Down
                      </button>
                    </div>

                    <button
                      type="button"
                      className="btn-delete-slide"
                      onClick={() => handleRemoveSlide(idx)}
                      title="Remove this card from carousel"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Quick Add By URL Bar */}
          <div className="add-slide-bar">
            <span className="add-slide-label">+ Add Slide by URL:</span>
            <input
              type="text"
              id="newSlideUrlInput"
              placeholder="Paste direct image link (https://...)"
              className="media-text-input add-input"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const target = e.target as HTMLInputElement;
                  handleAddSlide(target.value);
                  target.value = '';
                }
              }}
            />
            <button
              type="button"
              className="btn-accent-sm"
              onClick={() => {
                const input = document.getElementById('newSlideUrlInput') as HTMLInputElement | null;
                if (input && input.value) {
                  handleAddSlide(input.value);
                  input.value = '';
                }
              }}
            >
              Add Card
            </button>
          </div>
        </div>
      </div>

      {/* Section 2: Products Page Catalog Banner */}
      <div className="admin-panel designs-panel">
        <div className="panel-header">
          <div>
            <span className="panel-eyebrow">PRODUCTS CATALOG BANNER</span>
            <h2 className="panel-title">Products View Top Banner</h2>
            <p className="panel-subtitle">
              Wide horizontal banner placed atop the parts catalog (recommended aspect ratio: 1200x340).
            </p>
          </div>

          <button
            type="button"
            className="btn-secondary"
            onClick={handleResetProductsBanner}
            disabled={savingMedia}
          >
            Reset to Default Banner
          </button>
        </div>

        <div className="banner-editor-wrap">
          <div className="banner-preview-box">
            {productsBannerInput ? (
              <img
                src={productsBannerInput}
                alt="Products Banner Preview"
                className="banner-preview-img"
                onError={() => showNotification('Banner image URL failed to load. Please verify link.', 'warning')}
              />
            ) : (
              <div className="default-banner-placeholder">
                <ImageIcon size={32} />
                <span>Default NorthBridge Catalog Ambient Gradient Banner</span>
              </div>
            )}
          </div>

          <div className="banner-inputs-row">
            <div className="input-group" style={{ flex: 1 }}>
              <label className="input-label">Banner Image URL</label>
              <input
                type="text"
                className="media-text-input"
                placeholder="https://... (or choose image file to the right)"
                value={productsBannerInput}
                onChange={(e) => setProductsBannerInput(e.target.value)}
              />
            </div>

            <div className="banner-upload-group">
              <input
                type="file"
                ref={productsBannerFileInputRef}
                style={{ display: 'none' }}
                accept="image/*"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    handleBannerFileUpload(e.target.files[0]);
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
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .designs-top-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.2), rgba(94, 43, 79, 0.2));
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 16px;
          padding: 20px 24px;
          margin-bottom: 24px;
        }

        .designs-badge {
          display: inline-block;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          color: #aa3bff;
          margin-bottom: 4px;
        }

        .designs-desc {
          margin: 0;
          font-size: 13.5px;
          color: rgba(255, 255, 255, 0.7);
        }

        .btn-save-primary {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: linear-gradient(135deg, #10b981, #059669);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #FFFFFF;
          font-size: 14px;
          font-weight: 700;
          padding: 12px 24px;
          border-radius: 12px;
          cursor: pointer;
          transition: all 0.2s ease;
          flex-shrink: 0;
        }

        .btn-save-primary:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 4px 16px rgba(16, 185, 129, 0.35);
        }

        .btn-save-primary:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .designs-panel {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.08), rgba(94, 43, 79, 0.08));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 20px;
          padding: 24px 28px;
          display: flex;
          flex-direction: column;
          gap: 24px;
          backdrop-filter: blur(12px);
          margin-bottom: 24px;
        }

        .header-actions-group {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .btn-secondary {
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: rgba(255, 255, 255, 0.85);
          font-size: 12.5px;
          font-weight: 600;
          padding: 8px 14px;
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .btn-secondary:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.12);
          color: #FFFFFF;
        }

        .btn-accent {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #FFFFFF;
          font-size: 12.5px;
          font-weight: 600;
          padding: 8px 16px;
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .btn-accent:hover:not(:disabled) {
          background: linear-gradient(135deg, #1a00ff, #7e3b6a);
        }

        /* Carousel Interactive Preview */
        .carousel-preview-card {
          background: rgba(0, 0, 0, 0.35);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 16px;
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .carousel-preview-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.7);
        }

        .preview-label-group {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .preview-live-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 8px #10b981;
          display: inline-block;
          animation: pulseDot 2s infinite ease-in-out;
        }

        @keyframes pulseDot {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(0.85); }
        }

        .preview-heading {
          font-weight: 600;
          color: #FFFFFF;
        }

        .preview-counter {
          font-family: 'JetBrains Mono', monospace;
          background: rgba(255, 255, 255, 0.08);
          padding: 2px 8px;
          border-radius: 4px;
          font-size: 11px;
        }

        .carousel-frame {
          position: relative;
          width: 100%;
          max-width: 680px;
          margin: 0 auto;
          aspect-ratio: 16 / 10;
          border-radius: 18px;
          overflow: hidden;
          background: #080312;
          border: 1px solid rgba(255, 255, 255, 0.15);
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
        }

        .carousel-frame-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          transition: opacity 0.4s ease;
        }

        .carousel-timer-bar {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 3px;
          background: rgba(255, 255, 255, 0.15);
          overflow: hidden;
          z-index: 5;
        }

        .carousel-timer-progress {
          height: 100%;
          background: linear-gradient(90deg, #aa3bff, #06b6d4);
          width: 0%;
          animation: progressTimer 15s linear infinite;
        }

        @keyframes progressTimer {
          0% { width: 0%; }
          100% { width: 100%; }
        }

        .carousel-frame-controls {
          position: absolute;
          bottom: 12px;
          left: 0;
          right: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 16px;
          z-index: 5;
          padding: 0 16px;
        }

        .carousel-arrow-btn {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: rgba(0, 0, 0, 0.65);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #FFFFFF;
          font-size: 18px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          backdrop-filter: blur(8px);
          transition: all 0.2s ease;
        }

        .carousel-arrow-btn:hover {
          background: rgba(18, 0, 183, 0.8);
          border-color: rgba(255, 255, 255, 0.4);
          transform: scale(1.08);
        }

        .carousel-dots-wrap {
          display: flex;
          align-items: center;
          gap: 6px;
          background: rgba(0, 0, 0, 0.55);
          padding: 6px 10px;
          border-radius: 20px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          backdrop-filter: blur(8px);
        }

        .carousel-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.3);
          border: none;
          padding: 0;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .carousel-dot.active {
          width: 22px;
          border-radius: 4px;
          background: #aa3bff;
        }

        /* Slides List */
        .slides-list-container {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .slides-list-head {
          display: flex;
          align-items: baseline;
          gap: 12px;
          flex-wrap: wrap;
        }

        .slides-list-title {
          font-size: 16px;
          font-weight: 700;
          margin: 0;
          color: #FFFFFF;
        }

        .slides-list-hint {
          font-size: 12.5px;
          color: rgba(255, 255, 255, 0.5);
        }

        .slides-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
          gap: 16px;
        }

        .slide-item-card {
          display: flex;
          gap: 14px;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 14px;
          padding: 14px;
          align-items: center;
        }

        .slide-item-thumb-wrap {
          position: relative;
          width: 100px;
          height: 75px;
          flex-shrink: 0;
          border-radius: 10px;
          overflow: hidden;
          background: #000000;
          border: 1px solid rgba(255, 255, 255, 0.15);
        }

        .slide-item-thumb {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .slide-badge {
          position: absolute;
          bottom: 3px;
          left: 3px;
          font-size: 9px;
          font-weight: 700;
          background: rgba(0, 0, 0, 0.75);
          color: #FFFFFF;
          padding: 1px 5px;
          border-radius: 3px;
        }

        .slide-item-body {
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 8px;
          min-width: 0;
        }

        .slide-item-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .slide-move-group {
          display: flex;
          gap: 4px;
        }

        .btn-icon {
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: rgba(255, 255, 255, 0.8);
          font-size: 11px;
          padding: 4px 8px;
          border-radius: 6px;
          cursor: pointer;
        }

        .btn-icon:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }

        .btn-delete-slide {
          background: rgba(239, 68, 68, 0.15);
          border: 1px solid rgba(239, 68, 68, 0.3);
          color: #f87171;
          font-size: 11px;
          font-weight: 600;
          padding: 4px 10px;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .btn-delete-slide:hover {
          background: rgba(239, 68, 68, 0.25);
          color: #fca5a5;
        }

        .add-slide-bar {
          display: flex;
          align-items: center;
          gap: 12px;
          background: rgba(255, 255, 255, 0.03);
          border: 1px dashed rgba(255, 255, 255, 0.18);
          border-radius: 12px;
          padding: 12px 16px;
        }

        .add-slide-label {
          font-size: 13px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.8);
          white-space: nowrap;
        }

        .add-input {
          flex: 1;
        }

        .btn-accent-sm {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #FFFFFF;
          font-size: 12px;
          font-weight: 600;
          padding: 9px 16px;
          border-radius: 8px;
          cursor: pointer;
          white-space: nowrap;
        }

        /* Products Banner */
        .banner-editor-wrap {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .banner-preview-box {
          width: 100%;
          aspect-ratio: 1200 / 340;
          max-height: 220px;
          border-radius: 14px;
          overflow: hidden;
          background: #080312;
          border: 1px solid rgba(255, 255, 255, 0.15);
          position: relative;
        }

        .banner-preview-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .default-banner-placeholder {
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 10px;
          color: rgba(255, 255, 255, 0.45);
          font-size: 13px;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.15), rgba(94, 43, 79, 0.15));
        }

        .banner-inputs-row {
          display: flex;
          align-items: flex-end;
          gap: 16px;
          flex-wrap: wrap;
        }

        .banner-upload-group {
          margin-bottom: 0;
        }

        .btn-upload-file {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.16);
          color: #FFFFFF;
          font-size: 13px;
          font-weight: 500;
          padding: 10px 18px;
          border-radius: 8px;
          cursor: pointer;
          white-space: nowrap;
        }

        .btn-upload-file:hover {
          background: rgba(255, 255, 255, 0.14);
        }

        /* Shared Inputs */
        .input-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .input-label {
          font-size: 11px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: rgba(255, 255, 255, 0.6);
        }

        .media-text-input {
          background: rgba(0, 0, 0, 0.45);
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 8px;
          padding: 9px 12px;
          color: #FFFFFF;
          font-size: 13px;
          outline: none;
          box-sizing: border-box;
          width: 100%;
        }

        .media-text-input:focus {
          border-color: #aa3bff;
          box-shadow: 0 0 0 2px rgba(170, 59, 255, 0.25);
        }

        .admin-notification-toast {
          position: fixed;
          top: 24px;
          right: 24px;
          z-index: 9999;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 14px 20px;
          border-radius: 12px;
          font-size: 13.5px;
          font-weight: 600;
          box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
          backdrop-filter: blur(12px);
          animation: toastIn 0.25s ease-out;
        }

        .admin-notification-toast.success {
          background: rgba(16, 185, 129, 0.95);
          color: #FFFFFF;
          border: 1px solid rgba(255, 255, 255, 0.3);
        }

        .admin-notification-toast.error {
          background: rgba(239, 68, 68, 0.95);
          color: #FFFFFF;
          border: 1px solid rgba(255, 255, 255, 0.3);
        }

        .admin-notification-toast.warning {
          background: rgba(245, 158, 11, 0.95);
          color: #FFFFFF;
          border: 1px solid rgba(255, 255, 255, 0.3);
        }

        @keyframes toastIn {
          from { opacity: 0; transform: translateY(-12px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @media (max-width: 768px) {
          .designs-top-bar {
            flex-direction: column;
            align-items: flex-start;
          }
          .slides-grid {
            grid-template-columns: 1fr;
          }
          .slide-item-card {
            flex-direction: column;
            align-items: flex-start;
          }
          .slide-item-thumb-wrap {
            width: 100%;
            height: 160px;
          }
        }
      `}</style>
    </AdminLayout>
  );
};

/* SVG Icons */
const UploadIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

const CheckCircleIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <polyline points="22 4 12 14.01 9 11.01" />
  </svg>
);

const AlertTriangleIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

const ImageIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <polyline points="21 15 16 10 5 21" />
  </svg>
);

import React, { useState, useEffect } from 'react';
import type { PageId } from '../models/NavigationModel';
import type { CommunityBuild as Build, CommunityBuildPart as BuildPart } from '../models/BuildModel';
import { getAllCommunityBuilds, saveCommunityBuild } from '../models/BuildModel';
import type { Category, Product } from '../models/ProductModel';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { useSavedItemsViewModel } from '../viewmodels/useSavedItemsViewModel';
import type { useBuilderViewModel } from '../viewmodels/useBuilderViewModel';
import { uploadImageToR2 } from '../lib/storageService';
import bgImage from '../assets/main bg.png';
import heartIcon from '../assets/heart.svg';

const PART_CATEGORIES = ['CPU', 'Motherboard', 'GPU', 'RAM', 'Storage', 'PSU', 'Case', 'Cooler'];

const SAMPLE_PART_CATALOG: Record<string, { name: string; specs: string; price: number }[]> = {
  CPU: [
    { name: 'AMD Ryzen 5 7600X', specs: '4.7GHz 6-Core · Socket AM5', price: 14500 },
    { name: 'Intel Core i5-14600K', specs: '5.3GHz 14-Core · Socket LGA1700', price: 16800 },
  ],
  Motherboard: [
    { name: 'Gigabyte A520M-S2H', specs: 'Socket AM4 · DDR4 · mATX', price: 3600 },
    { name: 'ASUS ROG STRIX B650E-F', specs: 'Socket AM5 · DDR5 · ATX', price: 13900 },
  ],
  GPU: [
    { name: 'NVIDIA GeForce RTX 4060', specs: '8GB GDDR6', price: 18900 },
    { name: 'NVIDIA GeForce RTX 4070 Super', specs: '12GB GDDR6X', price: 39900 },
  ],
  RAM: [
    { name: 'Corsair Vengeance DDR5', specs: '32GB (2x16) 6000MHz', price: 6200 },
    { name: 'Kingston Fury Beast DDR4', specs: '16GB (2x8) 3200MHz', price: 2450 },
  ],
  Storage: [
    { name: 'Samsung 980 Pro NVMe', specs: '1TB PCIe 4.0 SSD', price: 5800 },
    { name: 'Crucial P3 Plus', specs: '500GB PCIe 4.0 NVMe', price: 2600 },
  ],
  PSU: [
    { name: 'Seasonic Focus GX-750', specs: '750W · 80+ Gold · Modular', price: 6500 },
    { name: 'Corsair CV650', specs: '650W · 80+ Bronze', price: 3200 },
  ],
  Case: [
    { name: 'NZXT H5 Flow', specs: 'ATX Mid-Tower · Mesh Front', price: 4800 },
    { name: 'Tecware Forge M', specs: 'mATX · Mesh Front · 4 Fans', price: 2200 },
  ],
  Cooler: [
    { name: 'DeepCool AK400', specs: 'Air Cooler · Single Tower', price: 1400 },
    { name: 'Thermalright Peerless Assassin 120 SE', specs: 'Dual Tower · 6 Heatpipes', price: 2100 },
  ],
};

const formatPrice = (p: number) => `₱${p.toLocaleString('en-PH')}`;

const AVATAR_COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#14b8a6'];
const avatarColor = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

interface BuildsViewProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
  savedItemsVM: ReturnType<typeof useSavedItemsViewModel>;
  builderVM?: ReturnType<typeof useBuilderViewModel>;
  onRefreshBuilderState?: () => void;
}

export const BuildsView: React.FC<BuildsViewProps> = ({
  navigateTo,
  authVM,
  savedItemsVM,
  builderVM,
  onRefreshBuilderState,
}) => {
  const [builds, setBuilds] = useState<Build[]>(() => getAllCommunityBuilds());
  const [query, setQuery] = useState('');
  const [sortMostPopular, setSortMostPopular] = useState(true);
  const [selectedBuild, setSelectedBuild] = useState<Build | null>(null);

  // Sync community builds from localStorage and storage events
  useEffect(() => {
    const handleStorageChange = () => {
      setBuilds(getAllCommunityBuilds());
    };
    window.addEventListener('storage', handleStorageChange);
    setBuilds(getAllCommunityBuilds());
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const currentAuthorName =
    authVM?.user?.user_metadata?.first_name
      ? `${authVM.user.user_metadata.first_name} ${authVM.user.user_metadata.last_name || ''}`.trim()
      : authVM?.user?.email?.split('@')[0] || 'Community Builder';

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadImage, setUploadImage] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [uploadPrice, setUploadPrice] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadParts, setUploadParts] = useState<BuildPart[]>([]);
  const [pickCategory, setPickCategory] = useState('');
  const [pickProductName, setPickProductName] = useState('');

  const filteredBuilds = builds
    .filter((build) => {
      const term = query.trim().toLowerCase();
      if (term === '') return true;
      return (
        build.title.toLowerCase().includes(term) ||
        build.author.toLowerCase().includes(term) ||
        build.parts.some((part) => part.name.toLowerCase().includes(term))
      );
    })
    .sort((a, b) => (sortMostPopular ? b.likes - a.likes : a.likes - b.likes));

  const openBuild = (build: Build) => setSelectedBuild(build);
  const closeModal = () => setSelectedBuild(null);

  const handleCopyToBuilder = () => {
    if (!selectedBuild) return;

    const partsToLoad: Record<string, Product | null> = {};
    for (const part of selectedBuild.parts) {
      partsToLoad[part.category] = {
        id: `community-${part.category.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: part.name,
        category: part.category as Category,
        price: part.price,
        specs: { Details: part.specs },
        rating: 4.8,
      };
    }

    if (builderVM) {
      builderVM.loadParts(partsToLoad, selectedBuild.title);
    }
    onRefreshBuilderState?.();
    closeModal();
    navigateTo('builder');
  };

  const handleHeartClick = (e: React.MouseEvent, buildId: string) => {
    e.stopPropagation();
    if (!authVM.isLoggedIn) {
      navigateTo('login');
      return;
    }
    savedItemsVM.toggleSavedBuild(buildId);
  };

  const resetUploadForm = () => {
    setUploadImage(null);
    setUploadingImage(false);
    setImageUploadError(null);
    setUploadPrice('');
    setUploadTitle('');
    setUploadDescription('');
    setUploadParts([]);
    setPickCategory('');
    setPickProductName('');
  };

  const openUploadModal = () => {
    if (!authVM.isLoggedIn) {
      navigateTo('login');
      return;
    }
    setShowUploadModal(true);
  };
  const closeUploadModal = () => {
    setShowUploadModal(false);
    resetUploadForm();
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageUploadError(null);
    setUploadingImage(true);

    // Instant local preview while uploading
    const previewUrl = URL.createObjectURL(file);
    setUploadImage(previewUrl);

    try {
      const result = await uploadImageToR2(file, 'builds');
      setUploadImage(result.publicUrl);
    } catch (err: any) {
      console.error('[BuildsView] Image upload failed:', err);
      setImageUploadError(err.message || 'Failed to upload image to Cloudflare R2.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const productsForCategory = pickCategory ? SAMPLE_PART_CATALOG[pickCategory] ?? [] : [];

  const handleAddPart = () => {
    if (!pickCategory || !pickProductName) return;
    const product = productsForCategory.find((p) => p.name === pickProductName);
    if (!product) return;
    setUploadParts((prev) => [...prev, { category: pickCategory, ...product }]);
    setPickCategory('');
    setPickProductName('');
  };

  const handleRemovePart = (index: number) => {
    setUploadParts((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitUpload = () => {
    if (!uploadTitle.trim()) return;

    const computedPrice =
      Number(uploadPrice) || uploadParts.reduce((sum, p) => sum + p.price, 0);

    const newBuild: Build = {
      id: `build-${Date.now()}`,
      author: currentAuthorName,
      title: uploadTitle.trim(),
      description: uploadDescription.trim() || `Custom Gilmore build configured with ${uploadParts.length} components.`,
      imageUrl: uploadImage ?? undefined,
      price: computedPrice,
      likes: 0,
      parts: uploadParts,
    };

    const updated = saveCommunityBuild(newBuild);
    setBuilds(updated);
    window.dispatchEvent(new Event('storage'));
    closeUploadModal();
  };

  return (
    <div className="builds-view">
      <section className="builds-head">
        <div className="builds-head-text">
          <h1 className="page-title">Complete Builds</h1>
          <p className="page-desc">Full parts lists other builders have finished and published.</p>
        </div>
        <button type="button" className="btn-upload" onClick={openUploadModal}>
          + Upload your build
        </button>
      </section>

      <div className="toolbar-row">
        <div className="search-field">
          <input
            type="text"
            placeholder="Search by builder, part, or name..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button type="button" className="sort-field" onClick={() => setSortMostPopular((prev) => !prev)}>
          Sort by {sortMostPopular ? 'Most Popular' : 'Least Popular'}
          <span className="sort-caret">⌄</span>
        </button>
      </div>

      <div className="builds-grid">
        {filteredBuilds.map((build) => (
          <button key={build.id} type="button" className="build-card" onClick={() => openBuild(build)}>
            <div className="build-image">
              {build.imageUrl ? <img src={build.imageUrl} alt={build.title} /> : null}
            </div>

            <div className="build-author-row">
              <span className="avatar" style={{ background: avatarColor(build.author) }} />
              <span className="author-name">{build.author}</span>
            </div>

            <h3 className="build-title">{build.title}</h3>
            <p className="build-subtitle">{build.parts[0]?.name}</p>

            <div className="build-footer">
              <span className="build-price">{formatPrice(build.price)}</span>
              <button
                type="button"
                className={`heart-btn ${savedItemsVM.savedBuildIds.has(build.id) ? 'heart-active' : ''}`}
                onClick={(e) => handleHeartClick(e, build.id)}
                aria-label={savedItemsVM.savedBuildIds.has(build.id) ? 'Remove from saved builds' : 'Save this build'}
              >
                <img src={heartIcon} alt="" className="heart-svg" />
                <span className="heart-count">{build.likes}</span>
              </button>
            </div>
          </button>
        ))}

        {filteredBuilds.length === 0 && (
          <p className="empty-state">No builds match that search yet.</p>
        )}
      </div>

      {selectedBuild && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div className="modal-head-author">
                <span className="avatar" style={{ background: avatarColor(selectedBuild.author) }} />
                <span className="modal-eyebrow">{selectedBuild.author}</span>
              </div>
              <button type="button" className="modal-close" onClick={closeModal} aria-label="Close">
                ×
              </button>
            </div>

            <h2 className="modal-title">{selectedBuild.title}</h2>
            <p className="modal-description">{selectedBuild.description}</p>

            <div className="modal-image">
              {selectedBuild.imageUrl ? (
                <img src={selectedBuild.imageUrl} alt={selectedBuild.title} />
              ) : null}
            </div>

            <div className="modal-price-row">
              <span className="modal-price">{formatPrice(selectedBuild.price)}</span>
              <button
                type="button"
                className={`heart-btn ${savedItemsVM.savedBuildIds.has(selectedBuild.id) ? 'heart-active' : ''}`}
                onClick={(e) => handleHeartClick(e, selectedBuild.id)}
                aria-label={savedItemsVM.savedBuildIds.has(selectedBuild.id) ? 'Remove from saved builds' : 'Save this build'}
              >
                <img src={heartIcon} alt="" className="heart-svg" />
                <span className="heart-count">{selectedBuild.likes}</span>
              </button>
            </div>

            <p className="modal-parts-label">PART LIST</p>
            <div className="modal-parts">
              {selectedBuild.parts.map((part) => (
                <div className="modal-part-row" key={`${selectedBuild.id}-${part.category}`}>
                  <div>
                    <span className="modal-part-category">{part.category}</span>
                    <p className="modal-part-name">{part.name}</p>
                    <p className="modal-part-specs">{part.specs}</p>
                  </div>
                  <span className="modal-part-price">{formatPrice(part.price)}</span>
                </div>
              ))}
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={closeModal}>
                Close
              </button>
              <button type="button" className="btn btn-primary" onClick={handleCopyToBuilder}>
                Copy parts to Builder
              </button>
            </div>
          </div>
        </div>
      )}

      {showUploadModal && (
        <div className="modal-overlay" onClick={closeUploadModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 className="upload-modal-title">Upload your own build</h2>
              <button type="button" className="modal-close" onClick={closeUploadModal} aria-label="Close">
                ×
              </button>
            </div>

            <div className="modal-head-author" style={{ marginBottom: 20 }}>
              <span className="avatar" style={{ background: avatarColor(currentAuthorName) }} />
              <span className="modal-eyebrow">{currentAuthorName}</span>
            </div>

            <label className={`upload-image-box${uploadingImage ? ' uploading' : ''}`}>
              <input type="file" accept="image/*" onChange={handleImageUpload} hidden disabled={uploadingImage} />
              {uploadingImage ? (
                <span className="upload-image-btn">Uploading to R2…</span>
              ) : uploadImage ? (
                <img src={uploadImage} alt="Build preview" className="upload-image-preview" />
              ) : (
                <span className="upload-image-btn">Upload Image</span>
              )}
            </label>
            {imageUploadError && (
              <p style={{ color: '#ff6b6b', fontSize: '13px', margin: '4px 0 12px' }}>{imageUploadError}</p>
            )}

            <label className="form-label">Total Price</label>
            <div className="price-input-wrap">
              <span className="price-input-prefix">₱</span>
              <input
                type="number"
                min={0}
                className="form-input price-input"
                value={uploadPrice}
                onChange={(e) => setUploadPrice(e.target.value)}
              />
            </div>

            <label className="form-label">Build Title</label>
            <input
              type="text"
              className="form-input"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
            />

            <label className="form-label">Description</label>
            <input
              type="text"
              className="form-input"
              value={uploadDescription}
              onChange={(e) => setUploadDescription(e.target.value)}
            />

            <label className="form-label">Parts</label>
            <div className="parts-picker-row">
              <select
                className="form-select"
                value={pickCategory}
                onChange={(e) => {
                  setPickCategory(e.target.value);
                  setPickProductName('');
                }}
              >
                <option value="">Select Part</option>
                {PART_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>

              <select
                className="form-select"
                value={pickProductName}
                onChange={(e) => setPickProductName(e.target.value)}
                disabled={!pickCategory}
              >
                <option value="">Select Product</option>
                {productsForCategory.map((p) => (
                  <option key={p.name} value={p.name}>{p.name} — {formatPrice(p.price)}</option>
                ))}
              </select>
            </div>

            {uploadParts.length > 0 && (
              <div className="added-parts-list">
                {uploadParts.map((part, i) => (
                  <div className="added-part-row" key={`${part.category}-${i}`}>
                    <div>
                      <span className="modal-part-category">{part.category}</span>
                      <p className="modal-part-name">{part.name}</p>
                    </div>
                    <div className="added-part-right">
                      <span className="modal-part-price">{formatPrice(part.price)}</span>
                      <button
                        type="button"
                        className="remove-part-btn"
                        onClick={() => handleRemovePart(i)}
                        aria-label="Remove part"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button type="button" className="btn-add-part" onClick={handleAddPart} disabled={!pickCategory || !pickProductName}>
              + Add Part
            </button>

            <div className="modal-actions" style={{ marginTop: 24 }}>
              <button type="button" className="btn btn-ghost" onClick={closeUploadModal} disabled={uploadingImage}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={handleSubmitUpload} disabled={uploadingImage}>
                {uploadingImage ? 'Uploading Image…' : 'Upload Build'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .builds-view {
          position: relative;
          width: 100%;
          min-height: 100vh;
          color: #FFFFFF;
          box-sizing: border-box;
          padding: 0 64px 96px;
        }

        .builds-view::before {
          content: "";
          position: fixed;
          inset: 0;
          z-index: -1;
          background-image: url(${bgImage});
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
        }

        .builds-head {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 24px;
          flex-wrap: wrap;
          margin-bottom: 32px;
        }

        .page-title {
          font-size: 64px;
          font-weight: 700;
          margin: 30px 0 12px;
        }

        .page-desc {
          font-size: 18px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.5);
          margin: 0;
        }

        .btn-upload {
          flex-shrink: 0;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #FFFFFF;
          border: none;
          padding: 14px 28px;
          border-radius: 999px;
          font-family: inherit;
          font-size: 16px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: opacity 0.2s ease;
        }

        .btn-upload:hover {
          opacity: 0.88;
        }

        .toolbar-row {
          display: flex;
          gap: 16px;
          margin-bottom: 32px;
          flex-wrap: wrap;
        }

        .search-field {
          flex: 1;
          min-width: 260px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: rgba(255, 255, 255, 0.03);
          padding: 12px 20px;
        }

        .search-field input {
          width: 100%;
          background: transparent;
          border: none;
          outline: none;
          color: #FFFFFF;
          font-size: 12px;
        }

        .search-field input::placeholder {
          color: rgba(255, 255, 255, 0.4);
        }

        .sort-field {
          display: flex;
          align-items: center;
          gap: 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: rgba(255, 255, 255, 0.03);
          padding: 12px 20px;
          color: rgba(255, 255, 255, 0.7);
          font-size: 12px;
          cursor: pointer;
          white-space: nowrap;
        }

        .sort-caret {
          color: rgba(255, 255, 255, 0.5);
        }

        .builds-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 20px;
        }

        .build-card {
          display: flex;
          flex-direction: column;
          text-align: left;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 16px;
          cursor: pointer;
          color: #FFFFFF;
        }

        .build-card:hover {
          border-color: rgba(255, 255, 255, 0.3);
        }

        .build-image {
          width: 100%;
          aspect-ratio: 16 / 9;
          border-radius: 12px;
          background: #3A3A42;
          margin-bottom: 16px;
          overflow: hidden;
        }

        .build-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .build-author-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 10px;
        }

        .avatar {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          flex-shrink: 0;
        }

        .author-name {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.7);
        }

        .build-title {
          font-size: 24px;
          font-weight: 700;
          margin: 0 0 4px;
        }

        .build-subtitle {
          font-size: 12px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.4);
          margin: 0 0 8px;
        }

        .build-footer {
          margin-top: auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .build-price {
          font-size: 18px;
          font-weight: 700;
        }

        .heart-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          border: none;
          background: transparent;
          border-radius: 8px;
          padding: 6px 10px;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.15s ease;
        }

        .heart-btn:hover {
          background: rgba(255, 255, 255, 0.08);
        }

        .heart-btn.heart-active {
          background: rgba(94, 43, 79, 0.25);
        }

        .heart-btn.heart-active .heart-svg {
          filter: invert(28%) sepia(85%) saturate(3000%) hue-rotate(325deg) brightness(95%);
        }

        .heart-btn.heart-active .heart-count {
          color: #ff9fc2;
        }

        .heart-svg {
          width: 20px;
          height: 20px;
        }

        .heart-count {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.7);
        }

        .empty-state {
          grid-column: 1 / -1;
          text-align: center;
          color: rgba(255, 255, 255, 0.4);
          padding: 48px 0;
        }

        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.7);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          z-index: 9999;
        }

        .modal-card {
          width: 100%;
          max-width: 680px;
          max-height: 90vh;
          overflow-y: auto;
          background: #0B0714;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 20px;
          padding: 28px;
        }

        .modal-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 12px;
        }

        .modal-head-author {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .modal-eyebrow {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.7);
        }

        .modal-close {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 24px;
          line-height: 1;
          cursor: pointer;
        }

        .modal-close:hover {
          color: #FFFFFF;
        }

        .modal-title {
          font-size: 24px;
          font-weight: 700;
          margin: 0 0 8px;
        }

        .modal-description {
          font-size: 13px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.5);
          line-height: 1.5;
          margin: 0 0 20px;
        }

        .modal-image {
          width: 100%;
          aspect-ratio: 16 / 11;
          border-radius: 14px;
          background: #3A3A42;
          margin-bottom: 20px;
          overflow: hidden;
        }

        .modal-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .modal-price-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 20px;
        }

        .modal-price {
          font-size: 18px;
          font-weight: 700;
        }

        .modal-parts-label {
          font-size: 12px;
          font-weight: 500;
          color: #6FB8FF;
          letter-spacing: 0.04em;
          margin: 0 0 12px;
        }

        .modal-parts {
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 14px;
          overflow: hidden;
          margin-bottom: 28px;
        }

        .modal-part-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }

        .modal-part-row:last-child {
          border-bottom: none;
        }

        .modal-part-category {
          font-size: 11px;
          font-weight: 500;
          color: #6FB8FF;
          text-transform: uppercase;
        }

        .modal-part-name {
          font-size: 15px;
          font-weight: 600;
          margin: 2px 0;
        }

        .modal-part-specs {
          font-size: 12px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.4);
          margin: 0;
        }

        .modal-part-price {
          font-size: 15px;
          font-weight: 700;
          white-space: nowrap;
        }

        .modal-actions {
          display: flex;
          gap: 12px;
        }

        .btn {
          flex: 1;
          font-size: 18px;
          font-weight: 500;
          padding: 12px 20px;
          text-align: center;
          border-radius: 999px;
          border: none;
          cursor: pointer;
        }

        .btn-primary {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #FFFFFF;
        }

        .btn-ghost {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.3);
          color: #FFFFFF;
        }

        .upload-modal-title {
          font-size: 18px;
          font-weight: 700;
          margin: 0;
        }

        .upload-image-box {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
          aspect-ratio: 16 / 10;
          border-radius: 14px;
          background: #3A3A42;
          margin-bottom: 20px;
          overflow: hidden;
          cursor: pointer;
        }

        .upload-image-preview {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .upload-image-btn {
          background: rgba(255, 255, 255, 0.85);
          color: #111;
          font-size: 13px;
          font-weight: 600;
          padding: 10px 22px;
          border-radius: 8px;
        }

        .form-label {
          display: block;
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.6);
          margin: 0 0 8px;
        }

        .form-input,
        .form-select {
          width: 100%;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 10px;
          padding: 12px 14px;
          color: #FFFFFF;
          font-family: inherit;
          font-size: 14px;
          margin-bottom: 18px;
          box-sizing: border-box;
        }

        .form-select {
          margin-bottom: 0;
          cursor: pointer;
        }

        .form-select:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .price-input-wrap {
          position: relative;
          margin-bottom: 18px;
        }

        .price-input-prefix {
          position: absolute;
          left: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: rgba(255, 255, 255, 0.5);
          font-size: 14px;
        }

        .price-input {
          margin-bottom: 0;
          padding-left: 28px;
        }

        .parts-picker-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          margin-bottom: 16px;
        }

        .added-parts-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-bottom: 16px;
        }

        .added-part-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 10px 14px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.02);
        }

        .added-part-right {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .remove-part-btn {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 18px;
          line-height: 1;
          cursor: pointer;
        }

        .remove-part-btn:hover {
          color: #f87171;
        }

        .btn-add-part {
          width: 100%;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #FFFFFF;
          border: none;
          padding: 14px;
          border-radius: 999px;
          font-family: inherit;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
        }

        .btn-add-part:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        @media (max-width: 640px) {
          .builds-view {
            padding: 40px 20px 64px;
          }
          .parts-picker-row {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};
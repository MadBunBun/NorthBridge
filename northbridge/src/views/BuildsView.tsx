import React, { useState, useEffect, useCallback } from 'react';
import type { PageId } from '../models/NavigationModel';
import type { CommunityBuild as Build } from '../models/BuildModel';
import { fetchCommunityBuilds, getCachedCommunityBuilds } from '../models/BuildModel';
import type { Category, Product } from '../models/ProductModel';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { useSavedItemsViewModel } from '../viewmodels/useSavedItemsViewModel';
import type { useBuilderViewModel } from '../viewmodels/useBuilderViewModel';
import bgImage from '../assets/main bg.png';
import heartIcon from '../assets/heart.svg';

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
  const [builds, setBuilds] = useState<Build[]>(() => getCachedCommunityBuilds());
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [sortMostPopular, setSortMostPopular] = useState(true);
  const [selectedBuild, setSelectedBuild] = useState<Build | null>(null);

  const loadBuilds = useCallback(async () => {
    setLoading(true);
    const data = await fetchCommunityBuilds();
    setBuilds(data);
    setLoading(false);
  }, []);

  // Sync community builds from Supabase on mount and storage events
  useEffect(() => {
    loadBuilds();
    const handleStorageChange = () => {
      loadBuilds();
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [loadBuilds]);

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

  const handleHeartClick = async (e: React.MouseEvent, buildId: string) => {
    e.stopPropagation();
    if (!authVM.isLoggedIn) {
      navigateTo('login');
      return;
    }
    const wasSaved = savedItemsVM.savedBuildIds.has(buildId);
    // Optimistically update the like count on the card
    setBuilds((prev) =>
      prev.map((b) =>
        b.id === buildId ? { ...b, likes: Math.max(0, b.likes + (wasSaved ? -1 : 1)) } : b
      )
    );
    if (selectedBuild && selectedBuild.id === buildId) {
      setSelectedBuild((prev) =>
        prev ? { ...prev, likes: Math.max(0, prev.likes + (wasSaved ? -1 : 1)) } : null
      );
    }
    await savedItemsVM.toggleSavedBuild(buildId);
  };

  return (
    <div className="builds-view">
      <section className="builds-head">
        <div className="builds-head-text">
          <h1 className="page-title">Complete Builds</h1>
          <p className="page-desc">Full parts lists other builders have finished and published.</p>
        </div>
        <button type="button" className="btn-upload" onClick={() => navigateTo('builder')}>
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
              {build.authorAvatarUrl ? (
                <img src={build.authorAvatarUrl} alt={build.author} className="avatar avatar-img" />
              ) : (
                <span className="avatar avatar-initials" style={{ background: avatarColor(build.author) }}>
                  {build.author.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="author-name">{build.author}</span>
            </div>

            <h3 className="build-title">{build.title}</h3>
            <p className="build-subtitle">{build.parts[0]?.name || 'Custom PC Build'}</p>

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

        {loading && builds.length === 0 ? (
          <p className="empty-state">Loading community builds…</p>
        ) : filteredBuilds.length === 0 ? (
          <p className="empty-state">
            {query.trim()
              ? 'No builds match that search.'
              : 'No community builds published yet. Click "+ Upload your build" to create one in the Builder!'}
          </p>
        ) : null}
      </div>

      {selectedBuild && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div className="modal-head-author">
                {selectedBuild.authorAvatarUrl ? (
                  <img src={selectedBuild.authorAvatarUrl} alt={selectedBuild.author} className="avatar avatar-img" />
                ) : (
                  <span className="avatar avatar-initials" style={{ background: avatarColor(selectedBuild.author) }}>
                    {selectedBuild.author.charAt(0).toUpperCase()}
                  </span>
                )}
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
          width: 24px;
          height: 24px;
          border-radius: 50%;
          flex-shrink: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }

        .avatar-img {
          object-fit: cover;
          border: 1px solid rgba(255, 255, 255, 0.2);
        }

        .avatar-initials {
          font-size: 11px;
          font-weight: 700;
          color: #FFFFFF;
          user-select: none;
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

        @media (max-width: 640px) {
          .builds-view {
            padding: 40px 20px 64px;
          }
        }
      `}</style>
    </div>
  );
};
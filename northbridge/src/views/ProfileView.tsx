import React, { useRef, useState, useEffect } from 'react';
import type { PageId } from '../models/NavigationModel';
import { MAX_AVATAR_BYTES, type useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { useSavedItemsViewModel } from '../viewmodels/useSavedItemsViewModel';
import type { useBuilderViewModel } from '../viewmodels/useBuilderViewModel';
import { useBuildsViewModel } from '../viewmodels/useBuildsViewModel';
import type { Product } from '../models/ProductModel';
import { fetchCatalog, rowToProduct, type PcPartRow, CATALOG_COLUMNS } from '../shared/catalog';
import { supabase } from '../lib/supabaseClient';
import type { CommunityBuild, CommunityBuildPart, SavedBuild } from '../models/BuildModel';
import { fetchCommunityBuilds, getCachedCommunityBuilds } from '../models/BuildModel';
import { cleanPartName } from './BuilderView';
import { UploadBuildCompletionModal } from './components/UploadBuildCompletionModal';
import { SavedBuildDetailsModal } from './components/SavedBuildDetailsModal';
import { authViewStyles } from './components/AuthShared';
import { resolveStorageUrl } from '../lib/storageService';
import bgImage from '../assets/main bg.png';

const AVATAR_COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#14b8a6'];
const avatarColor = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

interface ProfileViewProps {
  authVM: ReturnType<typeof useAuthViewModel>;
  navigateTo: (page: PageId) => void;
  savedItemsVM: ReturnType<typeof useSavedItemsViewModel>;
  builderVM: ReturnType<typeof useBuilderViewModel>;
}

type ProfileTab = 'my-builds' | 'account' | 'saved-builds' | 'saved-products';

const TABS: { id: ProfileTab; label: string }[] = [
  { id: 'my-builds', label: 'My Builds' },
  { id: 'account', label: 'Account Settings' },
  { id: 'saved-builds', label: 'Saved builds' },
  { id: 'saved-products', label: 'Saved products' }
];

const formatBuildPrice = (value: number): string => `₱${value.toLocaleString('en-PH')}`;
const formatProductPrice = (value: number): string => `₱${value.toFixed(2)}`;

export const ProfileView: React.FC<ProfileViewProps> = ({ authVM, navigateTo, savedItemsVM, builderVM }) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>('my-builds');
  const buildsVM = useBuildsViewModel(authVM.user?.id);
  const [viewingBuild, setViewingBuild] = useState<SavedBuild | null>(null);
  const [uploadingBuild, setUploadingBuild] = useState<SavedBuild | null>(null);
  const [deletingBuild, setDeletingBuild] = useState<SavedBuild | null>(null);
  const [selectedCommunityBuild, setSelectedCommunityBuild] = useState<CommunityBuild | null>(null);

  const partsToUpload: CommunityBuildPart[] = React.useMemo(() => {
    if (!uploadingBuild) return [];
    return Object.entries(uploadingBuild.parts)
      .filter(([_, prod]) => Boolean(prod))
      .map(([cat, prod]) => ({
        category: cat,
        name: cleanPartName(prod!.name, prod!.brand),
        specs: Object.entries(prod!.specs || {})
          .slice(0, 2)
          .map(([k, v]) => `${k}: ${v}`)
          .join(' · '),
        price: prod!.price,
      }));
  }, [uploadingBuild]);

  const initialFirstName = (authVM.user?.user_metadata?.first_name as string | undefined) ?? '';
  const initialLastName = (authVM.user?.user_metadata?.last_name as string | undefined) ?? '';
  const email = authVM.user?.email ?? '';

  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

  const [sendingResetCode, setSendingResetCode] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const avatarUrl = resolveStorageUrl(authVM.user?.user_metadata?.avatar_url as string | undefined) ?? null;
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setUploadingAvatar(true);
    const ok = await authVM.uploadAvatar(file);
    setUploadingAvatar(false);
    if (!ok) setAvatarError(authVM.authError ?? 'Something went wrong. Try again.');
  };

  const initials =
    `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase() ||
    email[0]?.toUpperCase() ||
    '?';
  const displayName = [firstName, lastName].filter(Boolean).join(' ') || email || 'Account';

  const savedItemsCount = savedItemsVM.savedProductIds.size + savedItemsVM.savedBuildIds.size;

  const handleSaveProfile = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileMessage(null);
    setSavingProfile(true);
    const ok = await authVM.completeProfile(firstName.trim(), lastName.trim());
    setSavingProfile(false);
    setProfileMessage(ok ? 'Saved.' : (authVM.authError ?? 'Something went wrong. Try again.'));
  };

  // Routes through the same email-OTP reset flow as "Forgot password?" on the
  // login page, rather than a change-password form living directly on this
  // page - proving control of the inbox is a stronger check than asking for
  // the current password back, and it reuses an already-battle-tested flow
  // instead of a second, parallel one.
  const handleChangePasswordClick = async () => {
    setResetError(null);
    setSendingResetCode(true);
    const ok = await authVM.requestPasswordReset(email);
    setSendingResetCode(false);
    if (ok) {
      navigateTo('verify-otp');
    } else {
      setResetError(authVM.authError ?? 'Something went wrong. Try again.');
    }
  };

  const handleLoadIntoBuilder = (build: (typeof buildsVM.builds)[number]) => {
    builderVM.loadParts(build.parts, build.name);
    navigateTo('builder');
  };

  const [communityBuilds, setCommunityBuilds] = useState<CommunityBuild[]>(() => getCachedCommunityBuilds());
  const [catalog, setCatalog] = useState<Product[]>([]);

  useEffect(() => {
    fetchCommunityBuilds().then(setCommunityBuilds);
    fetchCatalog().then(({ data }) => {
      if (data) setCatalog(data);
    });
  }, []);

  // Re-fetch tab-specific items when navigating between tabs so the view stays fresh
  const { refresh: refreshBuilds } = buildsVM;
  const { refresh: refreshSavedItems } = savedItemsVM;
  useEffect(() => {
    if (activeTab === 'my-builds') {
      refreshBuilds();
    } else if (activeTab === 'saved-builds') {
      refreshSavedItems();
      fetchCommunityBuilds().then(setCommunityBuilds);
    } else if (activeTab === 'saved-products') {
      refreshSavedItems();
    }
  }, [activeTab, refreshBuilds, refreshSavedItems]);

  // Ensure any saved product IDs from Supabase nb_saved_products missing from catalog are fetched
  useEffect(() => {
    const missingIds = Array.from(savedItemsVM.savedProductIds).filter(
      (id) => !catalog.some((p) => p.id === id)
    );
    if (missingIds.length === 0) return;

    let isMounted = true;
    (async () => {
      const { data, error } = await supabase
        .from('nb_pcparts')
        .select(CATALOG_COLUMNS)
        .in('pcpart_id', missingIds);
      if (error) {
        console.warn('[ProfileView] Failed to fetch missing saved products:', error.message);
        return;
      }
      if (data && data.length > 0 && isMounted) {
        const fetched = data.map((row) => rowToProduct(row as PcPartRow));
        setCatalog((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const novel = fetched.filter((p) => !existingIds.has(p.id));
          return novel.length > 0 ? [...prev, ...novel] : prev;
        });
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [savedItemsVM.savedProductIds, catalog]);

  const savedCommunityBuilds = communityBuilds.filter((b) => savedItemsVM.savedBuildIds.has(b.id));
  const savedProducts = catalog.filter((p) => savedItemsVM.savedProductIds.has(p.id));

  return (
    <div className="profile-view">
      <section className="profile-head">
        <h1 className="page-title">Profile</h1>
        <p className="page-desc">Manage your account and the builds you've shared with the community.</p>
      </section>

      <div className="profile-layout">
        <aside className="profile-sidebar">
          <button
            type="button"
            className="profile-avatar-wrap"
            onClick={() => avatarInputRef.current?.click()}
            disabled={uploadingAvatar}
            title="Change profile picture"
          >
            <div
              className="profile-avatar"
              style={avatarUrl ? { backgroundImage: `url(${avatarUrl})` } : undefined}
            >
              {!avatarUrl && initials}
            </div>
            <span className="profile-avatar-overlay">{uploadingAvatar ? 'Uploading…' : 'Change photo'}</span>
          </button>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={handleAvatarChange}
          />
          {avatarError && <p className="avatar-error">{avatarError}</p>}
          <p className="avatar-hint">Max {(MAX_AVATAR_BYTES / (1024 * 1024)).toFixed(0)} MB</p>
          <h2 className="profile-name">{displayName}</h2>
          <p className="profile-email">{email}</p>

          <div className="profile-stats">
            <div className="profile-stat">
              <span className="profile-stat-value">{buildsVM.builds.length}</span>
              <span className="profile-stat-label">Builds</span>
            </div>
            <div className="profile-stat">
              <span className="profile-stat-value">{savedItemsCount}</span>
              <span className="profile-stat-label">Saved</span>
            </div>
          </div>

          <button type="button" className="btn-edit-profile" onClick={() => setActiveTab('account')}>
            Edit Profile
          </button>
        </aside>

        <div className="profile-main">
          <div className="profile-tabs">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`profile-tab ${activeTab === tab.id ? 'profile-tab-active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'my-builds' && (
            <div className="tab-panel">
              {buildsVM.loading && buildsVM.builds.length === 0 ? (
                <p className="empty-state">Loading your saved builds…</p>
              ) : buildsVM.builds.length === 0 ? (
                <p className="empty-state">
                  No saved builds yet. Put one together in the Builder and save it from there.
                </p>
              ) : (
                <div className="my-builds-grid">
                  {buildsVM.builds.map((build) => {
                    const partCount = Object.values(build.parts).filter(Boolean).length;
                    return (
                      <div key={build.id} className="my-build-card">
                        <div className="my-build-card-head">
                          <h3 className="my-build-name">{build.name}</h3>
                          <span className="my-build-price">{formatBuildPrice(build.totalPrice)}</span>
                        </div>
                        <p className="my-build-meta">
                          {partCount} part{partCount === 1 ? '' : 's'} · Saved {new Date(build.createdAt).toLocaleDateString()}
                        </p>
                        <div className="my-build-actions">
                          <button
                            type="button"
                            className="btn btn-card-action btn-card-check"
                            onClick={() => setViewingBuild(build)}
                            title="Check all components and specs of this build"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                            <span>Check</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-card-action btn-card-upload"
                            onClick={() => setUploadingBuild(build)}
                            title="Upload build to Community showcase"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                              <circle cx="12" cy="13" r="4" />
                            </svg>
                            <span>Upload</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-card-action btn-card-load"
                            onClick={() => handleLoadIntoBuilder(build)}
                            title="Load build into Builder workspace"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                            </svg>
                            <span>Builder</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-card-action btn-card-delete"
                            onClick={() => setDeletingBuild(build)}
                            title="Delete build from profile"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'account' && (
            <div className="tab-panel account-panel">
              <form className="account-card" onSubmit={handleSaveProfile}>
                <label className="auth-label" htmlFor="profile-first-name">First Name</label>
                <input
                  id="profile-first-name"
                  type="text"
                  className="auth-input"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />

                <label className="auth-label" htmlFor="profile-last-name">Last Name</label>
                <input
                  id="profile-last-name"
                  type="text"
                  className="auth-input"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />

                <label className="auth-label" htmlFor="profile-email">Email</label>
                <input
                  id="profile-email"
                  type="email"
                  className="auth-input"
                  value={email}
                  disabled
                  title="Email changes aren't supported yet"
                />

                {profileMessage && <p className="field-message">{profileMessage}</p>}

                <div className="account-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={handleChangePasswordClick}
                    disabled={sendingResetCode}
                  >
                    {sendingResetCode ? 'Sending code...' : 'Change Password'}
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                    {savingProfile ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>

                {resetError && <p className="auth-error">{resetError}</p>}
                <p className="password-hint">
                  We'll email a verification code to {email} to confirm it's you before you can set a new password.
                </p>
              </form>
            </div>
          )}

          {activeTab === 'saved-builds' && (
            <div className="tab-panel">
              {savedItemsVM.loading && savedCommunityBuilds.length === 0 ? (
                <p className="empty-state">Loading saved builds…</p>
              ) : savedCommunityBuilds.length === 0 ? (
                <p className="empty-state">
                  No saved builds yet. Tap the heart on a build in Community to save it here.
                </p>
              ) : (
                <div className="saved-grid">
                  {savedCommunityBuilds.map((build) => (
                    <div key={build.id} className="saved-build-card">
                      <div className="saved-card-image">
                        {build.imageUrl ? <img src={build.imageUrl} alt={build.title} /> : null}
                      </div>
                      <div className="saved-build-author-row">
                        {build.authorAvatarUrl ? (
                          <img src={build.authorAvatarUrl} alt={build.author} className="saved-author-avatar-img" />
                        ) : (
                          <span className="saved-author-avatar-initial" style={{ background: avatarColor(build.author) }}>
                            {build.author.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span className="saved-build-author">{build.author}</span>
                      </div>
                      <h3 className="saved-card-title">{build.title}</h3>
                      <p className="saved-card-subtitle">{build.parts[0]?.name || 'Custom PC Build'}</p>
                      <div className="saved-card-footer">
                        <span className="saved-card-price">{formatBuildPrice(build.price)}</span>
                        <div className="saved-card-actions-row">
                          <button
                            type="button"
                            className="btn btn-card-action btn-card-check"
                            onClick={() => setSelectedCommunityBuild(build)}
                            title="Check build parts and specs"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                            <span>Check</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-card-action btn-card-load"
                            onClick={() => {
                              const partsToLoad: Record<string, Product | null> = {};
                              for (const part of build.parts) {
                                partsToLoad[part.category] = {
                                  id: `community-${part.category.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                  name: part.name,
                                  category: part.category as any,
                                  price: part.price,
                                  specs: { Details: part.specs },
                                  rating: 4.8,
                                };
                              }
                              builderVM.loadParts(partsToLoad, build.title);
                              navigateTo('builder');
                            }}
                            title="Load build into Builder"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                            </svg>
                            <span>Builder</span>
                          </button>
                          <button
                            type="button"
                            className="unsave-btn"
                            onClick={() => savedItemsVM.toggleSavedBuild(build.id)}
                            title="Remove from saved builds"
                          >
                            Unsave
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'saved-products' && (
            <div className="tab-panel">
              {savedItemsVM.loading && savedProducts.length === 0 ? (
                <p className="empty-state">Loading saved parts…</p>
              ) : savedProducts.length === 0 ? (
                <p className="empty-state">
                  No saved parts yet. Tap the bookmark icon on any component in Products or Builder to save it here.
                </p>
              ) : (
                <div className="saved-grid">
                  {savedProducts.map((product) => {
                    const primarySpec = Object.entries(product.specs || {})
                      .slice(0, 2)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ');

                    return (
                      <div key={product.id} className="saved-build-card">
                        <div className="saved-card-image">
                          {product.imageUrl ? <img src={product.imageUrl} alt={product.name} /> : null}
                        </div>
                        <span className="saved-build-author">
                          {product.category} {product.brand ? `· ${product.brand}` : ''}
                        </span>
                        <h3 className="saved-card-title">{cleanPartName(product.name, product.brand)}</h3>
                        {primarySpec && <p className="saved-card-subtitle">{primarySpec}</p>}
                        <div className="saved-card-footer">
                          <span className="saved-card-price">{formatProductPrice(product.price)}</span>
                          <div className="saved-card-actions-row">
                            <button
                              type="button"
                              className="btn btn-card-action btn-card-load"
                              onClick={() => {
                                builderVM.selectPart(product.category, product);
                                navigateTo('builder');
                              }}
                              title="Add component to active build in Builder"
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 20h9" />
                                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                              </svg>
                              <span>Use</span>
                            </button>
                            <button
                              type="button"
                              className="unsave-btn"
                              onClick={() => savedItemsVM.toggleSavedProduct(product.id)}
                              title="Remove from saved parts"
                            >
                              Unsave
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Build Details Modal ("Check Build") */}
      <SavedBuildDetailsModal
        isOpen={Boolean(viewingBuild)}
        onClose={() => setViewingBuild(null)}
        build={viewingBuild}
        onLoadIntoBuilder={(b) => handleLoadIntoBuilder(b)}
        onUploadToCommunity={(b) => setUploadingBuild(b)}
        onDeleteBuild={(id) => {
          const target = buildsVM.builds.find((b) => b.id === id);
          if (target) setDeletingBuild(target);
        }}
      />

      {/* Upload Build to Community Modal */}
      <UploadBuildCompletionModal
        isOpen={Boolean(uploadingBuild)}
        onClose={() => setUploadingBuild(null)}
        parts={partsToUpload}
        initialTitle={uploadingBuild?.name}
        totalPrice={uploadingBuild?.totalPrice}
        authVM={authVM}
        onPublished={() => {
          setUploadingBuild(null);
          navigateTo('builds');
        }}
      />

      {/* Delete Confirmation Modal */}
      {deletingBuild && (
        <div className="delete-modal-backdrop" onClick={() => setDeletingBuild(null)}>
          <div className="delete-modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="delete-modal-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="14" y1="11" x2="14" y2="17" />
              </svg>
            </div>
            <h3 className="delete-modal-title">Delete Saved Build?</h3>
            <p className="delete-modal-text">
              Are you sure you want to delete <strong>"{deletingBuild.name}"</strong>? This configuration will be permanently removed from your profile.
            </p>
            <div className="delete-modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDeletingBuild(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger-confirm"
                onClick={() => {
                  buildsVM.deleteBuild(deletingBuild.id);
                  setDeletingBuild(null);
                }}
              >
                Delete Build
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved Community Build Details Modal */}
      {selectedCommunityBuild && (
        <div className="modal-overlay" onClick={() => setSelectedCommunityBuild(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="modal-head">
              <div className="modal-head-author">
                {selectedCommunityBuild.authorAvatarUrl ? (
                  <img src={selectedCommunityBuild.authorAvatarUrl} alt={selectedCommunityBuild.author} className="avatar avatar-img" />
                ) : (
                  <span className="avatar avatar-initials" style={{ background: avatarColor(selectedCommunityBuild.author) }}>
                    {selectedCommunityBuild.author.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="modal-eyebrow">{selectedCommunityBuild.author}</span>
              </div>
              <button type="button" className="modal-close" onClick={() => setSelectedCommunityBuild(null)} aria-label="Close">
                ×
              </button>
            </div>

            <h2 className="modal-title">{selectedCommunityBuild.title}</h2>
            {selectedCommunityBuild.description && (
              <p className="modal-description">{selectedCommunityBuild.description}</p>
            )}

            {selectedCommunityBuild.imageUrl && (
              <div className="modal-image">
                <img src={selectedCommunityBuild.imageUrl} alt={selectedCommunityBuild.title} />
              </div>
            )}

            <div className="modal-price-row">
              <span className="modal-price">{formatBuildPrice(selectedCommunityBuild.price)}</span>
              <button
                type="button"
                className="unsave-btn"
                onClick={() => {
                  savedItemsVM.toggleSavedBuild(selectedCommunityBuild.id);
                  setSelectedCommunityBuild(null);
                }}
              >
                Unsave
              </button>
            </div>

            <p className="modal-parts-label">PART LIST</p>
            <div className="modal-parts">
              {selectedCommunityBuild.parts.map((part, idx) => (
                <div className="modal-part-row" key={`${selectedCommunityBuild.id}-${part.category}-${idx}`}>
                  <div>
                    <span className="modal-part-category">{part.category}</span>
                    <p className="modal-part-name">{part.name}</p>
                    {part.specs && <p className="modal-part-specs">{part.specs}</p>}
                  </div>
                  <span className="modal-part-price">{formatBuildPrice(part.price)}</span>
                </div>
              ))}
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setSelectedCommunityBuild(null)}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const partsToLoad: Record<string, Product | null> = {};
                  for (const part of selectedCommunityBuild.parts) {
                    partsToLoad[part.category] = {
                      id: `community-${part.category.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      name: part.name,
                      category: part.category as any,
                      price: part.price,
                      specs: { Details: part.specs },
                      rating: 4.8,
                    };
                  }
                  builderVM.loadParts(partsToLoad, selectedCommunityBuild.title);
                  setSelectedCommunityBuild(null);
                  navigateTo('builder');
                }}
              >
                Load into Builder
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{authViewStyles}</style>
      <style>{`
        .profile-view {
          position: relative;
          width: 100%;
          min-height: 100vh;
          color: #FFFFFF;
          box-sizing: border-box;
          padding: 0 64px 96px;
        }

        .profile-view::before {
          content: "";
          position: fixed;
          inset: 0;
          z-index: -1;
          background-image: url(${bgImage});
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
        }

        .profile-head {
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

        .profile-layout {
          display: grid;
          grid-template-columns: 280px 1fr;
          gap: 24px;
          align-items: flex-start;
        }

        .profile-sidebar {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.15), rgba(94, 43, 79, 0.15));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 20px;
          padding: 32px 24px;
        }

        .profile-avatar-wrap {
          position: relative;
          width: 88px;
          height: 88px;
          padding: 0;
          border: none;
          background: transparent;
          border-radius: 50%;
          cursor: pointer;
          margin-bottom: 8px;
        }

        .profile-avatar-wrap:disabled {
          cursor: not-allowed;
        }

        .profile-avatar {
          width: 88px;
          height: 88px;
          border-radius: 50%;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          background-size: cover;
          background-position: center;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 28px;
          font-weight: 700;
        }

        .profile-avatar-overlay {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          text-align: center;
          font-size: 10px;
          font-weight: 600;
          line-height: 1.3;
          color: #FFFFFF;
          background: rgba(0, 0, 0, 0.55);
          opacity: 0;
          transition: opacity 0.15s ease;
        }

        .profile-avatar-wrap:hover .profile-avatar-overlay,
        .profile-avatar-wrap:disabled .profile-avatar-overlay {
          opacity: 1;
        }

        .avatar-hint {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.4);
          margin: 0 0 12px;
        }

        .avatar-error {
          font-size: 12px;
          color: #FF6B6B;
          margin: 8px 0 0;
          max-width: 220px;
        }

        .profile-name {
          font-size: 18px;
          font-weight: 700;
          margin: 0 0 4px;
        }

        .profile-email {
          font-size: 12px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.5);
          margin: 0 0 20px;
          word-break: break-all;
        }

        .profile-stats {
          display: flex;
          gap: 32px;
          margin-bottom: 24px;
        }

        .profile-stat {
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .profile-stat-value {
          font-size: 20px;
          font-weight: 700;
        }

        .profile-stat-label {
          font-size: 11px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.5);
        }

        .btn-edit-profile {
          width: 100%;
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.25);
          color: #FFFFFF;
          padding: 12px;
          border-radius: 999px;
          font-family: inherit;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s ease;
        }

        .btn-edit-profile:hover {
          background: rgba(255, 255, 255, 0.08);
        }

        .profile-main {
          min-width: 0;
        }

        .profile-tabs {
          display: flex;
          gap: 24px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
          margin-bottom: 24px;
          overflow-x: auto;
        }

        .profile-tab {
          background: transparent;
          border: none;
          border-bottom: 2px solid transparent;
          color: rgba(255, 255, 255, 0.5);
          padding: 0 0 14px;
          font-family: inherit;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: color 0.15s ease;
        }

        .profile-tab:hover {
          color: rgba(255, 255, 255, 0.85);
        }

        .profile-tab-active {
          color: #FFFFFF;
          border-bottom-color: #aa3bff;
        }

        .tab-panel {
          min-height: 200px;
        }

        .empty-state {
          text-align: center;
          color: rgba(255, 255, 255, 0.4);
          padding: 48px 0;
        }

        .account-panel {
          display: flex;
          gap: 24px;
          flex-wrap: wrap;
          align-items: flex-start;
        }

        .account-card {
          flex: 1;
          min-width: 280px;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 24px;
        }

        .account-card .auth-input {
          margin-bottom: 18px;
        }

        .account-card .auth-input:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .account-actions {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          margin-top: 4px;
        }

        .field-message {
          color: #4ADE80;
          font-size: 13px;
          margin: -8px 0 16px;
        }

        .password-hint {
          font-size: 12px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.4);
          margin: 12px 0 0;
        }

        .btn {
          font-size: 14px;
          font-weight: 600;
          padding: 12px 24px;
          text-align: center;
          border-radius: 999px;
          border: none;
          cursor: pointer;
          font-family: inherit;
        }

        .btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .btn-primary {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #FFFFFF;
        }

        .btn-ghost {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.25);
          color: #FFFFFF;
        }

        .my-builds-grid,
        .saved-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
          gap: 20px;
        }

        .my-build-card {
          display: flex;
          flex-direction: column;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.12), rgba(94, 43, 79, 0.12));
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 16px;
          padding: 20px;
          transition: transform 0.15s, border-color 0.15s;
        }

        .my-build-card:hover {
          border-color: rgba(255, 255, 255, 0.25);
          transform: translateY(-2px);
        }

        .my-build-card-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 4px;
        }

        .my-build-name {
          font-size: 17px;
          font-weight: 700;
          margin: 0;
          color: #ffffff;
        }

        .my-build-price {
          font-size: 14px;
          font-weight: 800;
          color: #a5b4fc;
          white-space: nowrap;
        }

        .my-build-meta {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.55);
          margin: 0 0 16px;
        }

        .my-build-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: auto;
          flex-wrap: wrap;
        }

        .btn-card-action {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 8px 12px;
          font-size: 12px;
          font-weight: 600;
          border-radius: 8px;
          cursor: pointer;
          transition: background 0.15s, border-color 0.15s, color 0.15s;
          border: 1px solid transparent;
          font-family: inherit;
        }

        .btn-card-check {
          background: rgba(140, 160, 255, 0.12);
          border-color: rgba(140, 160, 255, 0.25);
          color: #c7d2fe;
          flex: 1;
        }

        .btn-card-check:hover {
          background: rgba(140, 160, 255, 0.22);
          border-color: rgba(140, 160, 255, 0.45);
          color: #ffffff;
        }

        .btn-card-upload {
          background: rgba(168, 85, 247, 0.12);
          border-color: rgba(168, 85, 247, 0.25);
          color: #e9d5ff;
          flex: 1;
        }

        .btn-card-upload:hover {
          background: rgba(168, 85, 247, 0.22);
          border-color: rgba(168, 85, 247, 0.45);
          color: #ffffff;
        }

        .btn-card-load {
          background: rgba(255, 255, 255, 0.06);
          border-color: rgba(255, 255, 255, 0.15);
          color: rgba(255, 255, 255, 0.85);
        }

        .btn-card-load:hover {
          background: rgba(255, 255, 255, 0.14);
          color: #ffffff;
        }

        .btn-card-delete {
          background: transparent;
          border-color: rgba(239, 68, 68, 0.25);
          color: #f87171;
          padding: 8px 10px;
        }

        .btn-card-delete:hover {
          background: rgba(239, 68, 68, 0.15);
          border-color: rgba(239, 68, 68, 0.45);
        }

        /* Delete Confirmation Modal */
        .delete-modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(4, 4, 10, 0.88);
          backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          z-index: 10001;
          animation: deleteModalFade 0.2s ease;
        }

        @keyframes deleteModalFade {
          from { opacity: 0; transform: scale(0.97); }
          to { opacity: 1; transform: scale(1); }
        }

        .delete-modal-card {
          width: 100%;
          max-width: 420px;
          background: #0d091b;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 18px;
          padding: 24px;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.7);
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          color: #ffffff;
          box-sizing: border-box;
        }

        .delete-modal-icon {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          background: rgba(239, 68, 68, 0.12);
          border: 1px solid rgba(239, 68, 68, 0.25);
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 12px;
        }

        .delete-modal-title {
          font-size: 18px;
          font-weight: 800;
          margin: 0 0 8px;
          color: #ffffff;
        }

        .delete-modal-text {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.65);
          line-height: 1.5;
          margin: 0 0 20px;
        }

        .delete-modal-actions {
          display: flex;
          gap: 10px;
          width: 100%;
        }

        .delete-modal-actions .btn {
          flex: 1;
        }

        .btn-danger-confirm {
          background: #ef4444;
          border: none;
          color: #ffffff;
          border-radius: 999px;
          padding: 10px 16px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.15s;
          font-family: inherit;
        }

        .btn-danger-confirm:hover {
          background: #dc2626;
        }

        .saved-build-card {
          display: flex;
          flex-direction: column;
          text-align: left;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 16px;
        }

        .saved-card-image {
          width: 100%;
          aspect-ratio: 16 / 9;
          border-radius: 12px;
          background: #3A3A42;
          margin-bottom: 16px;
          overflow: hidden;
        }

        .saved-card-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .saved-build-author-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 6px;
        }

        .saved-author-avatar-img {
          width: 20px;
          height: 20px;
          border-radius: 50%;
          object-fit: cover;
          flex-shrink: 0;
          border: 1px solid rgba(255, 255, 255, 0.2);
        }

        .saved-author-avatar-initial {
          width: 20px;
          height: 20px;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 10px;
          font-weight: 700;
          color: #ffffff;
          flex-shrink: 0;
          user-select: none;
        }

        .saved-build-author {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.6);
          margin-bottom: 0;
        }

        .saved-card-title {
          font-size: 20px;
          font-weight: 700;
          margin: 0 0 4px;
        }

        .saved-card-subtitle {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.4);
          margin: 0 0 8px;
        }

        .saved-card-footer {
          margin-top: auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-top: 8px;
        }

        .saved-card-price {
          font-size: 16px;
          font-weight: 700;
        }

        .saved-card-actions-row {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .unsave-btn {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.25);
          color: rgba(255, 255, 255, 0.7);
          padding: 6px 14px;
          border-radius: 999px;
          font-family: inherit;
          font-size: 12px;
          cursor: pointer;
        }

        .unsave-btn:hover {
          color: #FFFFFF;
          background: rgba(255, 255, 255, 0.08);
        }

        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.75);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          z-index: 10001;
        }

        .modal-card {
          width: 100%;
          max-width: 680px;
          max-height: 90vh;
          overflow-y: auto;
          background: #0B0714;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 20px;
          padding: 28px;
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.8);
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
          color: rgba(255, 255, 255, 0.4);
          margin: 0;
        }

        .modal-part-price {
          font-size: 14px;
          font-weight: 700;
          white-space: nowrap;
        }

        .modal-actions {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 12px;
        }

        @media (max-width: 800px) {
          .profile-view {
            padding: 40px 20px 64px;
          }
          .profile-layout {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};

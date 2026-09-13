import React, { useRef, useState, useEffect } from 'react';
import type { PageId } from '../models/NavigationModel';
import { MAX_AVATAR_BYTES, type useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { useSavedItemsViewModel } from '../viewmodels/useSavedItemsViewModel';
import type { useBuilderViewModel } from '../viewmodels/useBuilderViewModel';
import { useBuildsViewModel } from '../viewmodels/useBuildsViewModel';
import { MOCK_PRODUCTS } from '../models/ProductModel';
import type { CommunityBuild } from '../models/BuildModel';
import { fetchCommunityBuilds, getCachedCommunityBuilds } from '../models/BuildModel';
import { authViewStyles } from './components/AuthShared';
import bgImage from '../assets/main bg.png';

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
  const buildsVM = useBuildsViewModel();

  const initialFirstName = (authVM.user?.user_metadata?.first_name as string | undefined) ?? '';
  const initialLastName = (authVM.user?.user_metadata?.last_name as string | undefined) ?? '';
  const email = authVM.user?.email ?? '';

  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

  const [sendingResetCode, setSendingResetCode] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const avatarUrl = (authVM.user?.user_metadata?.avatar_url as string | undefined) ?? null;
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

  useEffect(() => {
    fetchCommunityBuilds().then(setCommunityBuilds);
  }, []);

  const savedCommunityBuilds = communityBuilds.filter((b) => savedItemsVM.savedBuildIds.has(b.id));
  const savedProducts = MOCK_PRODUCTS.filter((p) => savedItemsVM.savedProductIds.has(p.id));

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
              {buildsVM.builds.length === 0 ? (
                <p className="empty-state">
                  No saved builds yet. Put one together in the Builder and save it from there.
                </p>
              ) : (
                <div className="my-builds-grid">
                  {buildsVM.builds.map((build) => {
                    const partCount = Object.values(build.parts).filter(Boolean).length;
                    return (
                      <div key={build.id} className="my-build-card">
                        <h3 className="my-build-name">{build.name}</h3>
                        <p className="my-build-meta">
                          {partCount} part{partCount === 1 ? '' : 's'} · {formatBuildPrice(build.totalPrice)}
                        </p>
                        <p className="my-build-date">
                          Saved {new Date(build.createdAt).toLocaleDateString()}
                        </p>
                        <div className="my-build-actions">
                          <button type="button" className="btn btn-ghost" onClick={() => buildsVM.deleteBuild(build.id)}>
                            Delete
                          </button>
                          <button type="button" className="btn btn-primary" onClick={() => handleLoadIntoBuilder(build)}>
                            Load into Builder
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
              {savedCommunityBuilds.length === 0 ? (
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
                      <span className="saved-build-author">{build.author}</span>
                      <h3 className="saved-card-title">{build.title}</h3>
                      <p className="saved-card-subtitle">{build.parts[0]?.name}</p>
                      <div className="saved-card-footer">
                        <span className="saved-card-price">{formatBuildPrice(build.price)}</span>
                        <button
                          type="button"
                          className="unsave-btn"
                          onClick={() => savedItemsVM.toggleSavedBuild(build.id)}
                        >
                          Unsave
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'saved-products' && (
            <div className="tab-panel">
              {savedProducts.length === 0 ? (
                <p className="empty-state">
                  No saved products yet. Tap the bookmark on a product in Products to save it here.
                </p>
              ) : (
                <div className="saved-grid">
                  {savedProducts.map((product) => (
                    <div key={product.id} className="saved-build-card">
                      <div className="saved-card-image">
                        {product.imageUrl ? <img src={product.imageUrl} alt={product.name} /> : null}
                      </div>
                      <span className="saved-build-author">{product.category}</span>
                      <h3 className="saved-card-title">{product.name}</h3>
                      <div className="saved-card-footer">
                        <span className="saved-card-price">{formatProductPrice(product.price)}</span>
                        <button
                          type="button"
                          className="unsave-btn"
                          onClick={() => savedItemsVM.toggleSavedProduct(product.id)}
                        >
                          Unsave
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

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
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 20px;
        }

        .my-build-name {
          font-size: 18px;
          font-weight: 700;
          margin: 0 0 6px;
        }

        .my-build-meta {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.6);
          margin: 0 0 4px;
        }

        .my-build-date {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.4);
          margin: 0 0 16px;
        }

        .my-build-actions {
          display: flex;
          gap: 10px;
          margin-top: auto;
        }

        .my-build-actions .btn {
          flex: 1;
          padding: 10px 16px;
          font-size: 13px;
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

        .saved-build-author {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.6);
          margin-bottom: 6px;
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

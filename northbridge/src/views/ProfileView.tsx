import React, { useState } from 'react';
import type { PageId } from '../models/NavigationModel';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { useSavedItemsViewModel } from '../viewmodels/useSavedItemsViewModel';
import type { useBuilderViewModel } from '../viewmodels/useBuilderViewModel';
import { useBuildsViewModel } from '../viewmodels/useBuildsViewModel';
import { MOCK_PRODUCTS } from '../models/ProductModel';
import { INITIAL_COMMUNITY_BUILDS } from '../models/BuildModel';
import { PASSWORD_REQUIREMENTS, isValidPassword } from '../lib/authValidation';
import { PasswordInput } from './components/PasswordInput';
import { RequirementChecklist } from './components/RequirementChecklist';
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

  const [showPasswordPanel, setShowPasswordPanel] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

  const initials =
    `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase() ||
    email[0]?.toUpperCase() ||
    '?';
  const displayName = [firstName, lastName].filter(Boolean).join(' ') || email || 'Account';

  const savedItemsCount = savedItemsVM.savedProductIds.size + savedItemsVM.savedBuildIds.size;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMessage(null);
    setSavingProfile(true);
    const ok = await authVM.completeProfile(firstName.trim(), lastName.trim());
    setSavingProfile(false);
    setProfileMessage(ok ? 'Saved.' : (authVM.authError ?? 'Something went wrong. Try again.'));
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordMessage(null);

    if (!isValidPassword(newPassword)) {
      setPasswordError('New password does not meet all requirements below.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setPasswordSaving(true);
    // Supabase's updateUser({ password }) doesn't check the caller's current
    // password on its own - re-authenticate with it first so "Current
    // Password" in this form actually gates the change, not just a label.
    const verified = await authVM.logIn(email, currentPassword);
    if (!verified) {
      setPasswordSaving(false);
      setPasswordError('Current password is incorrect.');
      return;
    }
    const ok = await authVM.updatePassword(newPassword);
    setPasswordSaving(false);
    if (ok) {
      setPasswordMessage('Password updated.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowPasswordPanel(false);
    } else {
      setPasswordError(authVM.authError ?? 'Something went wrong. Try again.');
    }
  };

  const handleLoadIntoBuilder = (build: (typeof buildsVM.builds)[number]) => {
    builderVM.loadParts(build.parts, build.name);
    navigateTo('builder');
  };

  const savedCommunityBuilds = INITIAL_COMMUNITY_BUILDS.filter((b) => savedItemsVM.savedBuildIds.has(b.id));
  const savedProducts = MOCK_PRODUCTS.filter((p) => savedItemsVM.savedProductIds.has(p.id));

  return (
    <div className="profile-view">
      <section className="profile-head">
        <h1 className="page-title">Profile</h1>
        <p className="page-desc">Manage your account and the builds you've shared with the community.</p>
      </section>

      <div className="profile-layout">
        <aside className="profile-sidebar">
          <div className="profile-avatar">{initials}</div>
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
                    onClick={() => setShowPasswordPanel((v) => !v)}
                  >
                    Change Password
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                    {savingProfile ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>

              {showPasswordPanel && (
                <form className="account-card" onSubmit={handleSavePassword}>
                  <label className="auth-label" htmlFor="profile-current-password">Current Password</label>
                  <PasswordInput
                    id="profile-current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />

                  <label className="auth-label" htmlFor="profile-new-password">New Password</label>
                  <PasswordInput
                    id="profile-new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                  <RequirementChecklist value={newPassword} requirements={PASSWORD_REQUIREMENTS} />

                  <label className="auth-label" htmlFor="profile-confirm-new-password">Confirm New Password</label>
                  <PasswordInput
                    id="profile-confirm-new-password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    required
                  />

                  {passwordError && <p className="auth-error">{passwordError}</p>}
                  {passwordMessage && <p className="field-message">{passwordMessage}</p>}

                  <button type="submit" className="btn btn-primary" disabled={passwordSaving}>
                    {passwordSaving ? 'Saving...' : 'Save Changes'}
                  </button>
                </form>
              )}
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

        .profile-avatar {
          width: 88px;
          height: 88px;
          border-radius: 50%;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 28px;
          font-weight: 700;
          margin-bottom: 16px;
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

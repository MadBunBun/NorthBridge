import React from 'react';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import logo from '../../assets/logo.svg';
import { resolveStorageUrl } from '../../lib/storageService';

interface AdminSidebarProps {
  currentPage: PageId;
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
}

const ADMIN_NAV_ITEMS: { id: PageId; label: string }[] = [
  { id: 'admin-dashboard', label: 'Dashboard' },
  { id: 'admin-products', label: 'Products' },
  { id: 'admin-builder', label: 'Builder' },
  { id: 'admin-analytics', label: 'Report & Analytics' },
  { id: 'admin-designs', label: 'Banner & Designs' },
];

export const AdminSidebar: React.FC<AdminSidebarProps> = ({ currentPage, navigateTo, authVM }) => {
  const name =
    (authVM.user?.user_metadata?.first_name as string | undefined) ||
    authVM.user?.email?.split('@')[0] ||
    'Admin';
  const email = authVM.user?.email ?? '';
  const initial = name.charAt(0).toUpperCase();
  const avatarUrl = resolveStorageUrl(authVM.user?.user_metadata?.avatar_url as string | undefined);

  return (
    <aside className="admin-sidebar">
      <button type="button" className="admin-sidebar-brand" onClick={() => navigateTo('home')}>
        <img src={logo} alt="Logo" className="admin-sidebar-logo" />
        <div className="admin-sidebar-brand-text">
          <span className="admin-sidebar-brand-title">NorthBridge</span>
          <span className="admin-sidebar-brand-subtitle">Gilmore IT and Computer Peripheral Equipment Trading</span>
        </div>
      </button>

      <div className="admin-sidebar-user">
        <div
          className="admin-sidebar-avatar"
          style={avatarUrl ? { backgroundImage: `url(${avatarUrl})` } : undefined}
        >
          {!avatarUrl && initial}
        </div>
        <span className="admin-sidebar-user-name">{name}</span>
        <span className="admin-sidebar-user-email">{email}</span>
      </div>

      <nav className="admin-sidebar-nav">
        {ADMIN_NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`admin-sidebar-nav-item ${currentPage === item.id ? 'active' : ''}`}
            onClick={() => navigateTo(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <button type="button" className="admin-sidebar-logout" onClick={authVM.signOut}>
        <LogoutIcon />
        Logout
      </button>

      <style>{adminSidebarStyles}</style>
    </aside>
  );
};

const LogoutIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M16 17l5-5-5-5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M21 12H9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const adminSidebarStyles = `
  .admin-sidebar {
    width: 250px;
    flex-shrink: 0;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: #0a0510;
    border-right: 1px solid rgba(255, 255, 255, 0.08);
    padding: 24px 20px;
    box-sizing: border-box;
    color: #FFFFFF;
  }

  .admin-sidebar-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    background: none;
    border: none;
    padding: 0 0 24px;
    text-align: left;
    cursor: pointer;
    font-family: inherit;
  }

  .admin-sidebar-logo {
    height: 32px;
    width: auto;
    flex-shrink: 0;
  }

  .admin-sidebar-brand-text {
    display: flex;
    flex-direction: column;
    line-height: 1.3;
  }

  .admin-sidebar-brand-title {
    font-size: 15px;
    font-weight: 700;
    color: #FFFFFF;
  }

  .admin-sidebar-brand-subtitle {
    font-size: 10.5px;
    font-weight: 400;
    color: rgba(255, 255, 255, 0.5);
  }

  .admin-sidebar-user {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding: 12px 0 28px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    margin-bottom: 20px;
  }

  .admin-sidebar-avatar {
    width: 72px;
    height: 72px;
    border-radius: 50%;
    background: linear-gradient(135deg, #1200B7, #5E2B4F);
    background-size: cover;
    background-position: center;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 28px;
    font-weight: 700;
    margin-bottom: 12px;
  }

  .admin-sidebar-user-name {
    font-size: 16px;
    font-weight: 700;
  }

  .admin-sidebar-user-email {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.5);
    margin-top: 2px;
    word-break: break-all;
  }

  .admin-sidebar-nav {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .admin-sidebar-nav-item {
    text-align: left;
    background: transparent;
    border: none;
    color: rgba(255, 255, 255, 0.7);
    padding: 12px 16px;
    border-radius: 10px;
    font-family: inherit;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
  }

  .admin-sidebar-nav-item:hover {
    color: #FFFFFF;
    background: rgba(255, 255, 255, 0.06);
  }

  .admin-sidebar-nav-item.active {
    color: #FFFFFF;
    background: linear-gradient(135deg, #1200B7, #5E2B4F);
  }

  .admin-sidebar-logout {
    margin-top: auto;
    display: flex;
    align-items: center;
    gap: 8px;
    background: transparent;
    border: none;
    color: rgba(255, 255, 255, 0.6);
    padding: 12px 16px;
    font-family: inherit;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
  }

  .admin-sidebar-logout:hover {
    color: #FFFFFF;
  }
`;

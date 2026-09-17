import React from 'react';
import type { PageId, NavigationItem } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import logo from '../../assets/logo.svg';
import { resolveStorageUrl } from '../../lib/storageService';
interface TopbarProps {
  currentPage: PageId;
  navigateTo: (page: PageId) => void;
  navigationItems: NavigationItem[];
  authVM: ReturnType<typeof useAuthViewModel>;
}

export const Topbar: React.FC<TopbarProps> = ({
  currentPage,
  navigateTo,
  navigationItems,
  authVM,
}) => {
  const firstName =
    (authVM.user?.user_metadata?.first_name as string | undefined) ||
    authVM.user?.email?.split('@')[0] ||
    'Account';
  const lastName = (authVM.user?.user_metadata?.last_name as string | undefined) ?? '';
  const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase() || '?';
  const avatarUrl = resolveStorageUrl(authVM.user?.user_metadata?.avatar_url as string | undefined);

  return (
    <>
      <header className="topbar">
        <div className="topbar-pill">
          <div className="topbar-brand" onClick={() => navigateTo('home')}>
            <span className="brand-icon">
             <img src={logo} alt="Logo" className="logo" />
            </span>
            <div className="brand-text">
              <span className="brand-title">NorthBridge</span>
              <span className="brand-subtitle">Gilmore IT and Computer Peripheral Equipment Trading</span>
            </div>
          </div>

          <nav className="topbar-nav">
            {navigationItems.map((item) => (
              <button
                key={item.id}
                className={`nav-item ${currentPage === item.id ? 'active' : ''}`}
                onClick={() => navigateTo(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {authVM.isLoggedIn ? (
            <div className="topbar-account">
              <button
                type="button"
                className="account-link"
                onClick={() => navigateTo('profile')}
                aria-label="Open your profile"
              >
                <span
                  className="account-avatar"
                  style={avatarUrl ? { backgroundImage: `url(${avatarUrl})` } : undefined}
                >
                  {!avatarUrl && initials}
                </span>
                <span className="account-name">{firstName}</span>
              </button>
              {authVM.isAdmin && (
                <button className="admin-link" onClick={() => navigateTo('admin-dashboard')}>Admin</button>
              )}
              <button className="logout-btn" onClick={authVM.signOut}>Log out</button>
            </div>
          ) : currentPage === 'signup' ? (
            <button className="topbar-cta" onClick={() => navigateTo('login')}>Log in</button>
          ) : (
            <button className="topbar-cta" onClick={() => navigateTo('signup')}>Sign up</button>
          )}
        </div>
      </header>

      <style>{`
        .topbar {
          position: sticky;
          top: 0;
          z-index: 1000;
          width: 100%;
          display: flex;
          justify-content: center;
          padding: 16px 24px 0;
          box-sizing: border-box;
        }

        .topbar-pill {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 24px;
          padding: 18px 16px 18px 28px;
          border-radius: 999px;
          background: rgba(10, 6, 20, 0.55);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          border: 1px solid rgba(255, 255, 255, 0.08);
          box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
        }

        .topbar-brand {
          display: flex;
          align-items: center;
          gap: 14px;
          cursor: pointer;
          user-select: none;
          flex-shrink: 0;
        }

        .brand-icon {
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .brand-icon img {
          height: 44px;
          width: auto;
        }

        .brand-text {
          display: flex;
          flex-direction: column;
          line-height: 1.3;
        }

        .brand-title {
          font-size: 18px;
          font-weight: 700;
          color: #FFFFFF;
        }

        .brand-subtitle {
          font-size: 12.5px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.55);
          white-space: nowrap;
        }

        .topbar-nav {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-wrap: wrap;
        }

        .nav-item {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.75);
          padding: 11px 22px;
          border-radius: 999px;
          font-family: inherit;
          font-size: 16px;
          font-weight: 500;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.2s ease, color 0.2s ease;
        }

        .nav-item:hover {
          color: #FFFFFF;
          background: rgba(255, 255, 255, 0.06);
        }

        .nav-item.active {
          color: #FFFFFF;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          box-shadow: 0 0 20px rgba(18, 0, 183, 0.4);
        }

        .topbar-cta {
          flex-shrink: 0;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #FFFFFF;
          border: none;
          padding: 14px 34px;
          border-radius: 999px;
          font-family: inherit;
          font-size: 16px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: opacity 0.2s ease;
        }

        .topbar-cta:hover {
          opacity: 0.88;
        }

        .topbar-account {
          flex-shrink: 0;
          display: flex;
          align-items: center;
          gap: 14px;
        }

        .account-link {
          display: flex;
          align-items: center;
          gap: 10px;
          background: transparent;
          border: none;
          padding: 4px 8px 4px 4px;
          border-radius: 999px;
          cursor: pointer;
          transition: background 0.2s ease;
        }

        .account-link:hover {
          background: rgba(255, 255, 255, 0.06);
        }

        .account-avatar {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          background-size: cover;
          background-position: center;
          color: #FFFFFF;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 11px;
          font-weight: 700;
          flex-shrink: 0;
        }

        .account-name {
          font-size: 14px;
          font-weight: 600;
          color: #FFFFFF;
          white-space: nowrap;
        }

        .logout-btn {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: rgba(255, 255, 255, 0.75);
          padding: 10px 20px;
          border-radius: 999px;
          font-family: inherit;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.2s ease, color 0.2s ease;
        }

        .logout-btn:hover {
          color: #FFFFFF;
          background: rgba(255, 255, 255, 0.06);
        }

        .admin-link {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #6FB8FF;
          padding: 10px 20px;
          border-radius: 999px;
          font-family: inherit;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.2s ease;
        }

        .admin-link:hover {
          background: rgba(111, 184, 255, 0.12);
        }

        @media (max-width: 960px) {
          .brand-subtitle {
            display: none;
          }
          .topbar-pill {
            flex-wrap: wrap;
            border-radius: 24px;
            justify-content: center;
          }
          .topbar-nav {
            justify-content: center;
          }
        }
      `}</style>
    </>
  );
};

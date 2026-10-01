import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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

// Horizontal padding of .topbar in desktop mode (24px left + 24px right)
const TOPBAR_SIDE_PADDING = 48;

export const Topbar: React.FC<TopbarProps> = ({
  currentPage,
  navigateTo,
  navigationItems,
  authVM,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false); // true = hamburger mode
  const headerRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const requiredWidth = useRef(0); // width the full desktop bar needs

  const firstName =
    (authVM.user?.user_metadata?.first_name as string | undefined) ||
    authVM.user?.email?.split('@')[0] ||
    'Account';
  const lastName = (authVM.user?.user_metadata?.last_name as string | undefined) ?? '';
  const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase() || '?';
  const avatarUrl = resolveStorageUrl(authVM.user?.user_metadata?.avatar_url as string | undefined);

  // Navigate and close the mobile menu
  const go = (page: PageId) => {
    setMenuOpen(false);
    navigateTo(page);
  };

  // Decide between desktop bar and hamburger mode
  const measure = useCallback(() => {
    const pill = pillRef.current;
    const header = headerRef.current;
    if (!pill || !header) return;

    if (!collapsed) {
      // Desktop mode: if the content no longer fits on one row, collapse
      if (pill.scrollWidth > pill.clientWidth + 1) {
        requiredWidth.current = pill.scrollWidth + 16; // small safety buffer
        setCollapsed(true);
      }
    } else {
      // Hamburger mode: go back once there is enough room for one row
      const available = header.clientWidth - TOPBAR_SIDE_PADDING;
      if (available >= requiredWidth.current) {
        setCollapsed(false);
      }
    }
  }, [collapsed]);

  // When the content changes (login state, nav items...), re-measure from scratch
  useLayoutEffect(() => {
    requiredWidth.current = 0;
    setCollapsed(false);
  }, [authVM.isLoggedIn, authVM.isAdmin, navigationItems.length, currentPage === 'signup', firstName]);

  // Measure on mount, on every mode change, and whenever the window resizes
  useLayoutEffect(() => {
    measure();
  }, [measure, authVM.isLoggedIn, authVM.isAdmin, navigationItems.length, currentPage, firstName]);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(header);
    // Fonts can change text widths after load
    document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [measure]);

  // Close the menu when leaving hamburger mode
  useEffect(() => {
    if (!collapsed) setMenuOpen(false);
  }, [collapsed]);

  // Close the menu with Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <>
      <header ref={headerRef} className={`topbar ${collapsed ? 'collapsed' : ''}`}>
        <div ref={pillRef} className="topbar-pill">
          <div className="topbar-brand" onClick={() => go('home')}>
            <span className="brand-icon">
              <img src={logo} alt="Logo" className="logo" />
            </span>
            <div className="brand-text">
              <span className="brand-title">NorthBridge</span>
              <span className="brand-subtitle">Gilmore IT and Computer Peripheral Equipment Trading</span>
            </div>
          </div>

          {/* Hamburger button (only visible in hamburger mode) */}
          <button
            type="button"
            className={`menu-toggle ${menuOpen ? 'open' : ''}`}
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="topbar-collapse"
          >
            <span className="menu-bar" />
            <span className="menu-bar" />
            <span className="menu-bar" />
          </button>

          {/* Desktop: transparent wrapper. Hamburger mode: becomes the dropdown list. */}
          <div id="topbar-collapse" className={`topbar-collapse ${menuOpen ? 'open' : ''}`}>
            <nav className="topbar-nav">
              {navigationItems.map((item) => (
                <button
                  key={item.id}
                  className={`nav-item ${currentPage === item.id ? 'active' : ''}`}
                  onClick={() => go(item.id)}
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
                  onClick={() => go('profile')}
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
                  <button className="admin-link" onClick={() => go('admin-dashboard')}>Admin</button>
                )}
                <button
                  className="logout-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    authVM.signOut();
                  }}
                >
                  Log out
                </button>
              </div>
            ) : currentPage === 'signup' ? (
              <button className="topbar-cta" onClick={() => go('login')}>Log in</button>
            ) : (
              <button className="topbar-cta" onClick={() => go('signup')}>Sign up</button>
            )}
          </div>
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
          position: relative;
          width: 100%;
          display: flex;
          flex-wrap: nowrap;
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

        /* Desktop: wrapper doesn't affect layout */
        .topbar-collapse {
          display: contents;
        }

        .menu-toggle {
          display: none;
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
          flex-wrap: nowrap;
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

        /* responsive topbarr */
        .topbar.collapsed {
          padding: 12px 12px 0;
        }

        .topbar.collapsed .topbar-pill {
          gap: 12px;
          padding: 10px 12px 10px 16px;
          border-radius: 28px;
        }

        .topbar.collapsed .topbar-brand {
          gap: 10px;
          min-width: 0;
          flex: 1;
        }

        .topbar.collapsed .brand-icon img {
          height: 36px;
        }

        .topbar.collapsed .brand-text {
          min-width: 0;
        }

        .topbar.collapsed .brand-title {
          font-size: 16px;
        }

        .topbar.collapsed .brand-subtitle {
          font-size: 10.5px;
          white-space: normal;
        }

        /* Hamburger button */
        .topbar.collapsed .menu-toggle {
          flex-shrink: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 5px;
          width: 44px;
          height: 44px;
          padding: 0;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.12);
          cursor: pointer;
        }

        .menu-bar {
          display: block;
          width: 18px;
          height: 2px;
          border-radius: 2px;
          background: #FFFFFF;
          transition: transform 0.2s ease, opacity 0.2s ease;
        }

        .menu-toggle.open .menu-bar:nth-child(1) {
          transform: translateY(7px) rotate(45deg);
        }
        .menu-toggle.open .menu-bar:nth-child(2) {
          opacity: 0;
        }
        .menu-toggle.open .menu-bar:nth-child(3) {
          transform: translateY(-7px) rotate(-45deg);
        }

        /* Dropdown list */
        .topbar.collapsed .topbar-collapse {
          display: none;
          position: absolute;
          top: calc(100% + 10px);
          left: 0;
          right: 0;
          flex-direction: column;
          align-items: stretch;
          gap: 16px;
          padding: 16px;
          border-radius: 24px;
          background: rgba(10, 6, 20, 0.92);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          border: 1px solid rgba(255, 255, 255, 0.08);
          box-shadow: 0 8px 32px rgba(0, 0, 0, 0.45);
        }

        .topbar.collapsed .topbar-collapse.open {
          display: flex;
        }

        .topbar.collapsed .topbar-nav {
          flex-direction: column;
          align-items: stretch;
          gap: 4px;
        }

        .topbar.collapsed .nav-item {
          text-align: left;
          padding: 14px 18px;
          border-radius: 16px;
        }

        .topbar.collapsed .topbar-account {
          flex-direction: column;
          align-items: stretch;
          gap: 10px;
          padding-top: 16px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }

        .topbar.collapsed .account-link {
          padding: 6px 8px;
        }

        .topbar.collapsed .logout-btn,
        .topbar.collapsed .admin-link,
        .topbar.collapsed .topbar-cta {
          width: 100%;
          padding: 14px 20px;
          text-align: center;
        }
      `}</style>
    </>
  );
};
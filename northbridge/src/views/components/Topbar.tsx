import React from 'react';
import type { PageId, NavigationItem } from '../../models/NavigationModel';

interface TopbarProps {
  currentPage: PageId;
  navigateTo: (page: PageId) => void;
  navigationItems: NavigationItem[];
}

export const Topbar: React.FC<TopbarProps> = ({
  currentPage,
  navigateTo,
  navigationItems,
}) => {
  return (
    <header className="topbar">
      <div className="topbar-logo" onClick={() => navigateTo('home')}>
        <span className="logo-icon">🌉</span>
        <span className="logo-text">NORTH<span className="accent-text">BRIDGE</span></span>
      </div>
      <nav className="topbar-nav">
        {navigationItems.map((item) => (
          <button
            key={item.id}
            className={`nav-item ${currentPage === item.id ? 'active' : ''}`}
            onClick={() => navigateTo(item.id)}
          >
            <span className="nav-icon">{item.icon}</span>
            <span className="nav-label">{item.label}</span>
          </button>
        ))}
      </nav>
      <div className="topbar-status">
        <span className="status-indicator"></span>
        <span className="status-text">System Active</span>
      </div>
    </header>
  );
};

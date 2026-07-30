import React from 'react';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { AdminSidebar } from './AdminSidebar';

interface AdminLayoutProps {
  title: string;
  subtitle?: string;
  currentPage: PageId;
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
  children?: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  title,
  subtitle,
  currentPage,
  navigateTo,
  authVM,
  children
}) => {
  return (
    <div className="admin-layout">
      <AdminSidebar currentPage={currentPage} navigateTo={navigateTo} authVM={authVM} />

      <div className="admin-main">
        <header className="admin-header">
          <h1 className="admin-header-title">{title}</h1>
          {subtitle && <p className="admin-header-subtitle">{subtitle}</p>}
        </header>

        <div className="admin-body">{children}</div>
      </div>

      <style>{adminSharedStyles}</style>
    </div>
  );
};

export const adminSharedStyles = `
  .admin-layout {
    display: flex;
    min-height: 100vh;
    width: 100%;
    color: #FFFFFF;
    background: #0B0714;
  }

  .admin-main {
    flex: 1;
    min-width: 0;
    padding: 32px 40px 64px;
    box-sizing: border-box;
  }

  .admin-header {
    background: linear-gradient(135deg, rgba(18, 0, 183, 0.35), rgba(94, 43, 79, 0.35));
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 20px;
    padding: 28px 32px;
    margin-bottom: 28px;
  }

  .admin-header-title {
    font-size: 28px;
    font-weight: 700;
    margin: 0 0 6px;
  }

  .admin-header-subtitle {
    font-size: 13px;
    font-weight: 400;
    color: rgba(255, 255, 255, 0.6);
    margin: 0;
  }

  .admin-body {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .admin-card-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 20px;
  }

  .admin-link-card {
    display: block;
    text-align: left;
    background: linear-gradient(135deg, rgba(18, 0, 183, 0.15), rgba(94, 43, 79, 0.15));
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 16px;
    padding: 24px;
    cursor: pointer;
    color: #FFFFFF;
    font-family: inherit;
  }

  .admin-link-card:hover {
    border-color: rgba(255, 255, 255, 0.3);
  }

  .admin-link-card-title {
    font-size: 20px;
    font-weight: 700;
    margin: 0 0 8px;
  }

  .admin-link-card-desc {
    font-size: 13px;
    font-weight: 400;
    color: rgba(255, 255, 255, 0.5);
    margin: 0;
  }

  .admin-stat-card {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 16px;
    padding: 20px 24px;
  }

  .admin-stat-label {
    font-size: 12px;
    font-weight: 500;
    color: rgba(255, 255, 255, 0.5);
    margin: 0 0 12px;
  }

  .admin-stat-value {
    font-size: 26px;
    font-weight: 700;
    margin: 0 0 6px;
  }

  .admin-stat-sub {
    font-size: 12px;
    font-weight: 400;
    color: rgba(255, 255, 255, 0.4);
    margin: 0;
  }

  .admin-panel-placeholder {
    min-height: 160px;
    background: rgba(255, 255, 255, 0.02);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 16px;
  }

  .admin-placeholder {
    border: 1px dashed rgba(255, 255, 255, 0.2);
    border-radius: 16px;
    padding: 48px 24px;
    text-align: center;
    color: rgba(255, 255, 255, 0.5);
    font-size: 14px;
  }

  @media (max-width: 900px) {
    .admin-layout {
      flex-direction: column;
    }
    .admin-sidebar {
      width: 100%;
      min-height: auto;
    }
    .admin-main {
      padding: 24px 20px 48px;
    }
  }
`;

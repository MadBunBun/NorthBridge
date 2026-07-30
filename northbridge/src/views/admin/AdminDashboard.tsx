import React, { useMemo } from 'react';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { MOCK_PRODUCTS } from '../../models/ProductModel';
import { AdminLayout } from './AdminShared';

interface AdminDashboardProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
}

const formatPeso = (value: number): string => `₱${Math.round(value).toLocaleString('en-US')}`;

const TODAY = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ navigateTo, authVM }) => {
  const stats = useMemo(() => {
    const categories = new Set(MOCK_PRODUCTS.map((p) => p.category));
    const catalogValue = MOCK_PRODUCTS.reduce((sum, p) => sum + p.price, 0);
    return {
      catalogValue,
      totalProducts: MOCK_PRODUCTS.length,
      categoryCount: categories.size
    };
  }, []);

  return (
    <AdminLayout title="Admin Dashboard" subtitle={TODAY} currentPage="admin-dashboard" navigateTo={navigateTo} authVM={authVM}>
      <div className="admin-card-grid">
        <div className="admin-stat-card">
          <p className="admin-stat-label">Catalog Value</p>
          <p className="admin-stat-value">{formatPeso(stats.catalogValue)}</p>
          <p className="admin-stat-sub">at current stock</p>
        </div>
        <div className="admin-stat-card">
          <p className="admin-stat-label">Total Products</p>
          <p className="admin-stat-value">{stats.totalProducts}</p>
          <p className="admin-stat-sub">{stats.categoryCount} categories</p>
        </div>
        <div className="admin-stat-card">
          <p className="admin-stat-label">Unit in Stock</p>
          <p className="admin-stat-value">—</p>
          <p className="admin-stat-sub">stock tracking not set up yet</p>
        </div>
        <div className="admin-stat-card">
          <p className="admin-stat-label">Low stock</p>
          <p className="admin-stat-value">—</p>
          <p className="admin-stat-sub">stock tracking not set up yet</p>
        </div>
      </div>

      <div className="admin-card-grid">
        <div className="admin-panel-placeholder" />
        <div className="admin-panel-placeholder" />
      </div>
    </AdminLayout>
  );
};

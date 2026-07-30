import React from 'react';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { AdminLayout } from './AdminShared';

interface AdminProductsProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
}

export const AdminProducts: React.FC<AdminProductsProps> = ({ navigateTo, authVM }) => {
  return (
    <AdminLayout
      title="Products"
      subtitle="Add, edit, and remove items in the product catalog."
      currentPage="admin-products"
      navigateTo={navigateTo}
      authVM={authVM}
    >
      <div className="admin-placeholder">Product management tools will live here.</div>
    </AdminLayout>
  );
};

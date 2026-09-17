import React from 'react';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { AdminLayout } from './AdminShared';

interface AdminBuilderProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
}

export const AdminBuilder: React.FC<AdminBuilderProps> = ({ navigateTo, authVM }) => {
  return (
    <AdminLayout
      title="Builder"
      subtitle="Manage the PC Builder tool."
      currentPage="admin-builder"
      navigateTo={navigateTo}
      authVM={authVM}
    >
      <div className="admin-placeholder">Builder management tools will live here.</div>
    </AdminLayout>
  );
};

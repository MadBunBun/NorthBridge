import React from 'react';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { AdminLayout } from './AdminShared';

interface AdminAnalyticsProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
}

export const AdminAnalytics: React.FC<AdminAnalyticsProps> = ({ navigateTo, authVM }) => {
  return (
    <AdminLayout
      title="Report & Analytics"
      subtitle="Site metrics and activity at a glance."
      currentPage="admin-analytics"
      navigateTo={navigateTo}
      authVM={authVM}
    >
      <div className="admin-placeholder">Reports and analytics will live here.</div>
    </AdminLayout>
  );
};

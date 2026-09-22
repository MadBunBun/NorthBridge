import React from 'react';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { AdminBuilderFilterEditor } from './AdminBuilderFilterEditor';

interface AdminBuilderProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
}

export const AdminBuilder: React.FC<AdminBuilderProps> = ({ navigateTo, authVM }) => {
  return <AdminBuilderFilterEditor navigateTo={navigateTo} authVM={authVM} />;
};


import { useState } from 'react';
import { NAVIGATION_ITEMS } from '../models/NavigationModel';
import type { PageId } from '../models/NavigationModel';

export function useNavigationViewModel() {
  const [currentPage, setCurrentPage] = useState<PageId>(() => {
    const saved = localStorage.getItem('northbridge_current_page');
    return (saved as PageId) || 'home';
  });

  const navigateTo = (page: PageId) => {
    setCurrentPage(page);
    localStorage.setItem('northbridge_current_page', page);
  };

  return {
    currentPage,
    navigateTo,
    navigationItems: NAVIGATION_ITEMS
  };
}

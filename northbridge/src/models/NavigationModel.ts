export type PageId = 'home' | 'builder' | 'products' | 'calculator' | 'builds';

export interface NavigationItem {
  id: PageId;
  label: string;
  icon: string;
}

export const NAVIGATION_ITEMS: NavigationItem[] = [
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'builder', label: 'Builder', icon: '🛠️' },
  { id: 'products', label: 'Products', icon: '📦' },
  { id: 'calculator', label: 'P&B Calculator', icon: '🧮' },
  { id: 'builds', label: 'Builds', icon: '💻' }
];

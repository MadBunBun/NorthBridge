export type PageId =
  | 'home'
  | 'builder'
  | 'products'
  | 'calculator'
  | 'comparison'
  | 'builds'
  | 'profile'
  | 'login'
  | 'signup'
  | 'forgot-password'
  | 'verify-otp'
  | 'complete-profile'
  | 'admin-dashboard'
  | 'admin-products'
  | 'admin-builder'
  | 'admin-analytics'
  | 'admin-designs';

export interface NavigationItem {
  id: PageId;
  label: string;
  icon: string;
}

export const NAVIGATION_ITEMS: NavigationItem[] = [
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'builder', label: 'Builder', icon: '🛠️' },
  { id: 'calculator', label: 'Calculator', icon: '🧮' },
  { id: 'comparison', label: 'Comparison', icon: '⚖️' },
  { id: 'products', label: 'Products', icon: '📦' },
  { id: 'builds', label: 'Community', icon: '💻' }
];
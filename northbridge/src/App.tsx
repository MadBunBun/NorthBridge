import { useEffect, useState } from 'react';
import { useNavigationViewModel } from './viewmodels/useNavigationViewModel';
import { useBuilderViewModel } from './viewmodels/useBuilderViewModel';
import { useAuthViewModel } from './viewmodels/useAuthViewModel';
import { useSavedItemsViewModel } from './viewmodels/useSavedItemsViewModel';
import type { BuildReceiptData } from './models/BuildModel';
import { decodeReceiptData } from './models/BuildModel';
import { getQrReceipt } from './lib/receiptService';
import { ReceiptView } from './views/ReceiptView';
import { Topbar } from './views/components/Topbar';
import { Footer } from './views/components/Footer';
import { HomeView } from './views/HomeView';
import { ProductsView } from './views/ProductsView';
import { BuilderView } from './views/BuilderView';
import { CalculatorView } from './views/CalculatorView';
import { ComparisonView } from './views/ComparisonView';
import { BuildsView } from './views/BuildsView';
import { LoginView } from './views/LoginView';
import { SignupView } from './views/SignupView';
import { ForgotPasswordView } from './views/ForgotPasswordView';
import { VerifyOtpView } from './views/VerifyOtpView';
import { CompleteProfileView } from './views/CompleteProfileView';
import { ProfileView } from './views/ProfileView';
import { AdminDashboard } from './views/admin/AdminDashboard';
import { AdminProducts } from './views/admin/AdminProducts';
import { AdminBuilder } from './views/admin/AdminBuilder';
import { AdminAnalytics } from './views/admin/AdminAnalytics';
import { AdminDesigns } from './views/admin/AdminDesigns';

// Pages a logged-out user reaches specifically to become logged in. Once
// isLoggedIn flips true while sitting on one of these, bounce onward -
// this is what catches the Google OAuth redirect-back case, since that
// flow leaves and re-enters the page with no submit handler to navigate
// from. 'verify-otp' is deliberately excluded so the recovery flow's
// reveal-password-fields-in-place step (which also produces a session)
// isn't yanked away from under the user.
const AUTH_ENTRY_PAGES = ['login', 'signup', 'forgot-password'] as const;

function App() {
  const navigationVM = useNavigationViewModel();
  const authVM = useAuthViewModel();
  const savedItemsVM = useSavedItemsViewModel(authVM.user?.id);

  // We initialize the builder view model here so that both products and builder can share it
  // (e.g. adding a product from catalog directly updates the current build)
  const builderVM = useBuilderViewModel(() => {
    // Optional callback when build is saved
    // Could reload saved builds if needed
  });

  const [scannedReceipt, setScannedReceipt] = useState<BuildReceiptData | null>(null);

  // Check URL query parameters for mobile QR scan (?receipt=...)
  useEffect(() => {
    let isCancelled = false;
    const checkReceiptUrl = async () => {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const receiptParam = searchParams.get('receipt');
        if (!receiptParam) return;

        // 1. Try decoding legacy base64 encoded receipt
        const decoded = decodeReceiptData(receiptParam);
        if (decoded) {
          if (!isCancelled) setScannedReceipt(decoded);
          return;
        }

        // 2. Fetch receipt from database / cache by receipt number (e.g. NB-2026-X8Y1-4921)
        const record = await getQrReceipt(receiptParam);
        if (record && !isCancelled) {
          setScannedReceipt({
            receiptNumber: record.receiptNumber,
            date: new Date(record.createdAt).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }),
            customerName: record.customerName,
            customerEmail: record.customerEmail || undefined,
            useCase: record.useCase,
            items: record.items,
            totalPrice: record.totalPrice,
          });
        }
      } catch (err) {
        console.warn('Failed to parse receipt from URL:', err);
      }
    };

    checkReceiptUrl();
    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!authVM.isLoggedIn) return;
    if (!(AUTH_ENTRY_PAGES as readonly string[]).includes(navigationVM.currentPage)) return;
    // Wait for the profiles.role fetch to resolve before deciding where to
    // land - otherwise an admin would briefly read as isAdmin=false and get
    // sent to 'home' before role finishes loading, with no second chance to
    // correct it (this effect only fires while sitting on an entry page).
    if (authVM.roleLoading) return;

    // Email/password signup already collects a name up front (see
    // SignupView), so a missing first_name here means the session came
    // from Google OAuth skipping our form entirely - send those users to
    // fill it in (and optionally set a password) before landing on home.
    const hasName = !!authVM.user?.user_metadata?.first_name;
    if (!hasName) {
      navigationVM.navigateTo('complete-profile');
      return;
    }
    navigationVM.navigateTo(authVM.isAdmin ? 'admin-dashboard' : 'home');
  }, [authVM.isLoggedIn, authVM.user, authVM.isAdmin, authVM.roleLoading]);

  const renderActiveView = () => {
    switch (navigationVM.currentPage) {
      case 'home':
        return <HomeView navigateTo={navigationVM.navigateTo} />;
      case 'builder':
        return (
          <BuilderView
            builderVM={builderVM}
            authVM={authVM}
            navigateTo={navigationVM.navigateTo}
            savedItemsVM={savedItemsVM}
          />
        );
      case 'products':
        return (
          <ProductsView
            onSelectProduct={builderVM.selectPart}
            authVM={authVM}
            navigateTo={navigationVM.navigateTo}
            savedItemsVM={savedItemsVM}
          />
        );
      case 'calculator':
        return <CalculatorView authVM={authVM} navigateTo={navigationVM.navigateTo} />;
      case 'comparison':
        return (
          <ComparisonView
            onSelectProduct={builderVM.selectPart}
            navigateTo={navigationVM.navigateTo}
            authVM={authVM}
          />
        );
      case 'builds':
        return (
          <BuildsView
            navigateTo={navigationVM.navigateTo}
            onRefreshBuilderState={builderVM.clearBuild}
            authVM={authVM}
            savedItemsVM={savedItemsVM}
            builderVM={builderVM}
          />
        );
      case 'login':
        return <LoginView authVM={authVM} navigateTo={navigationVM.navigateTo} />;
      case 'signup':
        return <SignupView authVM={authVM} navigateTo={navigationVM.navigateTo} />;
      case 'forgot-password':
        return <ForgotPasswordView authVM={authVM} navigateTo={navigationVM.navigateTo} />;
      case 'verify-otp':
        return <VerifyOtpView authVM={authVM} navigateTo={navigationVM.navigateTo} />;
      case 'complete-profile':
        return <CompleteProfileView authVM={authVM} navigateTo={navigationVM.navigateTo} />;
      case 'profile':
        return authVM.isLoggedIn
          ? (
            <ProfileView
              authVM={authVM}
              navigateTo={navigationVM.navigateTo}
              savedItemsVM={savedItemsVM}
              builderVM={builderVM}
            />
          )
          : <LoginView authVM={authVM} navigateTo={navigationVM.navigateTo} />;
      case 'admin-dashboard':
        return authVM.isAdmin
          ? <AdminDashboard navigateTo={navigationVM.navigateTo} authVM={authVM} />
          : <HomeView navigateTo={navigationVM.navigateTo} />;
      case 'admin-products':
        return authVM.isAdmin
          ? <AdminProducts navigateTo={navigationVM.navigateTo} authVM={authVM} />
          : <HomeView navigateTo={navigationVM.navigateTo} />;
      case 'admin-builder':
        return authVM.isAdmin
          ? <AdminBuilder navigateTo={navigationVM.navigateTo} authVM={authVM} />
          : <HomeView navigateTo={navigationVM.navigateTo} />;
      case 'admin-analytics':
        return authVM.isAdmin
          ? <AdminAnalytics navigateTo={navigationVM.navigateTo} authVM={authVM} />
          : <HomeView navigateTo={navigationVM.navigateTo} />;
      case 'admin-designs':
        return authVM.isAdmin
          ? <AdminDesigns navigateTo={navigationVM.navigateTo} authVM={authVM} />
          : <HomeView navigateTo={navigationVM.navigateTo} />;
      default:
        return <HomeView navigateTo={navigationVM.navigateTo} />;
    }
  };

  // Only hide the Topbar when an admin page is actually being rendered, not
  // just whenever currentPage happens to say 'admin-*' - the admin-* cases
  // in renderActiveView() fall back to HomeView when isAdmin is false (e.g.
  // right after logging out while sitting on an admin page), and the Topbar
  // needs to reappear to match whatever's actually on screen.
  const isAdminRoute = navigationVM.currentPage.startsWith('admin-') && authVM.isAdmin;

  return (
    <div className="app-container">
      {scannedReceipt ? (
        <ReceiptView
          receiptData={scannedReceipt}
          authVM={authVM}
          onClose={() => {
            setScannedReceipt(null);
            const url = new URL(window.location.href);
            url.searchParams.delete('receipt');
            window.history.replaceState({}, document.title, url.pathname);
          }}
        />
      ) : (
        <>
          {!isAdminRoute && (
            <Topbar
              currentPage={navigationVM.currentPage}
              navigateTo={navigationVM.navigateTo}
              navigationItems={navigationVM.navigationItems}
              authVM={authVM}
            />
          )}
          <main className="main-content">
            {renderActiveView()}
          </main>
          {!isAdminRoute && <Footer navigateTo={navigationVM.navigateTo} />}
        </>
      )}

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');

        :root {
          --bg-primary: #0a0b0d;
          --text-primary: #f3f4f6;
          --border: #2e323d;
          --accent: #aa3bff;
          --sans: 'Outfit', system-ui, -apple-system, sans-serif;
        }

        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }

        html, body, #root {
          margin: 0;
          padding: 0;
          width: 100%;
          height: 100%;
        }

        body {
          background-color: var(--bg-primary);
          color: var(--text-primary);
          font-family: var(--sans);
          min-height: 100vh;
          -webkit-font-smoothing: antialiased;
          overflow-x: hidden;
        }

        ::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        }
        ::-webkit-scrollbar-track {
          background: var(--bg-primary);
        }
        ::-webkit-scrollbar-thumb {
          background: var(--border);
          border-radius: 4px;
        }
        ::-webkit-scrollbar-thumb:hover {
          background: var(--accent);
        }

        #root {
          display: flex;
          flex-direction: column;
          min-height: 100vh;
        }

        h1, h2, h3, h4, h5, h6 {
          font-weight: 600;
          letter-spacing: -0.02em;
          color: var(--text-primary);
        }

        .app-container {
          display: flex;
          flex-direction: column;
          min-height: 100vh;
        }

        .main-content {
          flex: 1;
          width: 100%;
        }

        @media print {
          @page {
            size: portrait;
            margin: 6mm 10mm;
          }

          html, body, #root, .app-container {
            background: #ffffff !important;
            color: #000000 !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
          }

          /* Hide all general webpage chrome */
          .topbar,
          .site-footer,
          .builder-layout,
          .hero,
          .features,
          .how-it-works,
          .products-head,
          .products-hero-image,
          .category-row,
          .toolbar-row,
          .products-grid,
          .receipt-no-print,
          .modal-top-bar,
          .validity-callout-banner,
          .redeem-instore-banner,
          .receipt-top-bar,
          .receipt-validity-banner,
          .admin-action-bar {
            display: none !important;
          }

          .completion-modal-backdrop,
          .receipt-modal-backdrop {
            position: static !important;
            background: transparent !important;
            backdrop-filter: none !important;
            padding: 0 !important;
            margin: 0 !important;
            overflow: visible !important;
            display: block !important;
          }

          .completion-modal-card,
          .receipt-modal-container {
            background: #ffffff !important;
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            color: #000000 !important;
            display: block !important;
          }

          #printable-receipt {
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            background: #ffffff !important;
            color: #000000 !important;
            border: 1px solid #cbd5e1 !important;
            padding: 16px 20px !important;
            margin: 0 !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>
    </div>
  );
}

export default App;

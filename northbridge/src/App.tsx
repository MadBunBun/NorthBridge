import './index.css';
import { useNavigationViewModel } from './viewmodels/useNavigationViewModel';
import { useBuilderViewModel } from './viewmodels/useBuilderViewModel';
import { Topbar } from './views/components/Topbar';
import { HomeView } from './views/HomeView';
import { ProductsView } from './views/ProductsView';
import { BuilderView } from './views/BuilderView';
import { CalculatorView } from './views/CalculatorView';
import { BuildsView } from './views/BuildsView';

function App() {
  const navigationVM = useNavigationViewModel();
  
  // We initialize the builder view model here so that both products and builder can share it
  // (e.g. adding a product from catalog directly updates the current build)
  const builderVM = useBuilderViewModel(() => {
    // Optional callback when build is saved
    // Could reload saved builds if needed
  });

  const renderActiveView = () => {
    switch (navigationVM.currentPage) {
      case 'home':
        return <HomeView navigateTo={navigationVM.navigateTo} />;
      case 'builder':
        return <BuilderView builderVM={builderVM} />;
      case 'products':
        return <ProductsView onSelectProduct={builderVM.selectPart} />;
      case 'calculator':
        return <CalculatorView />;
      case 'builds':
        return (
          <BuildsView 
            navigateTo={navigationVM.navigateTo} 
            onRefreshBuilderState={builderVM.clearBuild} 
          />
        );
      default:
        return <HomeView navigateTo={navigationVM.navigateTo} />;
    }
  };

  return (
    <div className="app-container">
      <Topbar
        currentPage={navigationVM.currentPage}
        navigateTo={navigationVM.navigateTo}
        navigationItems={navigationVM.navigationItems}
      />
      <main className="main-content">
        {renderActiveView()}
      </main>
    </div>
  );
}

export default App;

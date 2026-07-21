import React from 'react';
import type { PageId } from '../models/NavigationModel';
import { MOCK_PRODUCTS } from '../models/ProductModel';

interface HomeViewProps {
  navigateTo: (page: PageId) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({ navigateTo }) => {
  const savedBuildsCount = React.useMemo(() => {
    try {
      const saved = localStorage.getItem('northbridge_saved_builds');
      return saved ? JSON.parse(saved).length : 0;
    } catch {
      return 0;
    }
  }, []);

  return (
    <div className="view-container home-view animate-fade-in">
      <div className="hero-section">
        <h1 className="hero-title">
          Forge Your Ultimate <span className="gradient-text">Gaming Rig</span>
        </h1>
        <p className="hero-subtitle">
          Welcome to NorthBridge. Select components, calculate pricing metrics, check hardware socket/power compatibilities, and save your custom PC configurations in one unified workspace.
        </p>
        <div className="hero-actions">
          <button className="btn btn-primary btn-large" onClick={() => navigateTo('builder')}>
            <span>🛠️</span> Start Building
          </button>
          <button className="btn btn-secondary btn-large" onClick={() => navigateTo('products')}>
            <span>📦</span> Browse Catalog
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value">{MOCK_PRODUCTS.length}</div>
          <div className="stat-label">Hardware Components</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{savedBuildsCount}</div>
          <div className="stat-label">Saved Configurations</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">100%</div>
          <div className="stat-label">Compatibility Verified</div>
        </div>
      </div>

      <div className="features-section">
        <h2>Features Designed for Builders</h2>
        <div className="features-grid">
          <div className="feature-card" onClick={() => navigateTo('builder')}>
            <span className="feature-icon">⚙️</span>
            <h3>Dynamic Builder</h3>
            <p>Select components step-by-step and instantly see automatic warnings for incompatible parts.</p>
          </div>
          <div className="feature-card" onClick={() => navigateTo('calculator')}>
            <span className="feature-icon">📊</span>
            <h3>P&B Calculator</h3>
            <p>Evaluate total costs including delivery, custom fixed or percentage discounts, and system assembly fees.</p>
          </div>
          <div className="feature-card" onClick={() => navigateTo('builds')}>
            <span className="feature-icon">💾</span>
            <h3>Saved Builds</h3>
            <p>Save multiple configurations, review details at any time, and reload them back into the active workspace.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

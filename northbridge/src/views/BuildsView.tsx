import React, { useEffect } from 'react';
import { useBuildsViewModel } from '../viewmodels/useBuildsViewModel';
import type { PageId } from '../models/NavigationModel';

interface BuildsViewProps {
  navigateTo: (page: PageId) => void;
  onRefreshBuilderState: () => void;
}

export const BuildsView: React.FC<BuildsViewProps> = ({ navigateTo, onRefreshBuilderState }) => {
  const { builds, deleteBuild, loadIntoBuilder, refresh } = useBuildsViewModel();

  // Refresh builds list on mount to get recent additions
  useEffect(() => {
    refresh();
  }, []);

  return (
    <div className="view-container builds-view animate-fade-in">
      <div className="view-header">
        <h1 className="view-title">Saved Configurations</h1>
        <p className="view-subtitle">Review, modify, or load your custom builds back into the builder workbench.</p>
      </div>

      {builds.length > 0 ? (
        <div className="builds-grid">
          {builds.map((build) => {
            const partsCount = Object.values(build.parts).filter(p => p !== null).length;
            
            return (
              <div key={build.id} className="build-card">
                <div className="build-card-header">
                  <h3 className="build-card-title">{build.name}</h3>
                  <button className="delete-build-btn" onClick={() => deleteBuild(build.id)} title="Delete build">
                    ✕
                  </button>
                </div>
                
                <div className="build-card-meta">
                  <span>Saved on: {new Date(build.createdAt).toLocaleDateString()}</span>
                  <span>Components selected: {partsCount} / 8</span>
                </div>

                <div className="build-parts-summary">
                  {Object.entries(build.parts).map(([cat, product]) => (
                    <div key={cat} className="mini-part-row">
                      <span className="mini-part-cat">{cat}:</span>
                      <span className="mini-part-name">{product ? product.name : 'Not selected'}</span>
                    </div>
                  ))}
                </div>

                <div className="build-card-footer">
                  <div className="build-card-price">${build.totalPrice.toFixed(2)}</div>
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      loadIntoBuilder(build);
                      onRefreshBuilderState();
                      navigateTo('builder');
                      alert(`Loaded "${build.name}" back into active builder workspace.`);
                    }}
                  >
                    Load in Workbench
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="no-results">
          <span className="no-results-icon">💾</span>
          <h3>No Saved Builds</h3>
          <p>You haven't saved any custom builds yet. Head to the Builder tab to compile your parts list.</p>
          <button className="btn btn-primary mt-4" onClick={() => navigateTo('builder')}>
            Go to Builder
          </button>
        </div>
      )}
    </div>
  );
};

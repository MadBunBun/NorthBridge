import React, { useState } from 'react';
import { useBuilderViewModel } from '../viewmodels/useBuilderViewModel';
import { MOCK_PRODUCTS } from '../models/ProductModel';
import type { Product } from '../models/ProductModel';

interface BuilderViewProps {
  builderVM: ReturnType<typeof useBuilderViewModel>;
}

export const BuilderView: React.FC<BuilderViewProps> = ({ builderVM }) => {
  const {
    buildName,
    setBuildName,
    selectedParts,
    selectPart,
    removePart,
    clearBuild,
    totalPrice,
    compatibilities,
    saveBuild
  } = builderVM;

  const [activeSelectCategory, setActiveSelectCategory] = useState<string | null>(null);

  const getAvailableProductsForCategory = (category: string) => {
    return MOCK_PRODUCTS.filter(p => p.category === category);
  };

  return (
    <div className="view-container builder-view animate-fade-in">
      <div className="builder-layout">
        {/* Left Side: Slots and Build Info */}
        <div className="builder-main">
          <div className="builder-header-bar">
            <input
              type="text"
              className="build-name-input"
              value={buildName}
              onChange={(e) => setBuildName(e.target.value)}
              placeholder="Name your configuration..."
            />
            <div className="builder-global-actions">
              <button className="btn btn-danger btn-sm" onClick={clearBuild}>
                Reset
              </button>
              <button 
                className="btn btn-primary btn-sm"
                onClick={() => {
                  saveBuild();
                  alert('Build successfully saved! View it in the "Builds" tab.');
                }}
              >
                Save Configuration
              </button>
            </div>
          </div>

          {/* Compatibility Alerts */}
          {compatibilities.length > 0 && (
            <div className="compatibility-warning-box">
              <h3>System Warnings ({compatibilities.length})</h3>
              <ul>
                {compatibilities.map((issue, idx) => (
                  <li key={idx}>{issue}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Slots List */}
          <div className="slots-list">
            {Object.entries(selectedParts).map(([category, product]) => (
              <div 
                key={category} 
                className={`slot-row ${product ? 'has-product' : 'empty-slot'} ${activeSelectCategory === category ? 'highlight-slot' : ''}`}
              >
                <div className="slot-type">
                  <span className="slot-dot"></span>
                  {category}
                </div>
                
                {product ? (
                  <div className="slot-product-info">
                    <div className="slot-product-name">{product.name}</div>
                    <div className="slot-product-detail">
                      {Object.entries(product.specs).slice(0, 2).map(([k, v]) => `${k}: ${v}`).join(' | ')}
                    </div>
                  </div>
                ) : (
                  <div className="slot-placeholder">No component selected</div>
                )}

                <div className="slot-actions">
                  {product && (
                    <div className="slot-price">${product.price.toFixed(2)}</div>
                  )}
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={() => setActiveSelectCategory(activeSelectCategory === category ? null : category)}
                  >
                    {product ? 'Replace' : 'Select'}
                  </button>
                  {product && (
                    <button className="btn-icon-close" onClick={() => removePart(category)}>✕</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Side: Price Summary & Inline Selector */}
        <div className="builder-sidebar">
          <div className="summary-card">
            <h3>Price Summary</h3>
            <div className="summary-row total-row">
              <span>Total Price:</span>
              <span className="price-accent">${totalPrice.toFixed(2)}</span>
            </div>
            <p className="summary-note">Prices include mock MSRP listings. Save this build to view in the saved builds section, or load it into the P&B Calculator.</p>
          </div>

          {/* Inline Parts Selection Panel */}
          {activeSelectCategory && (
            <div className="inline-selector animate-fade-in">
              <div className="selector-header">
                <h3>Select {activeSelectCategory}</h3>
                <button className="close-selector-btn" onClick={() => setActiveSelectCategory(null)}>✕</button>
              </div>
              <div className="selector-list">
                {getAvailableProductsForCategory(activeSelectCategory).map((product) => (
                  <div key={product.id} className="selector-item" onClick={() => {
                    selectPart(activeSelectCategory, product);
                    setActiveSelectCategory(null);
                  }}>
                    <div className="selector-item-name">{product.name}</div>
                    <div className="selector-item-price">${product.price.toFixed(2)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

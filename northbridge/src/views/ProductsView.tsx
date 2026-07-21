import React from 'react';
import { useProductsViewModel } from '../viewmodels/useProductsViewModel';
import type { Product } from '../models/ProductModel';

interface ProductsViewProps {
  onSelectProduct?: (category: string, product: Product) => void;
}

export const ProductsView: React.FC<ProductsViewProps> = ({ onSelectProduct }) => {
  const {
    products,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    categories
  } = useProductsViewModel();

  return (
    <div className="view-container products-view animate-fade-in">
      <div className="view-header">
        <h1 className="view-title">Hardware Catalog</h1>
        <p className="view-subtitle">Explore premium hardware parts, search by specifications, and add components directly to your builder workspace.</p>
      </div>

      <div className="filter-controls">
        <div className="search-box">
          <span className="search-icon">🔍</span>
          <input
            type="text"
            placeholder="Search processors, graphics cards, speed, capacity..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button className="clear-search" onClick={() => setSearchQuery('')}>✕</button>
          )}
        </div>

        <div className="category-tabs">
          {categories.map((cat) => (
            <button
              key={cat}
              className={`category-tab-btn ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="products-grid">
        {products.length > 0 ? (
          products.map((product) => (
            <div key={product.id} className="product-card">
              <div className="product-category-badge">{product.category}</div>
              <h3 className="product-name">{product.name}</h3>
              
              <div className="product-specs-list">
                {Object.entries(product.specs).map(([key, val]) => (
                  <div key={key} className="spec-item">
                    <span className="spec-label">{key}:</span>
                    <span className="spec-value">{val}</span>
                  </div>
                ))}
              </div>

              <div className="product-footer">
                <div className="product-price">${product.price.toFixed(2)}</div>
                {onSelectProduct ? (
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      onSelectProduct(product.category, product);
                      alert(`Added ${product.name} to builder slots.`);
                    }}
                  >
                    Add to Build
                  </button>
                ) : (
                  <div className="rating-badge">★ {product.rating}</div>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="no-results">
            <span className="no-results-icon">📂</span>
            <h3>No Products Found</h3>
            <p>Try clearing your search filters or searching for something else.</p>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import type { Product } from '../models/ProductModel';
import type { PageId } from '../models/NavigationModel';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { useSavedItemsViewModel } from '../viewmodels/useSavedItemsViewModel';
import { useProductsViewModel } from '../viewmodels/useProductsViewModel';
import { logSearchQuery } from '../lib/analyticsService';
import { fetchSiteContent, getCachedSiteContent, type SiteContent } from '../lib/siteContentService';
import bgImage from '../assets/main bg.png';
import bookmarkIcon from '../assets/bookmark.svg';

import { formatPeso } from '../lib/formatters';

interface ProductsViewProps {
  onSelectProduct?: (category: string, product: Product) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
  navigateTo: (page: PageId) => void;
  savedItemsVM: ReturnType<typeof useSavedItemsViewModel>;
}

const formatPrice = formatPeso;

const primarySpecLine = (product: Product): string => {
  const entries = Object.entries(product.specs);
  return entries.slice(0, 2).map(([, value]) => value).join(' · ');
};

const KNOWN_BRANDS = [
  'Lian Li',
  'G.Skill',
  'Thermalright',
  'NVIDIA',
  'Intel',
  'AMD',
  'ASUS',
  'MSI',
  'Corsair',
  'Samsung',
  'Crucial',
  'EVGA',
  'NZXT',
].sort((a, b) => b.length - a.length);

const getBrand = (name: string): string => {
  const match = KNOWN_BRANDS.find((brand) => name.startsWith(brand));
  return match ?? name.split(' ')[0];
};

const getModelName = (name: string, brand: string): string =>
  name.startsWith(brand) ? name.slice(brand.length).trim() : name;

const getStockDisplay = (stockCount: number): { label: string; color: string } => {
  if (stockCount > 10) {
    return { label: 'in stock', color: 'rgba(255, 255, 255, 0.5)' };
  }
  const t = (stockCount - 1) / 9;
  const hue = 45 * t;
  return {
    label: `${stockCount} stock${stockCount === 1 ? '' : 's'} left`,
    color: `hsl(${hue}, 85%, 58%)`,
  };
};

export const ProductsView: React.FC<ProductsViewProps> = ({ onSelectProduct, authVM, navigateTo, savedItemsVM }) => {
  const productsVM = useProductsViewModel();
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [bannerImage, setBannerImage] = useState<string | null>(getCachedSiteContent().productsBannerImage);

  const filteredProducts = [...productsVM.products].sort((a, b) =>
    sortAsc ? a.price - b.price : b.price - a.price
  );

  useEffect(() => {
    fetchSiteContent().then((c) => {
      setBannerImage(c.productsBannerImage);
    });

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<SiteContent>;
      if (customEvent.detail) {
        setBannerImage(customEvent.detail.productsBannerImage);
      }
    };

    window.addEventListener('nb_site_content_updated', handleUpdate);
    return () => window.removeEventListener('nb_site_content_updated', handleUpdate);
  }, []);

  useEffect(() => {
    if (productsVM.searchQuery.trim().length >= 2) {
      logSearchQuery({
        query: productsVM.searchQuery,
        category: productsVM.selectedCategory,
        resultCount: filteredProducts.length,
        source: 'catalog',
      });
    }
  }, [productsVM.searchQuery, productsVM.selectedCategory, filteredProducts.length]);

  const openProduct = (product: Product) => setSelectedProduct(product);
  const closeModal = () => setSelectedProduct(null);

  const handleUseInBuilder = () => {
    if (selectedProduct) {
      onSelectProduct?.(selectedProduct.category, selectedProduct);
    }
    closeModal();
  };

  const handleBookmarkClick = (e: React.MouseEvent, productId: string) => {
    e.stopPropagation();
    if (!authVM.isLoggedIn) {
      navigateTo('login');
      return;
    }
    savedItemsVM.toggleSavedProduct(productId);
  };

  return (
    <div className="products-view">
      <section className="products-head">
        <h1 className="page-title">Products</h1>
        <p className="page-desc">Every part in the NorthBridge catalog, with live stock and pricing.</p>
      </section>

      <div
        className="products-hero-image"
        style={
          bannerImage
            ? { backgroundImage: `url(${bannerImage})`, backgroundSize: 'cover', backgroundPosition: 'center' }
            : undefined
        }
      />

      <div className="category-row">
        {productsVM.categories.map((category) => (
          <button
            key={category}
            type="button"
            className={`chip ${productsVM.selectedCategory === category ? 'chip-active' : ''}`}
            onClick={() => productsVM.setSelectedCategory(category)}
          >
            {category}
          </button>
        ))}
      </div>

      <div className="toolbar-row">
        <div className="search-field">
          <input
            type="text"
            placeholder="Search by price, part, or name..."
            value={productsVM.searchQuery}
            onChange={(e) => productsVM.setSearchQuery(e.target.value)}
          />
        </div>
        <button type="button" className="sort-field" onClick={() => setSortAsc((prev) => !prev)}>
          Sort by Price: {sortAsc ? 'Low to High' : 'High to Low'}
          <span className="sort-caret">⌄</span>
        </button>
      </div>

      <div className="products-grid">
        {productsVM.loading && <p className="empty-state">Loading products…</p>}

        {productsVM.error && !productsVM.loading && (
          <p className="empty-state">Couldn't load products: {productsVM.error}</p>
        )}

        {!productsVM.loading && !productsVM.error && filteredProducts.map((product) => {
          const brand = getBrand(product.name);
          const modelName = getModelName(product.name, brand);
          const stock = getStockDisplay(product.stock ?? 0);

          return (
            <div
              key={product.id}
              role="button"
              tabIndex={0}
              className="product-card"
              onClick={() => openProduct(product)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openProduct(product);
                }
              }}
            >
              <div className="product-image">
                {product.imageUrl ? <img src={product.imageUrl} alt={product.name} /> : null}
              </div>

              <div className="product-meta-row">
                <span className="product-meta">
                  {brand} - <span className="meta-category">{product.category}</span>
                </span>
                <button
                  type="button"
                  className={`bookmark-btn ${savedItemsVM.savedProductIds.has(product.id) ? 'bookmark-active' : ''}`}
                  onClick={(e) => handleBookmarkClick(e, product.id)}
                  aria-label={savedItemsVM.savedProductIds.has(product.id) ? 'Remove from saved products' : 'Save product'}
                >
                  <img src={bookmarkIcon} alt="" className="bookmark-svg" />
                </button>
              </div>

              <h3 className="product-name">{modelName}</h3>
              <p className="product-subtitle">{primarySpecLine(product)}</p>

              <div className="product-footer">
                <span className="product-price">{formatPrice(product.price)}</span>
                <span className="stock-label" style={{ color: stock.color }}>
                  {stock.label}
                </span>
              </div>
            </div>
          );
        })}

        {!productsVM.loading && !productsVM.error && filteredProducts.length === 0 && (
          <p className="empty-state">No parts match that search yet.</p>
        )}
      </div>

      {selectedProduct && (() => {
        const brand = getBrand(selectedProduct.name);
        const modelName = getModelName(selectedProduct.name, brand);

        return (
          <div className="modal-overlay" onClick={closeModal}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <div>
                  <span className="modal-eyebrow">
                    {brand} - {selectedProduct.category}
                  </span>
                  <h2 className="modal-title">{modelName}</h2>
                </div>
                <button type="button" className="modal-close" onClick={closeModal} aria-label="Close">
                  ×
                </button>
              </div>

              <div className="modal-image">
                {selectedProduct.imageUrl ? (
                  <img src={selectedProduct.imageUrl} alt={selectedProduct.name} />
                ) : null}
              </div>

              <div className="modal-price-row">
                <div>
                  <p className="modal-price">{formatPrice(selectedProduct.price)}</p>
                  <p className="modal-subtitle">{primarySpecLine(selectedProduct)}</p>
                </div>
                <button
                  type="button"
                  className={`bookmark-btn ${savedItemsVM.savedProductIds.has(selectedProduct.id) ? 'bookmark-active' : ''}`}
                  onClick={(e) => handleBookmarkClick(e, selectedProduct.id)}
                  aria-label={savedItemsVM.savedProductIds.has(selectedProduct.id) ? 'Remove from saved products' : 'Save product'}
                >
                  <img src={bookmarkIcon} alt="" className="bookmark-svg" />
                </button>
              </div>

              <div className="modal-specs">
                <div className="modal-spec-row">
                  <span className="modal-spec-label">Category</span>
                  <span className="modal-spec-value">{selectedProduct.category}</span>
                </div>
                {Object.entries(selectedProduct.specs).map(([label, value]) => (
                  <div className="modal-spec-row" key={label}>
                    <span className="modal-spec-label">{label}</span>
                    <span className="modal-spec-value">{value}</span>
                  </div>
                ))}
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={closeModal}>
                  Close
                </button>
                <button type="button" className="btn btn-primary" onClick={handleUseInBuilder}>
                  Use in Builder
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <style>{`
        .products-view {
          position: relative;
          width: 100%;
          min-height: 100vh;
          color: #FFFFFF;
          box-sizing: border-box;
          padding: 0 64px 96px;
        }

        .products-view::before {
          content: "";
          position: fixed;
          inset: 0;
          z-index: -1;
          background-image: url(${bgImage});
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
        }
        .products-head {
          margin-bottom: 32px;
        }

        .page-title {
          font-size: 64px;
          font-weight: 700;
          margin: 30px 0 12px;
        }

        .page-desc {
          font-size: 18px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.5);
          margin: 0;
        }

.products-hero-image {
  width: 100%;
  aspect-ratio: 6 / 1;      /* replaces height: 340px, so the ratio holds at every size */
  border-radius: 24px;
  background: #D9D9D9;
  margin-bottom: 32px;
}

        .category-row {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-bottom: 24px;
        }

        .chip {
          font-size: 12px;
          font-weight: 500;
          padding: 10px 20px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: transparent;
          color: rgba(255, 255, 255, 0.7);
          cursor: pointer;
        }

        .chip-active {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          border-color: transparent;
          color: #FFFFFF;
        }

        .toolbar-row {
          display: flex;
          gap: 16px;
          margin-bottom: 32px;
          flex-wrap: wrap;
        }

        .search-field {
          flex: 1;
          min-width: 260px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: rgba(255, 255, 255, 0.03);
          padding: 12px 20px;
        }

        .search-field input {
          width: 100%;
          background: transparent;
          border: none;
          outline: none;
          color: #FFFFFF;
          font-size: 12px;
        }

        .search-field input::placeholder {
          color: rgba(255, 255, 255, 0.4);
        }

        .sort-field {
          display: flex;
          align-items: center;
          gap: 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: rgba(255, 255, 255, 0.03);
          padding: 12px 20px;
          color: rgba(255, 255, 255, 0.7);
          font-size: 12px;
          cursor: pointer;
        }

        .sort-caret {
          color: rgba(255, 255, 255, 0.5);
        }

        .products-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 20px;
        }

        .product-card {
          display: flex;
          flex-direction: column;
          text-align: left;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 16px;
          cursor: pointer;
          color: #FFFFFF;
        }

        .product-card:hover {
          border-color: rgba(255, 255, 255, 0.3);
        }

        .product-image {
          width: 100%;
          aspect-ratio: 16 / 9;
          border-radius: 12px;
          background: #3A3A42;
          margin-bottom: 16px;
          overflow: hidden;
        }

        .product-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .product-meta-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 6px;
        }

        .product-meta {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.7);
        }

        .product-meta .meta-category {
          color: #6FB8FF;
        }

        .bookmark-btn {
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 8px;
          border: none;
          background: transparent;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.15s ease;
        }

        .bookmark-btn:hover {
          background: rgba(255, 255, 255, 0.08);
        }

        .bookmark-btn.bookmark-active {
          background: rgba(111, 184, 255, 0.15);
        }

        .bookmark-btn.bookmark-active .bookmark-svg {
          filter: invert(62%) sepia(89%) saturate(1000%) hue-rotate(180deg) brightness(103%);
        }

        .bookmark-svg {
          width: 22px;
          height: 22px;
        }

        .product-name {
          font-size: 24px;
          font-weight: 700;
          margin: 0 0 4px;
        }

        .product-subtitle {
          font-size: 12px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.4);
          margin: 0 0 8px;
        }

        .product-footer {
          margin-top: auto;
          display: flex;
          align-items: baseline;
          justify-content: space-between;
        }

        .product-price {
          font-size: 18px;
          font-weight: 700;
        }

        .stock-label {
          font-size: 12px;
          font-weight: 400;
        }

        .empty-state {
          grid-column: 1 / -1;
          text-align: center;
          color: rgba(255, 255, 255, 0.4);
          padding: 48px 0;
        }

        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.7);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          z-index: 9999;
        }

        .modal-card {
          width: 100%;
          max-width: 680px;
          max-height: 90vh;
          overflow-y: auto;
          background: #0B0714;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 20px;
          padding: 28px;
        }

        .modal-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          margin-bottom: 20px;
        }

        .modal-eyebrow {
          display: block;
          font-size: 12px;
          font-weight: 500;
          color: #6FB8FF;
          margin-bottom: 6px;
        }

        .modal-title {
          font-size: 24px;
          font-weight: 700;
          margin: 0;
        }

        .modal-close {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 24px;
          line-height: 1;
          cursor: pointer;
        }

        .modal-close:hover {
          color: #FFFFFF;
        }

        .modal-image {
          width: 100%;
          aspect-ratio: 16 / 9;
          border-radius: 14px;
          background: #3A3A42;
          margin-bottom: 20px;
          overflow: hidden;
        }

        .modal-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .modal-price-row {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          margin-bottom: 20px;
        }

        .modal-price {
          font-size: 18px;
          font-weight: 700;
          margin: 0;
        }

        .modal-subtitle {
          font-size: 12px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.4);
          margin: 4px 0 0;
        }

        .modal-specs {
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 14px;
          overflow: hidden;
          margin-bottom: 28px;
        }

        .modal-spec-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 14px 18px;
          font-size: 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }

        .modal-spec-row:last-child {
          border-bottom: none;
        }

        .modal-spec-label {
          color: rgba(255, 255, 255, 0.5);
        }

        .modal-spec-value {
          font-weight: 500;
          text-align: right;
        }

        .modal-actions {
          display: flex;
          gap: 12px;
        }

        .btn {
          flex: 1;
          font-size: 18px;
          font-weight: 500;
          padding: 12px 20px;
          text-align: center;
          border-radius: 999px;
          border: none;
          cursor: pointer;
        }

        .btn-primary {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #FFFFFF;
        }

        .btn-ghost {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.3);
          color: #FFFFFF;
        }

        /* ---------- Tablet ---------- */
@media (max-width: 960px) {
  .products-view {
    padding: 0 32px 72px;
  }

  .page-title {
    font-size: 48px;
  }

  .products-hero-image {
    border-radius: 20px;
  }
}

/* ---------- Mobile: font sizes 12 / 15 / 18 / 24 / 32 ---------- */
@media (max-width: 600px) {
  .products-view {
    padding: 0 20px 56px;
  }

  .products-head {
    margin-bottom: 20px;
  }

  .page-title {
    font-size: 32px;
    margin: 20px 0 8px;
  }

  .page-desc {
    font-size: 15px;
  }

  .products-hero-image {
    border-radius: 14px;
    margin-bottom: 20px;
  }

  /* --- Category chips: one swipeable row instead of wrapping --- */
  .category-row {
    flex-wrap: nowrap;
    overflow-x: auto;
    gap: 8px;
    margin-bottom: 16px;
    padding-bottom: 4px;
    scrollbar-width: none;
  }

  .category-row::-webkit-scrollbar {
    display: none;
  }

  .chip {
    flex: none;
    white-space: nowrap;
    padding: 8px 16px;
    font-size: 12px;
  }

  /* --- Search and sort: stacked, full width --- */
  .toolbar-row {
    flex-direction: column;
    gap: 10px;
    margin-bottom: 20px;
  }

  .search-field {
    flex: none;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    padding: 12px 16px;
  }

  .search-field input {
    font-size: 15px;
  }

  .sort-field {
    width: 100%;
    box-sizing: border-box;
    justify-content: space-between;
    padding: 12px 16px;
    font-size: 12px;
  }

  /* --- Product grid --- */
  .products-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }

  .product-card {
    padding: 14px;
  }

  .product-image {
    margin-bottom: 12px;
  }

  .product-meta,
  .product-subtitle,
  .stock-label {
    font-size: 12px;
  }

  .product-name {
    font-size: 18px;
  }

  .product-price {
    font-size: 18px;
  }

  .empty-state {
    font-size: 15px;
    padding: 32px 0;
  }

  /* --- Product modal --- */
  .modal-overlay {
    padding: 12px;
  }

  .modal-card {
    padding: 20px 16px;
    border-radius: 16px;
  }

  .modal-head {
    margin-bottom: 16px;
    gap: 12px;
  }

  .modal-eyebrow {
    font-size: 12px;
  }

  .modal-title {
    font-size: 24px;
    overflow-wrap: anywhere;
  }

  .modal-image,
  .modal-price-row {
    margin-bottom: 16px;
  }

  .modal-price {
    font-size: 18px;
  }

  .modal-subtitle {
    font-size: 12px;
  }

  .modal-specs {
    margin-bottom: 20px;
  }

  .modal-spec-row {
    flex-direction: column;       /* label on top, value below, so long values don't get squeezed */
    align-items: flex-start;
    gap: 2px;
    padding: 12px 14px;
    font-size: 15px;
  }

  .modal-spec-value {
    text-align: left;
    overflow-wrap: anywhere;
  }

  .modal-actions {
    gap: 10px;
  }

  .btn {
    font-size: 15px;
    padding: 12px 16px;
  }
}
      `}</style>
    </div>
  );
};
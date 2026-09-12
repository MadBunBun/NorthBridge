import React, { useState, useEffect } from 'react';
import { fetchCatalog } from '../../shared/catalog';
import { PART_CATEGORIES, type Category, type Product } from '../../models/ProductModel';
import {
  explainComparison,
  type ComparisonExplanationResponse,
} from '../../lib/geminiService';

interface ComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCategory?: string;
  initialProduct?: Product | null;
  onUseInBuilder?: (category: string, product: Product) => void;
}

interface ProductSearchSelectProps {
  label: string;
  placeholder: string;
  options: Product[];
  value: string;
  selectedId: string | null;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onTyping: (value: string) => void;
  onSelect: (option: Product) => void;
}

export function cleanPartName(name: string, brand?: string): string {
  if (!name) return '';
  let cleaned = name.trim();
  // Strip category prefixes like "(CPU) " or "[CPU] "
  cleaned = cleaned.replace(/^[\(\[][A-Za-z0-9_ -]+[\)\]]\s*/i, '');
  if (brand && brand.trim()) {
    const b = brand.trim();
    const doubleBrand = new RegExp(`^(${b}\\s+)+`, 'i');
    if (doubleBrand.test(cleaned)) {
      cleaned = cleaned.replace(doubleBrand, `${b} `);
    }
  }
  cleaned = cleaned.replace(/^([A-Za-z0-9]+)\s+\1\s+/i, '$1 ');
  return cleaned;
}

const productLabel = (p: Product) => cleanPartName(p.name, p.brand);

const ProductSearchSelect: React.FC<ProductSearchSelectProps> = ({
  label,
  placeholder,
  options,
  value,
  selectedId,
  isOpen,
  onOpen,
  onClose,
  onTyping,
  onSelect,
}) => {
  const query = value.trim().toLowerCase();
  const suggestions = query
    ? options.filter((o) => {
        const full = productLabel(o).toLowerCase();
        const brand = (o.brand || '').toLowerCase();
        return full.includes(query) || brand.includes(query);
      })
    : options;

  return (
    <div className="product-search-select-wrap">
      <label className="comp-field-label">{label}</label>
      <div className="comp-search-select-wrap">
        <input
          type="text"
          className="comp-search-select"
          value={value}
          placeholder={placeholder}
          onFocus={onOpen}
          onChange={(e) => onTyping(e.target.value)}
          onBlur={() => setTimeout(onClose, 150)}
        />
        {isOpen && (
          <div className="comp-search-suggestions">
            {suggestions.length === 0 ? (
              <div className="comp-search-suggestion-empty">No components found</div>
            ) : (
              suggestions.slice(0, 40).map((product) => {
                const isSelected = selectedId === product.id;
                return (
                  <div
                    key={product.id}
                    className={`comp-suggestion-item${isSelected ? ' selected' : ''}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelect(product);
                    }}
                  >
                    <div className="comp-suggestion-title">
                      {productLabel(product)}
                    </div>
                    <div className="comp-suggestion-meta">
                      <span className="comp-suggestion-price">₱{product.price.toLocaleString('en-PH')}</span>
                      {product.benchmarkScore !== undefined && (
                        <span className="comp-suggestion-score">Score: {product.benchmarkScore}</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const ComparisonModal: React.FC<ComparisonModalProps> = ({
  isOpen,
  onClose,
  initialCategory,
  initialProduct,
  onUseInBuilder,
}) => {
  const [compCategory, setCompCategory] = useState<Category>('CPU');
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [partA, setPartA] = useState<Product | null>(null);
  const [partB, setPartB] = useState<Product | null>(null);
  const [textA, setTextA] = useState('');
  const [textB, setTextB] = useState('');
  const [openSelectA, setOpenSelectA] = useState(false);
  const [openSelectB, setOpenSelectB] = useState(false);

  const [compAi, setCompAi] = useState<ComparisonExplanationResponse | null>(null);
  const [compAiLoading, setCompAiLoading] = useState(false);

  // Initialize catalog and category when modal opens
  useEffect(() => {
    if (!isOpen) return;

    if (initialCategory && PART_CATEGORIES.includes(initialCategory as Category)) {
      setCompCategory(initialCategory as Category);
    }

    if (initialProduct) {
      setPartA(initialProduct);
      setTextA(productLabel(initialProduct));
      if (initialProduct.category && PART_CATEGORIES.includes(initialProduct.category as Category)) {
        setCompCategory(initialProduct.category as Category);
      }
    }
  }, [isOpen, initialCategory, initialProduct]);

  // Load catalog
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setCatalogLoading(true);
    fetchCatalog().then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        console.error('[ComparisonModal] failed to load catalog:', error);
        setCatalogLoading(false);
        return;
      }
      setCatalog(data ?? []);
      setCatalogLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const categoryProducts = catalog.filter((p) => p.category === compCategory);

  const handleCategoryChange = (cat: Category) => {
    if (cat === compCategory) return;
    setCompCategory(cat);
    setPartA(null);
    setPartB(null);
    setTextA('');
    setTextB('');
    setOpenSelectA(false);
    setOpenSelectB(false);
    setCompAi(null);
  };

  const handleTypingPartA = (val: string) => {
    setTextA(val);
    setOpenSelectA(true);
    if (!val.trim()) {
      setPartA(null);
      setCompAi(null);
      return;
    }
    const match = categoryProducts.find(
      (p) => productLabel(p).toLowerCase() === val.toLowerCase() || p.name.toLowerCase() === val.toLowerCase()
    );
    if (match) {
      setPartA(match);
      setCompAi(null);
    }
  };

  const handleSelectPartA = (product: Product) => {
    setPartA(product);
    setTextA(productLabel(product));
    setOpenSelectA(false);
    setCompAi(null);
  };

  const handleTypingPartB = (val: string) => {
    setTextB(val);
    setOpenSelectB(true);
    if (!val.trim()) {
      setPartB(null);
      setCompAi(null);
      return;
    }
    const match = categoryProducts.find(
      (p) => productLabel(p).toLowerCase() === val.toLowerCase() || p.name.toLowerCase() === val.toLowerCase()
    );
    if (match) {
      setPartB(match);
      setCompAi(null);
    }
  };

  const handleSelectPartB = (product: Product) => {
    setPartB(product);
    setTextB(productLabel(product));
    setOpenSelectB(false);
    setCompAi(null);
  };

  const handleSwapParts = () => {
    const tempPart = partA;
    const tempText = textA;
    setPartA(partB);
    setTextA(textB);
    setPartB(tempPart);
    setTextB(tempText);
    setCompAi(null);
  };

  const handleClearComparison = () => {
    setPartA(null);
    setPartB(null);
    setTextA('');
    setTextB('');
    setOpenSelectA(false);
    setOpenSelectB(false);
    setCompAi(null);
  };

  const handleGenerateAiComparison = async () => {
    if (!partA || !partB) return;
    setCompAiLoading(true);
    try {
      const explanation = await explainComparison({
        category: compCategory,
        partA,
        partB,
        useCase: 'Gaming and Intensive Workloads',
      });
      setCompAi(explanation);
    } catch (err) {
      console.error('[ComparisonModal] AI comparison error:', err);
    } finally {
      setCompAiLoading(false);
    }
  };

  const priceDiff = partA && partB ? partB.price - partA.price : 0;
  const pricePercentDiff = partA && partB && partA.price > 0
    ? Math.abs(Math.round((priceDiff / partA.price) * 100))
    : 0;

  const hasBenchmarks = partA?.benchmarkScore !== undefined && partB?.benchmarkScore !== undefined;
  const maxBenchmark = hasBenchmarks
    ? Math.max(partA!.benchmarkScore!, partB!.benchmarkScore!, 1)
    : 1;
  const scoreDiff = hasBenchmarks
    ? partB!.benchmarkScore! - partA!.benchmarkScore!
    : 0;
  const scorePercentDiff = hasBenchmarks && partA!.benchmarkScore! > 0
    ? Math.abs(Math.round((scoreDiff / partA!.benchmarkScore!) * 100))
    : 0;

  const allSpecKeys = partA && partB
    ? Array.from(new Set([...Object.keys(partA.specs || {}), ...Object.keys(partB.specs || {})]))
    : [];

  return (
    <div className="comp-modal-overlay" onClick={onClose}>
      <div
        className="comp-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="comp-modal-title"
      >
        <div className="comp-modal-header">
          <div>
            <span className="comp-modal-eyebrow">COMPONENT COMPARISON</span>
            <h2 id="comp-modal-title" className="comp-modal-title">
              Compare Components Side-by-Side
            </h2>
            <p className="comp-modal-desc">
              Select any category, then choose two products from the NorthBridge catalog to inspect specs, price differences, and benchmark metrics.
            </p>
          </div>
          <button type="button" className="comp-modal-close" onClick={onClose} aria-label="Close modal">
            ×
          </button>
        </div>

        <div className="comp-modal-body">
          {/* Category Pills */}
          <div className="comp-category-pills" role="tablist" aria-label="Component category">
            {PART_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`comp-category-pill${compCategory === cat ? ' active' : ''}`}
                onClick={() => handleCategoryChange(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Product Pickers */}
          <div className="comp-selection-card">
            <div className="comp-pickers-row">
              <div className="comp-picker-col">
                <ProductSearchSelect
                  label="Component A"
                  placeholder={`Search or choose a ${compCategory}...`}
                  options={categoryProducts.filter((p) => p.id !== partB?.id)}
                  value={textA}
                  selectedId={partA?.id ?? null}
                  isOpen={openSelectA}
                  onOpen={() => setOpenSelectA(true)}
                  onClose={() => setOpenSelectA(false)}
                  onTyping={handleTypingPartA}
                  onSelect={handleSelectPartA}
                />
              </div>

              <div className="comp-swap-col">
                <button
                  type="button"
                  className="comp-swap-btn"
                  title="Swap Component A and Component B"
                  onClick={handleSwapParts}
                  disabled={!partA && !partB}
                >
                  ⇄
                </button>
              </div>

              <div className="comp-picker-col">
                <ProductSearchSelect
                  label="Component B"
                  placeholder={`Search or choose a ${compCategory} to compare...`}
                  options={categoryProducts.filter((p) => p.id !== partA?.id)}
                  value={textB}
                  selectedId={partB?.id ?? null}
                  isOpen={openSelectB}
                  onOpen={() => setOpenSelectB(true)}
                  onClose={() => setOpenSelectB(false)}
                  onTyping={handleTypingPartB}
                  onSelect={handleSelectPartB}
                />
              </div>
            </div>

            <div className="comp-controls-footer">
              <span className="comp-catalog-count">
                {catalogLoading
                  ? 'Loading catalog…'
                  : `${categoryProducts.length} published ${compCategory}s in catalog`}
              </span>
              {(partA || partB) && (
                <button type="button" className="comp-btn comp-btn-ghost comp-clear-btn" onClick={handleClearComparison}>
                  Clear Selection
                </button>
              )}
            </div>
          </div>

          {/* Empty State */}
          {!partA || !partB ? (
            <div className="comp-empty-card">
              <div className="comp-result-empty">
                {partA && !partB
                  ? `Component A (${productLabel(partA)}) selected. Choose Component B above to start comparison.`
                  : !partA && partB
                  ? `Component B (${productLabel(partB)}) selected. Choose Component A above to start comparison.`
                  : 'Select both Component A and Component B above to compare their specifications, pricing, and benchmark scores.'}
              </div>
            </div>
          ) : (
            <>
              {/* Cards Grid */}
              <div className="comp-cards-grid">
                {/* Component A Card */}
                <div className="comp-part-card">
                  <div className="comp-part-top">
                    <span className="comp-part-badge">Component A</span>
                    <span className="comp-stock-tag">
                      {partA.stock !== undefined ? `${partA.stock} in stock` : 'Available'}
                    </span>
                  </div>

                  {partA.imageUrl ? (
                    <div className="comp-part-img-wrap">
                      <img src={partA.imageUrl} alt={partA.name} className="comp-part-img" />
                    </div>
                  ) : (
                    <div className="comp-part-img-wrap comp-part-placeholder">
                      <span>{partA.category}</span>
                    </div>
                  )}

                  <div>
                    <h3 className="comp-part-name">
                      {productLabel(partA)}
                    </h3>
                  </div>

                  <div className="comp-price-section">
                    <div className="comp-price-val">₱{partA.price.toLocaleString('en-PH')}</div>
                    <div className="comp-diff-tag">
                      {priceDiff === 0 ? (
                        <span className="comp-diff-badge neutral">Same price</span>
                      ) : priceDiff > 0 ? (
                        <span className="comp-diff-badge cheaper">
                          ₱{Math.abs(priceDiff).toLocaleString('en-PH')} cheaper (-{pricePercentDiff}%)
                        </span>
                      ) : (
                        <span className="comp-diff-badge pricier">
                          ₱{Math.abs(priceDiff).toLocaleString('en-PH')} more (+{pricePercentDiff}%)
                        </span>
                      )}
                    </div>
                  </div>

                  {partA.benchmarkScore !== undefined && (
                    <div className="comp-benchmark-box">
                      <div className="comp-benchmark-header">
                        <span className="comp-load-label">Benchmark Score</span>
                        <span className="comp-score-num">{partA.benchmarkScore}</span>
                      </div>
                      <div className="comp-benchmark-bar-track">
                        <div
                          className="comp-benchmark-bar-fill"
                          style={{ width: `${Math.round(((partA.benchmarkScore ?? 0) / maxBenchmark) * 100)}%` }}
                        />
                      </div>
                      {hasBenchmarks && scoreDiff < 0 && (
                        <span className="comp-advantage-tag lead">
                          +{scorePercentDiff}% benchmark lead
                        </span>
                      )}
                    </div>
                  )}

                  {onUseInBuilder && (
                    <button
                      type="button"
                      className="comp-btn comp-btn-builder"
                      onClick={() => {
                        onUseInBuilder(partA.category, partA);
                        onClose();
                      }}
                    >
                      Use Component A in Builder
                    </button>
                  )}
                </div>

                {/* Component B Card */}
                <div className="comp-part-card">
                  <div className="comp-part-top">
                    <span className="comp-part-badge">Component B</span>
                    <span className="comp-stock-tag">
                      {partB.stock !== undefined ? `${partB.stock} in stock` : 'Available'}
                    </span>
                  </div>

                  {partB.imageUrl ? (
                    <div className="comp-part-img-wrap">
                      <img src={partB.imageUrl} alt={partB.name} className="comp-part-img" />
                    </div>
                  ) : (
                    <div className="comp-part-img-wrap comp-part-placeholder">
                      <span>{partB.category}</span>
                    </div>
                  )}

                  <div>
                    <h3 className="comp-part-name">
                      {productLabel(partB)}
                    </h3>
                  </div>

                  <div className="comp-price-section">
                    <div className="comp-price-val">₱{partB.price.toLocaleString('en-PH')}</div>
                    <div className="comp-diff-tag">
                      {priceDiff === 0 ? (
                        <span className="comp-diff-badge neutral">Same price</span>
                      ) : priceDiff < 0 ? (
                        <span className="comp-diff-badge cheaper">
                          ₱{Math.abs(priceDiff).toLocaleString('en-PH')} cheaper (-{pricePercentDiff}%)
                        </span>
                      ) : (
                        <span className="comp-diff-badge pricier">
                          ₱{Math.abs(priceDiff).toLocaleString('en-PH')} more (+{pricePercentDiff}%)
                        </span>
                      )}
                    </div>
                  </div>

                  {partB.benchmarkScore !== undefined && (
                    <div className="comp-benchmark-box">
                      <div className="comp-benchmark-header">
                        <span className="comp-load-label">Benchmark Score</span>
                        <span className="comp-score-num">{partB.benchmarkScore}</span>
                      </div>
                      <div className="comp-benchmark-bar-track">
                        <div
                          className="comp-benchmark-bar-fill"
                          style={{ width: `${Math.round(((partB.benchmarkScore ?? 0) / maxBenchmark) * 100)}%` }}
                        />
                      </div>
                      {hasBenchmarks && scoreDiff > 0 && (
                        <span className="comp-advantage-tag lead">
                          +{scorePercentDiff}% benchmark lead
                        </span>
                      )}
                    </div>
                  )}

                  {onUseInBuilder && (
                    <button
                      type="button"
                      className="comp-btn comp-btn-builder"
                      onClick={() => {
                        onUseInBuilder(partB.category, partB);
                        onClose();
                      }}
                    >
                      Use Component B in Builder
                    </button>
                  )}
                </div>
              </div>

              {/* Gemini AI Comparison Analysis */}
              <div className="comp-ai-card">
                <div className="comp-ai-header">
                  <div>
                    <h3 className="comp-card-title" style={{ margin: 0 }}>AI Comparison Analysis</h3>
                    <p className="comp-card-text" style={{ margin: '4px 0 0', fontSize: '13px' }}>
                      Powered by Gemini — evaluates specs, price-to-performance, and buyer recommendations.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="comp-btn comp-btn-primary comp-ai-btn"
                    onClick={handleGenerateAiComparison}
                    disabled={compAiLoading}
                  >
                    {compAiLoading ? 'Analyzing…' : compAi ? 'Regenerate Analysis' : 'Analyze Comparison with Gemini'}
                  </button>
                </div>

                {compAiLoading && (
                  <div className="comp-ai-explanation">
                    <span className="comp-ai-loading">Analyzing architectural differences, performance benchmarks, and pricing trade-offs…</span>
                  </div>
                )}

                {!compAiLoading && compAi && (
                  <div className="comp-ai-explanation comp-ai-explanation-full">
                    <p style={{ margin: '0 0 8px' }}>
                      {compAi.comparisonSummary} {compAi.specTradeoffs}
                    </p>
                    <p style={{ margin: 0 }}>
                      {compAi.pricePerformanceVerdict} {compAi.recommendation}
                    </p>
                  </div>
                )}
              </div>

              {/* Detailed Specs Breakdown Table */}
              <div className="comp-specs-card">
                <h3 className="comp-card-title">Specifications Breakdown</h3>
                <div className="comp-table-wrap">
                  <table className="comp-table">
                    <thead>
                      <tr>
                        <th className="comp-th-label">Specification</th>
                        <th className="comp-th-val">{productLabel(partA)}</th>
                        <th className="comp-th-val">{productLabel(partB)}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="comp-spec-label">Price</td>
                        <td className="comp-spec-val">₱{partA.price.toLocaleString('en-PH')}</td>
                        <td className="comp-spec-val">₱{partB.price.toLocaleString('en-PH')}</td>
                      </tr>
                      {partA.brand || partB.brand ? (
                        <tr>
                          <td className="comp-spec-label">Brand</td>
                          <td className="comp-spec-val">{partA.brand || '—'}</td>
                          <td className="comp-spec-val">{partB.brand || '—'}</td>
                        </tr>
                      ) : null}
                      {partA.benchmarkScore !== undefined || partB.benchmarkScore !== undefined ? (
                        <tr>
                          <td className="comp-spec-label">Benchmark Score</td>
                          <td className="comp-spec-val">{partA.benchmarkScore ?? '—'}</td>
                          <td className="comp-spec-val">{partB.benchmarkScore ?? '—'}</td>
                        </tr>
                      ) : null}
                      <tr>
                        <td className="comp-spec-label">Stock Status</td>
                        <td className="comp-spec-val">{partA.stock !== undefined ? `${partA.stock} units left` : 'Available'}</td>
                        <td className="comp-spec-val">{partB.stock !== undefined ? `${partB.stock} units left` : 'Available'}</td>
                      </tr>

                      {allSpecKeys.map((key) => {
                        const valA = partA.specs?.[key] ?? '—';
                        const valB = partB.specs?.[key] ?? '—';
                        const isDiff = valA !== valB && valA !== '—' && valB !== '—';

                        return (
                          <tr key={key} className={isDiff ? 'comp-row-diff' : ''}>
                            <td className="comp-spec-label">{key}</td>
                            <td className={`comp-spec-val${isDiff ? ' comp-val-highlight' : ''}`}>{valA}</td>
                            <td className={`comp-spec-val${isDiff ? ' comp-val-highlight' : ''}`}>{valB}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Comparison Verdict Summary */}
              <div className="comp-verdict-card">
                <h3 className="comp-card-title">Comparison Takeaways</h3>
                <div className="comp-verdict-grid">
                  <div className="comp-verdict-item">
                    <span className="comp-load-label">Price Difference</span>
                    <p className="comp-card-text" style={{ marginTop: '8px' }}>
                      {priceDiff === 0 ? (
                        'Both components are priced identically in the NorthBridge catalog.'
                      ) : priceDiff > 0 ? (
                        <>
                          <strong>{productLabel(partA)}</strong> is <strong>₱{Math.abs(priceDiff).toLocaleString('en-PH')} cheaper</strong> ({pricePercentDiff}% less), making it the more budget-friendly option.
                        </>
                      ) : (
                        <>
                          <strong>{productLabel(partB)}</strong> is <strong>₱{Math.abs(priceDiff).toLocaleString('en-PH')} cheaper</strong> ({pricePercentDiff}% less), making it the more budget-friendly option.
                        </>
                      )}
                    </p>
                  </div>

                  {hasBenchmarks && (
                    <div className="comp-verdict-item">
                      <span className="comp-load-label">Performance Comparison</span>
                      <p className="comp-card-text" style={{ marginTop: '8px' }}>
                        {scoreDiff === 0 ? (
                          'Both parts share identical benchmark ratings.'
                        ) : scoreDiff > 0 ? (
                          <>
                            <strong>{productLabel(partB)}</strong> holds a <strong>+{scorePercentDiff}% benchmark advantage</strong> ({partB.benchmarkScore} vs {partA.benchmarkScore}).
                          </>
                        ) : (
                          <>
                            <strong>{productLabel(partA)}</strong> holds a <strong>+{scorePercentDiff}% benchmark advantage</strong> ({partA.benchmarkScore} vs {partB.benchmarkScore}).
                          </>
                        )}
                      </p>
                    </div>
                  )}

                  <div className="comp-verdict-item">
                    <span className="comp-load-label">Value Evaluation</span>
                    <p className="comp-card-text" style={{ marginTop: '8px' }}>
                      {hasBenchmarks ? (
                        partA.benchmarkScore! / partA.price > partB.benchmarkScore! / partB.price ? (
                          <><strong>{productLabel(partA)}</strong> delivers higher performance-per-peso ({(partA.benchmarkScore! / partA.price * 1000).toFixed(2)} pts/k₱ vs {(partB.benchmarkScore! / partB.price * 1000).toFixed(2)} pts/k₱).</>
                        ) : (
                          <><strong>{productLabel(partB)}</strong> delivers higher performance-per-peso ({(partB.benchmarkScore! / partB.price * 1000).toFixed(2)} pts/k₱ vs {(partA.benchmarkScore! / partA.price * 1000).toFixed(2)} pts/k₱).</>
                        )
                      ) : (
                        'Review the technical specification breakdown above to see interface compatibility, dimensions, and capability differences.'
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="comp-modal-footer">
          <button type="button" className="comp-btn comp-btn-ghost" onClick={onClose}>
            Close Comparison
          </button>
        </div>
      </div>

      <style>{`
        .comp-modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(4, 4, 10, 0.82);
          backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
          z-index: 10000;
          overflow-y: auto;
          animation: compFadeIn 0.2s ease;
        }

        @keyframes compFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        .comp-modal-card {
          width: 100%;
          max-width: 1120px;
          max-height: 90vh;
          overflow-y: auto;
          background: #0B0714;
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 20px;
          padding: 28px 32px;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
          display: flex;
          flex-direction: column;
          gap: 20px;
          color: #FFFFFF;
          box-sizing: border-box;
          position: relative;
        }

        .comp-modal-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          padding-bottom: 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }

        .comp-modal-eyebrow {
          display: block;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.1em;
          text-transform: uppercase;
          color: #8CA0FF;
          margin-bottom: 4px;
        }

        .comp-modal-title {
          font-size: 24px;
          font-weight: 700;
          margin: 0;
          color: #FFFFFF;
        }

        .comp-modal-desc {
          font-size: 14px;
          color: rgba(255, 255, 255, 0.65);
          margin: 6px 0 0;
          max-width: 800px;
          line-height: 1.4;
        }

        .comp-modal-close {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 28px;
          line-height: 1;
          cursor: pointer;
          padding: 4px;
          border-radius: 8px;
          transition: all 0.15s ease;
        }

        .comp-modal-close:hover {
          color: #FFFFFF;
          background: rgba(255, 255, 255, 0.08);
        }

        .comp-modal-body {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .comp-category-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .comp-category-pill {
          padding: 7px 18px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.04);
          color: rgba(255, 255, 255, 0.7);
          font-family: inherit;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .comp-category-pill:hover {
          color: #FFFFFF;
          border-color: rgba(255, 255, 255, 0.25);
          background: rgba(255, 255, 255, 0.08);
        }

        .comp-category-pill.active {
          color: #FFFFFF;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          border-color: transparent;
        }

        .comp-selection-card {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 24px;
        }

        .comp-pickers-row {
          display: grid;
          grid-template-columns: 1fr auto 1fr;
          gap: 16px;
          align-items: flex-end;
        }

        .comp-picker-col {
          min-width: 0;
        }

        .product-search-select-wrap {
          position: relative;
        }

        .comp-field-label {
          display: block;
          font-size: 12px;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #8CA0FF;
          margin-bottom: 8px;
        }

        .comp-search-select-wrap {
          position: relative;
        }

        .comp-search-select {
          width: 100%;
          font-size: 14px;
          padding: 12px 16px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: #0B0714;
          color: #FFFFFF;
          box-sizing: border-box;
          font-family: inherit;
        }

        .comp-search-select:focus {
          outline: none;
          border-color: #8CA0FF;
        }

        .comp-search-select::placeholder {
          color: rgba(255, 255, 255, 0.4);
        }

        .comp-search-suggestions {
          position: absolute;
          top: calc(100% + 6px);
          left: 0;
          right: 0;
          background: #0E0A1A;
          border: 1px solid rgba(255, 255, 255, 0.18);
          border-radius: 10px;
          max-height: 240px;
          overflow-y: auto;
          z-index: 50;
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55);
        }

        .comp-suggestion-item {
          padding: 12px 14px;
          cursor: pointer;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .comp-suggestion-item:last-child {
          border-bottom: none;
        }

        .comp-suggestion-item:hover {
          background: rgba(255, 255, 255, 0.08);
        }

        .comp-suggestion-item.selected {
          background: rgba(140, 160, 255, 0.15);
        }

        .comp-suggestion-title {
          font-size: 14px;
          font-weight: 500;
          color: #FFFFFF;
        }

        .comp-suggestion-meta {
          display: flex;
          gap: 12px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.6);
        }

        .comp-suggestion-price {
          color: #8CA0FF;
          font-weight: 500;
        }

        .comp-suggestion-score {
          color: rgba(255, 255, 255, 0.5);
        }

        .comp-search-suggestion-empty {
          padding: 16px;
          font-size: 13px;
          color: rgba(255, 255, 255, 0.45);
          text-align: center;
        }

        .comp-swap-col {
          padding-bottom: 2px;
          display: flex;
          justify-content: center;
        }

        .comp-swap-btn {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: #0B0714;
          color: #FFFFFF;
          font-size: 18px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s ease;
        }

        .comp-swap-btn:hover:not(:disabled) {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          border-color: transparent;
          transform: rotate(180deg);
        }

        .comp-swap-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        .comp-controls-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-top: 18px;
          padding-top: 14px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }

        .comp-catalog-count {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.45);
        }

        .comp-clear-btn {
          margin: 0;
          padding: 6px 16px;
          font-size: 12px;
        }

        .comp-empty-card {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.05), rgba(94, 43, 79, 0.05));
          border: 1px dashed rgba(255, 255, 255, 0.15);
          border-radius: 16px;
          padding: 40px 24px;
          text-align: center;
        }

        .comp-result-empty {
          font-size: 14px;
          color: rgba(255, 255, 255, 0.5);
          line-height: 1.6;
        }

        .comp-cards-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 20px;
        }

        .comp-part-card {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .comp-part-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .comp-part-badge {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #8CA0FF;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(140, 160, 255, 0.12);
          border: 1px solid rgba(140, 160, 255, 0.25);
        }

        .comp-stock-tag {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.6);
        }

        .comp-part-img-wrap {
          width: 100%;
          height: 150px;
          background: #0B0714;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          padding: 10px;
          box-sizing: border-box;
        }

        .comp-part-img {
          max-width: 100%;
          max-height: 100%;
          object-fit: contain;
        }

        .comp-part-placeholder {
          color: rgba(255, 255, 255, 0.35);
          font-size: 18px;
          font-weight: 600;
          letter-spacing: 0.04em;
          text-transform: uppercase;
        }

        .comp-part-name {
          font-size: 18px;
          font-weight: 700;
          color: #FFFFFF;
          margin: 0;
          line-height: 1.3;
        }

        .comp-price-section {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 8px;
        }

        .comp-price-val {
          font-size: 26px;
          font-weight: 700;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          -webkit-background-clip: text;
          background-clip: text;
          color: #FFFFFF;
        }

        .comp-diff-badge {
          font-size: 11px;
          font-weight: 600;
          padding: 4px 8px;
          border-radius: 999px;
          display: inline-block;
        }

        .comp-diff-badge.cheaper {
          background: rgba(46, 213, 115, 0.15);
          color: #2ed573;
          border: 1px solid rgba(46, 213, 115, 0.3);
        }

        .comp-diff-badge.pricier {
          background: rgba(255, 71, 87, 0.15);
          color: #ff4757;
          border: 1px solid rgba(255, 71, 87, 0.3);
        }

        .comp-diff-badge.neutral {
          background: rgba(255, 255, 255, 0.08);
          color: rgba(255, 255, 255, 0.7);
          border: 1px solid rgba(255, 255, 255, 0.12);
        }

        .comp-benchmark-box {
          background: #0B0714;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .comp-benchmark-header {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
        }

        .comp-load-label {
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #8CA0FF;
        }

        .comp-score-num {
          font-size: 16px;
          font-weight: 700;
          color: #FFFFFF;
        }

        .comp-benchmark-bar-track {
          width: 100%;
          height: 6px;
          background: rgba(255, 255, 255, 0.08);
          border-radius: 999px;
          overflow: hidden;
        }

        .comp-benchmark-bar-fill {
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          transition: width 0.4s ease;
        }

        .comp-advantage-tag {
          font-size: 12px;
          font-weight: 500;
          color: #2ed573;
          align-self: flex-start;
        }

        .comp-btn-builder {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.3), rgba(94, 43, 79, 0.3));
          border: 1px solid rgba(140, 160, 255, 0.3);
          color: #FFFFFF;
          margin-top: 4px;
          font-size: 13px;
          padding: 10px 16px;
        }

        .comp-btn-builder:hover {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          border-color: transparent;
        }

        .comp-ai-card,
        .comp-specs-card,
        .comp-verdict-card {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 24px;
        }

        .comp-card-title {
          font-size: 18px;
          font-weight: 700;
          color: #FFFFFF;
          margin: 0 0 12px;
        }

        .comp-card-text {
          font-size: 14px;
          color: rgba(255, 255, 255, 0.7);
          margin: 0;
          line-height: 1.5;
        }

        .comp-ai-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          margin-bottom: 14px;
        }

        .comp-ai-btn {
          margin: 0;
          padding: 8px 18px;
          font-size: 13px;
          white-space: nowrap;
        }

        .comp-ai-explanation {
          font-size: 14px;
          color: rgba(255, 255, 255, 0.85);
          border-left: 3px solid #4C6EF5;
          padding: 12px 16px;
          background: rgba(76, 110, 245, 0.08);
          border-radius: 0 8px 8px 0;
        }

        .comp-ai-explanation-full {
          line-height: 1.6;
        }

        .comp-ai-loading {
          color: rgba(255, 255, 255, 0.6);
          font-style: italic;
        }

        .comp-table-wrap {
          width: 100%;
          overflow-x: auto;
          margin-top: 14px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          background: #0B0714;
        }

        .comp-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }

        .comp-table th {
          padding: 12px 16px;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #8CA0FF;
          border-bottom: 1px solid rgba(255, 255, 255, 0.15);
          background: rgba(255, 255, 255, 0.03);
        }

        .comp-th-label {
          width: 26%;
        }

        .comp-th-val {
          width: 37%;
        }

        .comp-table td {
          padding: 12px 16px;
          font-size: 13px;
          color: #FFFFFF;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          line-height: 1.4;
        }

        .comp-table tr:last-child td {
          border-bottom: none;
        }

        .comp-row-diff {
          background: rgba(140, 160, 255, 0.04);
        }

        .comp-spec-label {
          font-weight: 500;
          color: rgba(255, 255, 255, 0.65);
        }

        .comp-val-highlight {
          color: #FFFFFF;
          font-weight: 600;
        }

        .comp-verdict-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 16px;
          margin-top: 6px;
        }

        .comp-verdict-item {
          background: #0B0714;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          padding: 16px;
        }

        .comp-btn {
          font-family: inherit;
          font-size: 14px;
          font-weight: 500;
          padding: 10px 20px;
          border-radius: 999px;
          border: none;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .comp-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .comp-btn-primary {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #FFFFFF;
        }

        .comp-btn-primary:hover:not(:disabled) {
          opacity: 0.92;
        }

        .comp-btn-ghost {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.25);
          color: #FFFFFF;
        }

        .comp-btn-ghost:hover {
          background: rgba(255, 255, 255, 0.08);
          border-color: rgba(255, 255, 255, 0.4);
        }

        .comp-modal-footer {
          display: flex;
          justify-content: flex-end;
          padding-top: 14px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }

        @media (max-width: 860px) {
          .comp-modal-card {
            padding: 20px;
          }

          .comp-pickers-row {
            grid-template-columns: 1fr;
          }

          .comp-swap-col {
            padding: 4px 0;
          }

          .comp-cards-grid {
            grid-template-columns: 1fr;
          }

          .comp-th-label {
            width: 32%;
          }

          .comp-th-val {
            width: 34%;
          }
        }
      `}</style>
    </div>
  );
};

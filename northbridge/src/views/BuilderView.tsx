import React, { useMemo, useState } from 'react';
import type { useBuilderViewModel } from '../viewmodels/useBuilderViewModel';
import type { Product as CatalogProduct } from '../models/ProductModel';
import bgImage from '../assets/main bg.png';

interface BuilderViewProps {
  builderVM: ReturnType<typeof useBuilderViewModel>;
}

type Category = 'CPU' | 'GPU' | 'Motherboard' | 'RAM' | 'Storage' | 'PSU' | 'Case' | 'Cooler';

interface Product {
  id: string;
  category: Category;
  brand: string;
  name: string;
  spec: string;
  price: number;
  socket?: string;
  ramType?: string;
  igpu?: boolean;
}

const CATEGORIES: Category[] = ['CPU', 'GPU', 'Motherboard', 'RAM', 'Storage', 'PSU', 'Case', 'Cooler'];

const SAMPLE_PRODUCTS: Product[] = [
  { id: 'p1', category: 'CPU', brand: 'AMD', name: 'Ryzen 5 7600X', spec: '4.7GHz 6-Core · Socket AM5', price: 14500, socket: 'AM5', igpu: false },
  { id: 'p2', category: 'CPU', brand: 'AMD', name: 'Ryzen 3 3200G', spec: 'Radeon Vega 8 Graphics · Socket AM4', price: 4200, socket: 'AM4', igpu: true },
  { id: 'p3', category: 'CPU', brand: 'Intel', name: 'Core i5-14600K', spec: '5.3GHz 14-Core · Socket LGA1700', price: 16800, socket: 'LGA1700', igpu: true },
  { id: 'p4', category: 'CPU', brand: 'AMD', name: 'Ryzen 9 9950X3D', spec: '4.3GHz 16-Core · Socket AM5', price: 42900, socket: 'AM5', igpu: false },
  { id: 'p5', category: 'GPU', brand: 'NVIDIA', name: 'GeForce RTX 4060', spec: '8GB GDDR6', price: 18900 },
  { id: 'p5b', category: 'GPU', brand: 'NVIDIA', name: 'GeForce RTX 4070 Super', spec: '12GB GDDR6X', price: 39900 },
  { id: 'p5c', category: 'GPU', brand: 'AMD', name: 'Radeon RX 7800 XT', spec: '16GB GDDR6', price: 32500 },
  { id: 'p5d', category: 'GPU', brand: 'NVIDIA', name: 'GeForce RTX 4060 Ti', spec: '16GB GDDR6', price: 25900 },
  { id: 'p6', category: 'Motherboard', brand: 'Gigabyte', name: 'A520M-S2H', spec: 'Socket AM4 · DDR4 · mATX', price: 3600, socket: 'AM4', ramType: 'DDR4' },
  { id: 'p6b', category: 'Motherboard', brand: 'ASUS', name: 'ROG STRIX B650E-F', spec: 'Socket AM5 · DDR5 · ATX', price: 13900, socket: 'AM5', ramType: 'DDR5' },
  { id: 'p6c', category: 'Motherboard', brand: 'MSI', name: 'PRO Z790-A', spec: 'Socket LGA1700 · DDR5 · ATX', price: 11500, socket: 'LGA1700', ramType: 'DDR5' },
  { id: 'p7', category: 'RAM', brand: 'Corsair', name: 'Vengeance DDR5', spec: '32GB (2x16) 6000MHz', price: 6200, ramType: 'DDR5' },
  { id: 'p7b', category: 'RAM', brand: 'Kingston', name: 'Fury Beast DDR4', spec: '16GB (2x8) 3200MHz', price: 2450, ramType: 'DDR4' },
  { id: 'p7c', category: 'RAM', brand: 'G.Skill', name: 'Trident Z5 DDR5', spec: '32GB (2x16) 6400MHz', price: 7100, ramType: 'DDR5' },
  { id: 'p8', category: 'Storage', brand: 'Samsung', name: '980 Pro NVMe', spec: '1TB PCIe 4.0 SSD', price: 5800 },
  { id: 'p8b', category: 'Storage', brand: 'WD', name: 'Blue SN570', spec: '500GB PCIe 3.0 SSD', price: 2100 },
  { id: 'p8c', category: 'Storage', brand: 'Crucial', name: 'P3 Plus', spec: '2TB PCIe 4.0 SSD', price: 8600 },
  { id: 'p9', category: 'PSU', brand: 'Corsair', name: 'RM750e', spec: '750W 80+ Gold', price: 5900 },
  { id: 'p9b', category: 'PSU', brand: 'Seasonic', name: 'Focus GX-650', spec: '650W 80+ Gold', price: 5200 },
  { id: 'p9c', category: 'PSU', brand: 'EVGA', name: 'SuperNOVA 850', spec: '850W 80+ Gold', price: 7400 },
  { id: 'p10', category: 'Case', brand: 'NZXT', name: 'H5 Flow', spec: 'Mid Tower · High Airflow', price: 4300 },
  { id: 'p10b', category: 'Case', brand: 'Lian Li', name: 'Lancool 216', spec: 'Mid Tower · Mesh Front', price: 4800 },
  { id: 'p10c', category: 'Case', brand: 'Corsair', name: '4000D Airflow', spec: 'Mid Tower · High Airflow', price: 5200 },
  { id: 'p11', category: 'Cooler', brand: 'Arctic', name: 'Liquid Freezer III 240', spec: '240mm AIO', price: 5600 },
  { id: 'p11b', category: 'Cooler', brand: 'Deepcool', name: 'AK620', spec: 'Dual Tower Air Cooler', price: 3200 },
  { id: 'p11c', category: 'Cooler', brand: 'Noctua', name: 'NH-D15', spec: 'Dual Tower Air Cooler', price: 5400 },
];

const USE_CASES = ['Gaming', 'Office', 'Personal', 'Editing'] as const;

interface SlotState {
  chosen: Product | null;
  alternatives: Product[];
  source: 'ai' | 'manual' | null;
}

const emptySlots = () =>
  Object.fromEntries(CATEGORIES.map((c) => [c, { chosen: null, alternatives: [], source: null }])) as unknown as Record<Category, SlotState>;

const emptyText = () =>
  Object.fromEntries(CATEGORIES.map((c) => [c, ''])) as Record<Category, string>;

const productLabel = (p: Product) => `${p.brand} ${p.name} — ₱${p.price.toLocaleString('en-PH')}`;

const textFromSlots = (s: Record<Category, SlotState>): Record<Category, string> =>
  Object.fromEntries(CATEGORIES.map((c) => [c, s[c].chosen ? productLabel(s[c].chosen as Product) : ''])) as Record<Category, string>;

export const BuilderView: React.FC<BuilderViewProps> = ({ builderVM }) => {
  const [budget, setBudget] = useState(50000);
  const [useCase, setUseCase] = useState<(typeof USE_CASES)[number]>('Gaming');
  const [brandFilter, setBrandFilter] = useState('');
  const [slots, setSlots] = useState<Record<Category, SlotState>>(emptySlots());
  const [partInputText, setPartInputText] = useState<Record<Category, string>>(emptyText());
  const [openSuggestFor, setOpenSuggestFor] = useState<Category | null>(null);
  const [openExplain, setOpenExplain] = useState<Record<string, boolean>>({});
  const [openAlts, setOpenAlts] = useState<Record<string, boolean>>({});
  const [openAltExplain, setOpenAltExplain] = useState<Record<string, boolean>>({});

  const productsOf = (cat: Category) => SAMPLE_PRODUCTS.filter((p) => p.category === cat);

  const rankPool = (cat: Category, target: number) => {
    let pool = productsOf(cat);
    if (brandFilter.trim()) {
      const filtered = pool.filter((p) => p.brand.toLowerCase().includes(brandFilter.toLowerCase()));
      if (filtered.length) pool = filtered;
    }
    return [...pool].sort((a, b) => Math.abs(a.price - target) - Math.abs(b.price - target));
  };

  const CATEGORY_WEIGHTS: Record<Category, number> = {
    CPU: 0.16, GPU: 0.36, Motherboard: 0.11, RAM: 0.08, Storage: 0.08, PSU: 0.08, Case: 0.07, Cooler: 0.06,
  };

  const handleGenerate = () => {
    const next = { ...slots };
    CATEGORIES.forEach((cat) => {
      const target = budget * CATEGORY_WEIGHTS[cat];
      const ranked = rankPool(cat, target);
      next[cat] = { chosen: ranked[0] ?? null, alternatives: ranked.slice(1, 4), source: 'ai' };
    });
    setSlots(next);
    setPartInputText(textFromSlots(next));
  };

  const handleClear = () => {
    setSlots(emptySlots());
    setPartInputText(emptyText());
    setOpenAltExplain({});
    setOpenSuggestFor(null);
    builderVM.clearBuild();
  };

  const handleManualPick = (cat: Category, productId: string) => {
    if (!productId) {
      setSlots((prev) => ({ ...prev, [cat]: { chosen: null, alternatives: [], source: null } }));
      setPartInputText((prev) => ({ ...prev, [cat]: '' }));
      return;
    }
    const product = SAMPLE_PRODUCTS.find((p) => p.id === productId);
    if (!product) return;
    const ranked = rankPool(cat, product.price).filter((p) => p.id !== product.id);
    setSlots((prev) => ({ ...prev, [cat]: { chosen: product, alternatives: ranked.slice(0, 3), source: 'manual' } }));
    setPartInputText((prev) => ({ ...prev, [cat]: productLabel(product) }));
    builderVM.selectPart(cat, {
      id: product.id,
      name: product.name,
      category: product.category,
      price: product.price,
      specs: {
        ...(product.socket ? { Socket: product.socket } : {}),
        ...(product.ramType ? { MemoryType: product.ramType } : {}),
        ...(product.spec ? { Spec: product.spec } : {}),
      },
      rating: 0,
    } satisfies CatalogProduct);
  };

  const handlePartTyping = (cat: Category, value: string) => {
    setPartInputText((prev) => ({ ...prev, [cat]: value }));
    setOpenSuggestFor(cat);
    if (value.trim() === '') {
      handleManualPick(cat, '');
      return;
    }
    const match = productsOf(cat).find((p) => productLabel(p).toLowerCase() === value.toLowerCase());
    if (match) handleManualPick(cat, match.id);
  };

  const suggestionsFor = (cat: Category) => {
    const value = partInputText[cat]?.trim().toLowerCase() ?? '';
    if (!value) return productsOf(cat);
    return productsOf(cat).filter((p) => productLabel(p).toLowerCase().includes(value));
  };

  const handleSuggestionPick = (cat: Category, product: Product) => {
    handleManualPick(cat, product.id);
    setOpenSuggestFor(null);
  };

  const handleUseAlternative = (cat: Category, index: number) => {
    const entry = slots[cat];
    const newChosen = entry.alternatives[index];
    const restored = entry.chosen as Product;
    const newAlts = [...entry.alternatives];
    newAlts.splice(index, 1, restored);
    const newSlots = { ...slots, [cat]: { chosen: newChosen, alternatives: newAlts, source: entry.source } };
    setSlots(newSlots);
    setPartInputText((prev) => ({ ...prev, [cat]: productLabel(newChosen) }));
  };

  const filledSlots = CATEGORIES.filter((c) => slots[c].chosen);
  const totalPrice = filledSlots.reduce((sum, c) => sum + (slots[c].chosen?.price ?? 0), 0);
  const overBudget = totalPrice > budget;

  const compatibilityIssues = useMemo(() => {
    const issues: string[] = [];
    const cpu = slots.CPU.chosen;
    const mobo = slots.Motherboard.chosen;
    const ram = slots.RAM.chosen;
    if (cpu && mobo && cpu.socket !== mobo.socket) {
      issues.push(`${cpu.name} uses socket ${cpu.socket}, but ${mobo.name} is socket ${mobo.socket}.`);
    }
    if (mobo && ram && mobo.ramType !== ram.ramType) {
      issues.push(`${mobo.name} takes ${mobo.ramType} memory, but ${ram.name} is ${ram.ramType}.`);
    }
    return issues;
  }, [slots]);

  const confidenceScore = filledSlots.length
    ? Math.max(8, Math.min(100, 100 - compatibilityIssues.length * 18 - (overBudget ? 20 : 0)))
    : null;
  const confidenceLabel =
    confidenceScore === null ? '' : confidenceScore >= 90 ? 'Excellent match' : confidenceScore >= 75 ? 'Good balance' : confidenceScore >= 55 ? 'Workable, with caveats' : 'Needs attention';

  const toggleExplain = (cat: string) => setOpenExplain((p) => ({ ...p, [cat]: !p[cat] }));
  const toggleAlts = (cat: string) => setOpenAlts((p) => ({ ...p, [cat]: !p[cat] }));
  const toggleAltExplain = (key: string) => setOpenAltExplain((p) => ({ ...p, [key]: !p[key] }));

  return (
    <div className="builder-view">
      <div className="page-head">
        <h1 className="page-title">Build your PC.</h1>
        <p className="page-subtitle">Set your preference to build with confidence.</p>
      </div>

      <div className="builder-layout">
        <aside className="builder-sidebar">
          <h3 className="sidebar-title">Generate your build</h3>

          <span className="field-label">Budget</span>
          <div className="budget-value">₱{budget.toLocaleString('en-PH')}</div>
          <input
            type="range"
            min={10000}
            max={150000}
            step={1000}
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
          />
          <div className="budget-range">
            <span>₱10,000</span>
            <span>₱150,000</span>
          </div>

          <span className="field-label">Use case</span>
          <div className="usecase-grid">
            {USE_CASES.map((uc) => (
              <button
                key={uc}
                className={`usecase-btn ${useCase === uc ? 'active' : ''}`}
                onClick={() => setUseCase(uc)}
              >
                {uc}
              </button>
            ))}
          </div>

          <span className="field-label">Filters</span>
          <input
            className="brand-input"
            placeholder="Specific Brand (Optional)"
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
          />

          <button className="btn-generate" onClick={handleGenerate}>Generate Build</button>
          <button className="btn-clear" onClick={handleClear}>Clear Selection</button>
        </aside>

        <main className="builder-results">
          <div className="summary-card">
            <div className={`ring ${confidenceScore === null ? 'ring-empty' : ''}`}>
              <span>{confidenceScore === null ? '—' : `${confidenceScore}%`}</span>
            </div>
            <div className="summary-text">
              <span className="summary-label">Summary</span>
              {confidenceScore === null ? (
                <p className="summary-empty">No parts picked yet. Set your preference to generate build or pick manually.</p>
              ) : (
                <p className="summary-status">{confidenceLabel}</p>
              )}
            </div>
            {confidenceScore !== null && (
              <div className="summary-price">
                <span className="price">₱{totalPrice.toLocaleString('en-PH')}</span>
                {overBudget && <span className="over-budget">▼ ₱{(totalPrice - budget).toLocaleString('en-PH')} over the budget</span>}
                <span className="usecase-tag">{useCase.toUpperCase()}</span>
              </div>
            )}
          </div>

          {compatibilityIssues.length > 0 && (
            <div className="issues-banner">
              <span className="issues-icon">!</span>
              <div>
                <strong>Compatibility issues found</strong>
                <ul>
                  {compatibilityIssues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {CATEGORIES.map((cat) => {
            const { chosen, alternatives } = slots[cat];
            const explainKey = cat;
            const altKey = cat;
            const suggestions = suggestionsFor(cat);

            return (
              <div className="part-card" key={cat}>
                <span className="part-category">{cat}</span>

                <div className="part-input-wrap">
                  <input
                    type="text"
                    className="part-select"
                    value={partInputText[cat]}
                    placeholder="Choose a part..."
                    onFocus={() => setOpenSuggestFor(cat)}
                    onChange={(e) => handlePartTyping(cat, e.target.value)}
                    onBlur={() => setTimeout(() => setOpenSuggestFor((prev) => (prev === cat ? null : prev)), 120)}
                  />
                  {openSuggestFor === cat && suggestions.length > 0 && (
                    <div className="part-suggestions">
                      {suggestions.map((p) => (
                        <div
                          key={p.id}
                          className="suggestion-item"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSuggestionPick(cat, p);
                          }}
                        >
                          {productLabel(p)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {chosen && (
                  <>
                    <div className="part-row">
                      <div className="part-info">
                        <span className="part-name">{chosen.brand} {chosen.name}</span>
                        <span className="part-spec">{chosen.spec}</span>
                      </div>
                      <span className="part-price">₱{chosen.price.toLocaleString('en-PH')}</span>
                      <button className="info-btn" onClick={() => toggleExplain(explainKey)}>i</button>
                    </div>

                    {openExplain[explainKey] && (
                      <div className="ai-explanation">
                        <strong>AI Explanation</strong> lorem ipmsum kinemberlu {useCase.toLowerCase()} build at this budget tier.
                      </div>
                    )}

                    {alternatives.length > 0 && (
                      <>
                        <button className="alt-toggle" onClick={() => toggleAlts(altKey)}>
                          <span className={`chev ${openAlts[altKey] ? 'open' : ''}`}>›</span> Alternative recommendations
                        </button>
                        {openAlts[altKey] && (
                          <div className="alt-list">
                            {alternatives.map((alt, i) => {
                              const altExplainKey = `${cat}-${i}`;
                              return (
                                <div className="alt-card" key={alt.id}>
                                  <div className="alt-top">
                                    <span className="alt-name">{alt.name}</span>
                                    <button
                                      className={`info-btn info-btn-sm ${openAltExplain[altExplainKey] ? 'active' : ''}`}
                                      onClick={() => toggleAltExplain(altExplainKey)}
                                    >
                                      i
                                    </button>
                                  </div>
                                  <span className="alt-price">₱{alt.price.toLocaleString('en-PH')}</span>

                                  {openAltExplain[altExplainKey] && (
                                    <p className="alt-desc">
                                      {alt.price < chosen.price ? 'More budget-friendly' : 'Higher tier'} than the main pick, {Math.abs(Math.round(((alt.price - chosen.price) / chosen.price) * 100))}% {alt.price < chosen.price ? 'less' : 'more'} expensive.
                                    </p>
                                  )}

                                  <button className="update-btn" onClick={() => handleUseAlternative(cat, i)}>Update</button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </main>
      </div>

      <style>{`
        .builder-view {
          position: relative;
          width: 100%;
          min-height: 100vh;
          color: #FFFFFF;
          box-sizing: border-box;
          padding: 0 64px 96px;
        }

        .builder-view::before {
          content: "";
          position: fixed;
          inset: 0;
          z-index: -1;
          background-image: url(${bgImage});
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
        }

        .page-head {
          padding: 30px 0 32px;
        }

        .page-title {
          font-size: 64px;
          font-weight: 700;
          margin: 0 0 12px;
        }

        .page-subtitle {
          font-size: 18px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.7);
          margin: 0;
        }

        .builder-layout {
          display: grid;
          grid-template-columns: 320px 1fr;
          gap: 28px;
          align-items: start;
        }

        .builder-sidebar {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 24px;
          display: flex;
          flex-direction: column;
        }

        .sidebar-title {
          font-size: 24px;
          font-weight: 700;
          margin: 0 0 20px;
        }

        .field-label {
          font-size: 12px;
          font-weight: 500;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: rgba(255, 255, 255, 0.6);
          margin: 16px 0 8px;
          display: block;
        }

        .budget-value {
          font-size: 24px;
          font-weight: 700;
        }

        .builder-sidebar input[type='range'] {
          width: 100%;
          margin-top: 12px;
        }

        .budget-range {
          display: flex;
          justify-content: space-between;
          font-size: 12px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.5);
          margin-top: 6px;
        }

        .usecase-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }

        .usecase-btn {
          font-size: 18px;
          font-weight: 500;
          padding: 12px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: rgba(255, 255, 255, 0.03);
          color: #FFFFFF;
          cursor: pointer;
        }

        .usecase-btn.active {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          border-color: transparent;
        }

        .brand-input {
          font-size: 18px;
          font-weight: 400;
          padding: 12px 14px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: rgba(255, 255, 255, 0.03);
          color: #FFFFFF;
          width: 100%;
          box-sizing: border-box;
        }

        .btn-generate,
        .btn-clear {
          font-size: 18px;
          font-weight: 500;
          padding: 14px;
          border-radius: 999px;
          border: none;
          cursor: pointer;
          margin-top: 20px;
          width: 100%;
        }

        .btn-generate {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #FFFFFF;
        }

        .btn-clear {
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: #FFFFFF;
          margin-top: 10px;
        }

        .builder-results {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .summary-card {
          display: flex;
          align-items: center;
          gap: 20px;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 20px 24px;
        }

        .ring {
          width: 64px;
          height: 64px;
          border-radius: 50%;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: conic-gradient(#5E2B4F 50%, rgba(255, 255, 255, 0.1) 0);
          position: relative;
        }

        .ring::before {
          content: '';
          position: absolute;
          inset: 6px;
          border-radius: 50%;
          background: #0a0a0f;
        }

        .ring span {
          position: relative;
          font-size: 18px;
          font-weight: 700;
        }

        .ring-empty {
          background: rgba(255, 255, 255, 0.1);
        }

        .summary-text {
          flex: 1;
        }

        .summary-label {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.6);
          text-transform: uppercase;
          letter-spacing: 0.06em;
        }

        .summary-empty {
          font-size: 18px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.6);
          margin: 4px 0 0;
        }

        .summary-status {
          font-size: 24px;
          font-weight: 700;
          margin: 4px 0 0;
        }

        .summary-price {
          text-align: right;
        }

        .summary-price .price {
          font-size: 24px;
          font-weight: 700;
          display: block;
        }

        .over-budget {
          font-size: 12px;
          font-weight: 500;
          color: #f87171;
          display: block;
        }

        .usecase-tag {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.5);
        }

        .issues-banner {
          display: flex;
          gap: 14px;
          align-items: flex-start;
          background: rgba(248, 113, 113, 0.08);
          border: 1px solid rgba(248, 113, 113, 0.35);
          border-radius: 16px;
          padding: 16px 20px;
        }

        .issues-banner strong {
          font-size: 18px;
          font-weight: 700;
        }

        .issues-icon {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          background: rgba(248, 113, 113, 0.2);
          color: #f87171;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
          font-weight: 700;
          flex-shrink: 0;
        }

        .issues-banner ul {
          margin: 8px 0 0;
          padding-left: 18px;
        }

        .issues-banner li {
          font-size: 18px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.75);
        }

        .part-card {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 22px 24px;
        }

        .part-category {
          font-size: 12px;
          font-weight: 500;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: rgba(255, 255, 255, 0.6);
          margin-bottom: 10px;
          display: block;
        }

        .part-input-wrap {
          position: relative;
        }

        .part-select {
          width: 100%;
          font-size: 18px;
          font-weight: 400;
          padding: 12px 14px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: #0B0714;
          color: #FFFFFF;
          box-sizing: border-box;
          font-family: inherit;
        }

        .part-select::placeholder {
          color: rgba(255, 255, 255, 0.4);
        }

        .part-suggestions {
          position: absolute;
          top: calc(100% + 6px);
          left: 0;
          right: 0;
          background: #0B0714;
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 10px;
          max-height: 240px;
          overflow-y: auto;
          z-index: 20;
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.4);
        }

        .suggestion-item {
          padding: 12px 14px;
          font-size: 16px;
          color: #FFFFFF;
          cursor: pointer;
        }

        .suggestion-item:hover {
          background: rgba(255, 255, 255, 0.06);
        }

        .part-row {
          display: flex;
          align-items: center;
          gap: 16px;
          margin-top: 16px;
        }

        .part-info {
          flex: 1;
          display: flex;
          flex-direction: column;
        }

        .part-name {
          font-size: 24px;
          font-weight: 700;
        }

        .part-spec {
          font-size: 12px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.6);
        }

        .part-price {
          font-size: 18px;
          font-weight: 500;
        }

        .info-btn {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.05);
          color: #FFFFFF;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          flex-shrink: 0;
        }

        .info-btn-sm {
          width: 22px;
          height: 22px;
        }

        .info-btn.active,
        .info-btn-sm.active {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          border-color: transparent;
        }

        .ai-explanation {
          margin-top: 14px;
          padding: 14px 16px;
          border-left: 3px solid #1200B7;
          background: rgba(255, 255, 255, 0.03);
          border-radius: 8px;
          font-size: 18px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.75);
        }

        .alt-toggle {
          margin-top: 16px;
          background: none;
          border: none;
          color: rgba(255, 255, 255, 0.75);
          font-size: 18px;
          font-weight: 400;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 0;
        }

        .chev {
          display: inline-block;
          transition: transform 0.15s ease;
        }

        .chev.open {
          transform: rotate(90deg);
        }

        .alt-list {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 12px;
          margin-top: 14px;
        }

        .alt-card {
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 10px;
          padding: 14px;
        }

        .alt-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
        }

        .alt-name {
          font-size: 18px;
          font-weight: 500;
        }

        .alt-price {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.6);
          display: block;
          margin: 4px 0 8px;
        }

        .alt-desc {
          font-size: 12px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.6);
          margin: 0 0 10px;
        }

        .update-btn {
          font-size: 12px;
          font-weight: 500;
          padding: 8px 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.05);
          color: #FFFFFF;
          cursor: pointer;
        }

        @media (max-width: 960px) {
          .builder-layout {
            grid-template-columns: 1fr;
          }
          .alt-list {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};
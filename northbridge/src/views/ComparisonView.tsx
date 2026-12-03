import React, { useState, useEffect } from 'react';
import bgImage from '../assets/main bg.png';
import { fetchCatalog } from '../shared/catalog';
import type { Category, Product } from '../models/ProductModel';
import type { PageId } from '../models/NavigationModel';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import {
  explainComparison,
  type ComparisonExplanationResponse,
} from '../lib/geminiService';
import { getAiActionButtonState } from '../lib/aiCacheStorage';
import { formatPeso } from '../lib/formatters';

export const COMPARISON_CATEGORIES: Category[] = ['CPU', 'GPU', 'RAM', 'Motherboard', 'PSU'];

interface ComparisonViewProps {
  onSelectProduct?: (category: string, product: Product) => void;
  navigateTo?: (page: PageId) => void;
  initialCategory?: string;
  initialProduct?: Product | null;
  authVM?: ReturnType<typeof useAuthViewModel>;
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

const PRIORITY_SPEC_KEYS: Record<string, string[]> = {
  CPU: [
    'Socket',
    'Architecture / Gen',
    'Series Tier',
    'Integrated Graphics',
    'Packaging',
    'Special Features',
    'Warranty',
  ],
  GPU: [
    'GPU Chipset',
    'VRAM',
    'Memory Type',
    'Memory Bus Width',
    'Cooling Solution',
    'Display Outputs',
    'Warranty',
  ],
  Motherboard: [
    'Chipset',
    'Socket',
    'Memory Type',
    'Form Factor',
    'Wireless Networking',
    'Special Features',
    'Warranty',
  ],
  RAM: [
    'Capacity',
    'Memory Generation',
    'Speed / Frequency',
    'Heat Spreader',
    'Form Factor',
    'Warranty',
  ],
  PSU: [
    'Rated Wattage',
    'Efficiency Rating',
    'Cable Modularity',
    'PCIe 5.0 / ATX 3.0',
    'Form Factor',
    'Warranty',
  ],
};

export function extractEnhancedSpecs(product: Product): Record<string, string> {
  const name = product.name;
  const category = product.category;
  const raw = product.specs || {};
  const specs: Record<string, string> = { ...raw };

  const warrantyMatch = name.match(/(\d+\s*(?:Year|Month|Day)s?|\bLifetime\b|\bNo Warranty\b)\s*Warranty/i);
  if (warrantyMatch && !specs['Warranty']) {
    specs['Warranty'] = warrantyMatch[1].trim();
  }

  if (category === 'CPU') {
    if (!specs['Socket']) {
      if (/RYZEN\s*[3579]?\s*[12345]\d{3}/i.test(name)) specs['Socket'] = 'AM4';
      else if (/RYZEN\s*[3579]?\s*[789]\d{3}/i.test(name)) specs['Socket'] = 'AM5';
      else if (/\bI[3579][\s-]?1[234]\d{3}/i.test(name)) specs['Socket'] = 'LGA1700';
      else if (/\bI[3579][\s-]?1[01]\d{3}/i.test(name)) specs['Socket'] = 'LGA1200';
    }
    if (!specs['Architecture / Gen']) {
      if (/RYZEN\s*[3579]?\s*9\d{3}/i.test(name)) specs['Architecture / Gen'] = 'Zen 5 (Ryzen 9000)';
      else if (/RYZEN\s*[3579]?\s*8\d{3}/i.test(name)) specs['Architecture / Gen'] = 'Zen 4 / Phoenix (Ryzen 8000)';
      else if (/RYZEN\s*[3579]?\s*7\d{3}/i.test(name)) specs['Architecture / Gen'] = 'Zen 4 (Ryzen 7000)';
      else if (/RYZEN\s*[3579]?\s*5\d{3}/i.test(name)) specs['Architecture / Gen'] = 'Zen 3 (Ryzen 5000)';
      else if (/RYZEN\s*[3579]?\s*3\d{3}/i.test(name)) specs['Architecture / Gen'] = 'Zen 2 (Ryzen 3000)';
      else if (/RYZEN\s*[3579]?\s*1\d{3}/i.test(name)) specs['Architecture / Gen'] = 'Zen (Ryzen 1000)';
      else if (/\bI[3579][\s-]?14\d{3}/i.test(name)) specs['Architecture / Gen'] = 'Raptor Lake Refresh (14th Gen)';
      else if (/\bI[3579][\s-]?13\d{3}/i.test(name)) specs['Architecture / Gen'] = 'Raptor Lake (13th Gen)';
      else if (/\bI[3579][\s-]?12\d{3}/i.test(name)) specs['Architecture / Gen'] = 'Alder Lake (12th Gen)';
      else if (/\bI[3579][\s-]?1[01]\d{3}/i.test(name)) specs['Architecture / Gen'] = '10th / 11th Gen Core';
    }
    if (!specs['Series Tier']) {
      if (/RYZEN\s*9|\bI9\b/i.test(name)) specs['Series Tier'] = 'Flagship / Enthusiast';
      else if (/RYZEN\s*7|\bI7\b/i.test(name)) specs['Series Tier'] = 'High-End Performance';
      else if (/RYZEN\s*5|\bI5\b/i.test(name)) specs['Series Tier'] = 'Mid-Range Mainstream';
      else if (/RYZEN\s*3|\bI3\b/i.test(name)) specs['Series Tier'] = 'Entry-Level / Budget';
    }
    if (!specs['Integrated Graphics']) {
      if (/RYZEN\s*[3579]?\s*\d{4}G/i.test(name)) specs['Integrated Graphics'] = 'Yes (Radeon Graphics)';
      else if (/\bI[3579][\s-]?\d{4,5}F\b/i.test(name)) specs['Integrated Graphics'] = 'No (Requires discrete GPU)';
      else if (/\bI[3579][\s-]?\d{4,5}\b/i.test(name)) specs['Integrated Graphics'] = 'Yes (Intel UHD Graphics)';
      else if (/RYZEN\s*[3579]?\s*[79]\d{3}/i.test(name)) specs['Integrated Graphics'] = 'Yes (Basic RDNA2 display out)';
      else if (/RYZEN/i.test(name)) specs['Integrated Graphics'] = 'No (Requires discrete GPU)';
    }
    if (!specs['Packaging']) {
      if (/\bBox\b/i.test(name)) specs['Packaging'] = 'Retail Box (With Cooler)';
      else if (/\bTray\b/i.test(name)) specs['Packaging'] = 'Tray / OEM (Processor Only)';
    }
    if (!specs['Special Features']) {
      if (/X3D/i.test(name)) specs['Special Features'] = '3D V-Cache (Gaming Focus)';
      else if (/\bK\b/i.test(name)) specs['Special Features'] = 'Unlocked Multiplier (Overclockable)';
      else if (/\bX\b/i.test(name)) specs['Special Features'] = 'High Boost Clocks (Precision Boost)';
    }
  } else if (category === 'GPU') {
    if (!specs['GPU Chipset']) {
      const match = name.match(/(RTX\s*\d{4}(?:\s*Ti|\s*SUPER)?|RX\s*\d{4}(?:\s*XT|\s*GRE)?|GTX\s*\d{4})/i);
      if (match) specs['GPU Chipset'] = match[0].toUpperCase();
    }
    if (!specs['VRAM']) {
      const vram = name.match(/(\d+)\s*GB/i);
      if (vram) specs['VRAM'] = vram[1] + 'GB';
    }
    if (!specs['Memory Type']) {
      const gddr = name.match(/GDDR\d[Xx]?/i);
      if (gddr) specs['Memory Type'] = gddr[0].toUpperCase();
    }
    if (!specs['Memory Bus Width']) {
      const bus = name.match(/(\d+)\s*BIT/i);
      if (bus) specs['Memory Bus Width'] = bus[1] + '-bit';
    }
    if (!specs['Cooling Solution']) {
      if (/Dual|2\s*Fan/i.test(name)) specs['Cooling Solution'] = 'Dual Fan';
      else if (/Triple|3\s*Fan|Holo|Gaming\s*OC/i.test(name)) specs['Cooling Solution'] = 'Triple Fan / Heavy-Duty';
      else if (/Single|1\s*Fan/i.test(name)) specs['Cooling Solution'] = 'Single Fan';
    }
    if (!specs['Display Outputs']) {
      const dp = name.match(/(\d+)[x-]?DP/i);
      const hdmi = name.match(/(\d*)[x-]?HDMI/i);
      if (dp || hdmi) {
        const parts = [];
        if (dp) parts.push(dp[1] + 'x DisplayPort');
        if (hdmi) parts.push((hdmi[1] || '1') + 'x HDMI');
        specs['Display Outputs'] = parts.join(', ');
      }
    }
  } else if (category === 'Motherboard') {
    if (!specs['Chipset']) {
      const chip = name.toUpperCase().match(/\b([ABHQWXZ][0-9]{3}[AE]?)(?=[MI]?(?:[^A-Z0-9]|$))/);
      if (chip) specs['Chipset'] = chip[1];
    }
    if (!specs['Form Factor']) {
      if (/[A-Z]\d{3}M|M-|\bMicro-?ATX\b|\bM\b/i.test(name)) specs['Form Factor'] = 'Micro-ATX';
      else if (/[A-Z]\d{3}I|\bMini-?ITX\b|\bITX\b/i.test(name)) specs['Form Factor'] = 'Mini-ITX';
      else specs['Form Factor'] = 'ATX';
    }
    if (!specs['Wireless Networking']) {
      if (/WIFI|WI-FI|\bAX\b|\bAC\b/i.test(name)) specs['Wireless Networking'] = 'Yes (Onboard Wi-Fi & Bluetooth)';
      else specs['Wireless Networking'] = 'No (Gigabit Ethernet Only)';
    }
    if (!specs['Special Features']) {
      if (/PROJECT\s*ZERO/i.test(name)) specs['Special Features'] = 'Back-Connect Hidden Cables';
      else if (/AORUS|ROG|STRIX|TUF/i.test(name)) specs['Special Features'] = 'Premium VRM & Armor';
      else if (/2SLOT/i.test(name)) specs['Special Features'] = 'Compact Dual Memory Slots';
    }
  } else if (category === 'RAM') {
    if (!specs['Capacity']) {
      const cap = name.match(/(\d+)\s*GB/i);
      if (cap) specs['Capacity'] = cap[1] + 'GB';
    }
    if (!specs['Memory Generation']) {
      const ddr = name.match(/DDR[345]/i);
      if (ddr) specs['Memory Generation'] = ddr[0].toUpperCase();
    }
    if (!specs['Speed / Frequency']) {
      if (specs['Speed']) {
        specs['Speed / Frequency'] = specs['Speed'];
      } else {
        const speed = name.match(/(\d{4})\s*(?:MHz|Mhz)?/);
        if (speed && Number(speed[1]) >= 1333 && Number(speed[1]) <= 8000) {
          specs['Speed / Frequency'] = (specs['Memory Generation'] || 'DDR') + '-' + speed[1];
        }
      }
    }
    delete specs['Speed'];

    if (!specs['Heat Spreader']) {
      if (/Heatsink|Fury Beast|Storming|Gold with Heatsink/i.test(name)) specs['Heat Spreader'] = 'Aluminum Heat Spreader Included';
      else if (/Value|KVR/i.test(name)) specs['Heat Spreader'] = 'Standard PCB (No Heat Spreader)';
    }
    if (!specs['Form Factor']) {
      specs['Form Factor'] = 'Desktop UDIMM (288-pin)';
    }
  } else if (category === 'PSU') {
    if (!specs['Rated Wattage']) {
      if (specs['Wattage']) {
        specs['Rated Wattage'] = specs['Wattage'];
        delete specs['Wattage'];
      } else {
        const m = name.match(/(\d{3,4})\s*(?:Watts?|W\b)/i) || name.match(/\b[A-Za-z]+(\d{3,4})[A-Za-z]*/);
        if (m) {
          const num = Number(m[1]);
          if (num >= 300 && num <= 2000) specs['Rated Wattage'] = num + 'W';
        }
      }
    }
    if (!specs['Efficiency Rating']) {
      if (/Ordinary|Intelligent/i.test(name)) specs['Efficiency Rating'] = 'Standard / Non-80+';
      else if (/Gold/i.test(name)) specs['Efficiency Rating'] = '80+ Gold';
      else if (/Bronze/i.test(name)) specs['Efficiency Rating'] = '80+ Bronze';
      else if (/White/i.test(name)) specs['Efficiency Rating'] = '80+ White';
      else if (/Platinum/i.test(name)) specs['Efficiency Rating'] = '80+ Platinum';
      else specs['Efficiency Rating'] = 'Standard / True Rated';
    }
    if (!specs['Cable Modularity']) {
      if (specs['Modular']) {
        specs['Cable Modularity'] = specs['Modular'];
        delete specs['Modular'];
      } else if (/Semi-?Modular/i.test(name)) specs['Cable Modularity'] = 'Semi-Modular';
      else if (/Fully-?Modular|Full\s*Modular/i.test(name)) specs['Cable Modularity'] = 'Fully Modular';
      else if (/Non-?Modular/i.test(name)) specs['Cable Modularity'] = 'Non-Modular (Fixed Cables)';
      else specs['Cable Modularity'] = 'Non-Modular (Fixed Cables)';
    }
    if (!specs['PCIe 5.0 / ATX 3.0']) {
      if (/PCIE5|ATX\s*3/i.test(name)) specs['PCIe 5.0 / ATX 3.0'] = 'Yes (12VHPWR Ready)';
      else specs['PCIe 5.0 / ATX 3.0'] = 'Standard PCIe 8-Pin';
    }
    if (!specs['Form Factor']) {
      specs['Form Factor'] = 'Standard ATX';
    }
  }

  return specs;
}

export function cleanPartName(name: string, brand?: string): string {
  if (!name) return '';
  let cleaned = name.trim();
  // Strip category prefixes like "(CPU) " or "[CPU] "
  cleaned = cleaned.replace(/^[([][A-Za-z0-9_ -]+[)\]]\s*/i, '');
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
                      <span className="comp-suggestion-price">{formatPeso(product.price)}</span>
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

export const ComparisonView: React.FC<ComparisonViewProps> = ({
  onSelectProduct,
  navigateTo,
  initialCategory,
  initialProduct,
  authVM,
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
  const [showCompAiAuth, setShowCompAiAuth] = useState(false);

  // Initialize catalog and category
  useEffect(() => {
    if (initialCategory && COMPARISON_CATEGORIES.includes(initialCategory as Category)) {
      setCompCategory(initialCategory as Category);
    }

    if (initialProduct) {
      setPartA(initialProduct);
      setTextA(productLabel(initialProduct));
      if (initialProduct.category && COMPARISON_CATEGORIES.includes(initialProduct.category as Category)) {
        setCompCategory(initialProduct.category as Category);
      }
    }
  }, [initialCategory, initialProduct]);

  // Load catalog
  useEffect(() => {
    let cancelled = false;
    setCatalogLoading(true);
    fetchCatalog().then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        console.error('[ComparisonView] failed to load catalog:', error);
        setCatalogLoading(false);
        return;
      }
      setCatalog(data ?? []);
      setCatalogLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const categoryProducts = catalog.filter((p) => p.category === compCategory);

  const handleCategoryChange = (cat: Category) => {
    if (cat === compCategory || !COMPARISON_CATEGORIES.includes(cat)) return;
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
    setShowCompAiAuth(false);
  };

  const enhancedSpecsA = partA ? extractEnhancedSpecs(partA) : {};
  const enhancedSpecsB = partB ? extractEnhancedSpecs(partB) : {};

  const handleGenerateAiComparison = async () => {
    if (!authVM?.isLoggedIn) {
      setShowCompAiAuth(true);
      return;
    }
    setShowCompAiAuth(false);
    if (!partA || !partB) return;
    setCompAiLoading(true);
    try {
      const explanation = await explainComparison({
        category: compCategory,
        partA: { ...partA, specs: enhancedSpecsA },
        partB: { ...partB, specs: enhancedSpecsB },
        useCase: 'Gaming, Video Editing, and Intensive Creative Workloads',
      });
      setCompAi(explanation);
    } catch (err) {
      console.error('[ComparisonView] AI comparison error:', err);
    } finally {
      setCompAiLoading(false);
    }
  };

  const handleUseInBuilder = (product: Product) => {
    onSelectProduct?.(product.category, product);
    navigateTo?.('builder');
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

  const priorityKeys = PRIORITY_SPEC_KEYS[compCategory] || [];
  const combinedRawKeys = partA && partB
    ? Array.from(new Set([...Object.keys(enhancedSpecsA), ...Object.keys(enhancedSpecsB)]))
    : [];
  const allSpecKeys = [
    ...priorityKeys.filter((k) => combinedRawKeys.includes(k)),
    ...combinedRawKeys.filter((k) => !priorityKeys.includes(k)),
  ];

  const compAiBtn = getAiActionButtonState({
    loading: compAiLoading,
    data: compAi,
    idleLabel: 'Analyze Comparison with Gemini',
    loadingLabel: 'Analyzing…',
    loadedLabel: 'Analysis Loaded',
    retryLabel: 'Retry Analysis',
  });

  return (
    <div className="comparison-view">
      <section className="comparison-head">
        <h1 className="page-title">Comparison</h1>
        <p className="page-desc">
          Compare PC components side-by-side with live specs, pricing differences, benchmark metrics, and AI insights.
        </p>
      </section>

      <div className="comparison-content">
        {/* Category Selector Pills */}
        <div className="comp-category-pills" role="tablist" aria-label="Component category">
          {COMPARISON_CATEGORIES.map((cat) => (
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

        {/* Product Pickers Card */}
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
                  <div className="comp-price-val">{formatPeso(partA.price)}</div>
                  <div className="comp-diff-tag">
                    {priceDiff === 0 ? (
                      <span className="comp-diff-badge neutral">Same price</span>
                    ) : priceDiff > 0 ? (
                      <span className="comp-diff-badge cheaper">
                        {formatPeso(Math.abs(priceDiff))} cheaper (-{pricePercentDiff}%)
                      </span>
                    ) : (
                      <span className="comp-diff-badge pricier">
                        {formatPeso(Math.abs(priceDiff))} more (+{pricePercentDiff}%)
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

                {onSelectProduct && (
                  <button
                    type="button"
                    className="comp-btn comp-btn-builder"
                    onClick={() => handleUseInBuilder(partA)}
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
                  <div className="comp-price-val">{formatPeso(partB.price)}</div>
                  <div className="comp-diff-tag">
                    {priceDiff === 0 ? (
                      <span className="comp-diff-badge neutral">Same price</span>
                    ) : priceDiff < 0 ? (
                      <span className="comp-diff-badge cheaper">
                        {formatPeso(Math.abs(priceDiff))} cheaper (-{pricePercentDiff}%)
                      </span>
                    ) : (
                      <span className="comp-diff-badge pricier">
                        {formatPeso(Math.abs(priceDiff))} more (+{pricePercentDiff}%)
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

                {onSelectProduct && (
                  <button
                    type="button"
                    className="comp-btn comp-btn-builder"
                    onClick={() => handleUseInBuilder(partB)}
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
                  disabled={compAiBtn.disabled}
                >
                  {compAiBtn.label}
                </button>
              </div>

              {showCompAiAuth && !authVM?.isLoggedIn && (
                <div className="comp-auth-gate-banner">
                  <div className="comp-auth-gate-text">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8ca0ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                    <span>Please log in or create an account to access Gemini AI side-by-side component analysis and buyer recommendations.</span>
                  </div>
                  <button
                    type="button"
                    className="comp-auth-gate-link"
                    onClick={() => navigateTo?.('login')}
                  >
                    Log in / Sign up
                  </button>
                </div>
              )}

              {compAiLoading && (
                <div className="comp-ai-explanation">
                  <span className="comp-ai-loading">Analyzing architectural differences, performance benchmarks, and pricing trade-offs…</span>
                </div>
              )}

              {compAi && !compAiLoading && (
                <div className="comp-ai-explanation comp-ai-explanation-full">
                  <p style={{ margin: '0 0 10px', fontSize: '14px', lineHeight: 1.6 }}>
                    {compAi.comparisonSummary} {compAi.specTradeoffs}
                  </p>
                  <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.6 }}>
                    {compAi.pricePerformanceVerdict} {compAi.recommendation}
                  </p>
                </div>
              )}
            </div>

            {/* Detailed Spec Comparison Table */}
            <div className="comp-specs-card">
              <h3 className="comp-card-title">Technical Specifications</h3>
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
                      <td className="comp-spec-label">Brand</td>
                      <td>{partA.brand || '—'}</td>
                      <td>{partB.brand || '—'}</td>
                    </tr>
                    <tr>
                      <td className="comp-spec-label">Price</td>
                      <td>{formatPeso(partA.price)}</td>
                      <td>{formatPeso(partB.price)}</td>
                    </tr>
                    {hasBenchmarks && (
                      <tr>
                        <td className="comp-spec-label">Benchmark Score</td>
                        <td>{partA.benchmarkScore} pts</td>
                        <td>{partB.benchmarkScore} pts</td>
                      </tr>
                    )}
                    {allSpecKeys.map((key) => {
                      const valA = enhancedSpecsA[key] !== undefined ? String(enhancedSpecsA[key]) : '—';
                      const valB = enhancedSpecsB[key] !== undefined ? String(enhancedSpecsB[key]) : '—';
                      const isDifferent = valA !== valB && valA !== '—' && valB !== '—';

                      return (
                        <tr key={key} className={isDifferent ? 'comp-row-diff' : ''}>
                          <td className="comp-spec-label">{key}</td>
                          <td className={isDifferent ? 'comp-val-highlight' : ''}>{valA}</td>
                          <td className={isDifferent ? 'comp-val-highlight' : ''}>{valB}</td>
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
                  <span className="comp-load-label">Performance Comparison</span>
                  <p className="comp-card-text" style={{ marginTop: '8px' }}>
                    {hasBenchmarks ? (
                      scoreDiff === 0 ? (
                        <>Both components achieve identical benchmark ratings ({partA.benchmarkScore} pts).</>
                      ) : scoreDiff < 0 ? (
                        <>
                          <strong>{productLabel(partA)}</strong> scores{' '}
                          <strong>{Math.abs(scoreDiff)} pts (+{scorePercentDiff}%)</strong> higher in benchmark performance.
                        </>
                      ) : (
                        <>
                          <strong>{productLabel(partB)}</strong> scores{' '}
                          <strong>{scoreDiff} pts (+{scorePercentDiff}%)</strong> higher in benchmark performance.
                        </>
                      )
                    ) : (
                      'Benchmark comparison is unavailable for this category. Compare technical clock speeds, architectural generations, and interfaces above.'
                    )}
                  </p>
                </div>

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

      <style>{`
        .comparison-view {
          position: relative;
          width: 100%;
          min-height: 100vh;
          color: #FFFFFF;
          box-sizing: border-box;
          padding: 0 64px 96px;
        }

        .comparison-view::before {
          content: "";
          position: fixed;
          inset: 0;
          z-index: -1;
          background-image: url(${bgImage});
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
        }

        .comparison-head {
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

        .comparison-content {
          display: flex;
          flex-direction: column;
          gap: 24px;
          width: 100%;
          max-width: 1200px;
          margin: 0 auto;
        }

        .comp-category-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
        }

        .comp-category-pill {
          padding: 10px 20px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: transparent;
          color: rgba(255, 255, 255, 0.7);
          font-family: inherit;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .comp-category-pill:hover {
          color: #FFFFFF;
          border-color: rgba(255, 255, 255, 0.3);
          background: rgba(255, 255, 255, 0.05);
        }

        .comp-category-pill.active {
          color: #FFFFFF;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          border-color: transparent;
          box-shadow: 0 0 16px rgba(18, 0, 183, 0.35);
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
          padding: 48px 24px;
          text-align: center;
        }

        .comp-result-empty {
          font-size: 15px;
          color: rgba(255, 255, 255, 0.55);
          line-height: 1.6;
          max-width: 600px;
          margin: 0 auto;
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
          height: 180px;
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
          font-size: 20px;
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

        .comp-auth-gate-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          margin-top: 14px;
          padding: 12px 16px;
          background: rgba(140, 160, 255, 0.08);
          border: 1px solid rgba(140, 160, 255, 0.3);
          border-radius: 10px;
          font-size: 13px;
          color: rgba(255, 255, 255, 0.9);
        }

        .comp-auth-gate-text {
          display: flex;
          align-items: center;
          gap: 10px;
          flex: 1;
          min-width: 240px;
        }

        .comp-auth-gate-link {
          background: linear-gradient(135deg, #4f46e5, #7c3aed);
          border: none;
          color: #ffffff;
          padding: 8px 16px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
          transition: filter 0.15s ease;
        }

        .comp-auth-gate-link:hover {
          filter: brightness(1.15);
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

        /* ---------- Tablet ---------- */
@media (max-width: 860px) {
  .comparison-view {
    padding: 0 32px 64px;
  }

  .page-title {
    font-size: 48px;
    margin-top: 24px;
  }

  .comp-pickers-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .comp-swap-col {
    padding: 4px 0;
  }

  .comp-cards-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .comp-th-label {
    width: 32%;
  }

  .comp-th-val {
    width: 34%;
  }
}

/* ---------- Mobile: font sizes 12 / 15 / 18 / 24 / 32 ---------- */
@media (max-width: 600px) {
  .comparison-view {
    padding: 0 20px 56px;
  }

  .comparison-head {
    margin-bottom: 20px;
  }

  .page-title {
    font-size: 32px;
    margin: 20px 0 8px;
  }

  .page-desc {
    font-size: 15px;
  }

  .comparison-content {
    gap: 16px;
  }

  /* --- Category pills --- */
  .comp-category-pills {
    gap: 8px;
  }

  .comp-category-pill {
    font-size: 12px;
    padding: 8px 14px;
  }

  /* --- Pickers --- */
  .comp-selection-card {
    padding: 18px 16px;
  }

  .comp-pickers-row {
    gap: 12px;
  }

  .comp-field-label {
    font-size: 12px;
  }

  .comp-search-select {
    font-size: 15px;
    padding: 10px 12px;
  }

  .comp-suggestion-title {
    font-size: 15px;
  }

  .comp-suggestion-meta,
  .comp-search-suggestion-empty {
    font-size: 12px;
  }

  .comp-swap-btn {
    width: 40px;
    height: 40px;
    transform: rotate(90deg);          /* arrows point up/down when pickers are stacked */
  }

  .comp-swap-btn:hover:not(:disabled) {
    transform: rotate(270deg);
  }

  .comp-controls-footer {
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 14px;
  }

  .comp-catalog-count {
    font-size: 12px;
  }

  .comp-clear-btn {
    font-size: 12px;
  }

  /* --- Empty state --- */
  .comp-empty-card {
    padding: 32px 16px;
  }

  .comp-result-empty {
    font-size: 15px;
  }

  /* --- Component cards --- */
  .comp-cards-grid {
    gap: 16px;
  }

  .comp-part-card {
    padding: 18px 16px;
    gap: 14px;
  }

  .comp-part-badge,
  .comp-stock-tag,
  .comp-load-label,
  .comp-advantage-tag,
  .comp-diff-badge {
    font-size: 12px;
  }

  .comp-part-img-wrap {
    height: 150px;
  }

  .comp-part-placeholder {
    font-size: 15px;
  }

  .comp-part-name {
    font-size: 18px;
  }

  .comp-price-val {
    font-size: 24px;
  }

  .comp-score-num {
    font-size: 15px;
  }

  .comp-btn-builder,
  .comp-btn {
    font-size: 15px;
  }

  .comp-btn-builder {
    padding: 12px 16px;
  }

  /* --- AI analysis --- */
  .comp-ai-card,
  .comp-specs-card,
  .comp-verdict-card {
    padding: 18px 16px;
  }

  .comp-card-title {
    font-size: 18px;
  }

  .comp-card-text {
    font-size: 15px;
  }

  .comp-ai-header {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
  }

  .comp-ai-btn {
    width: 100%;
    font-size: 15px;
    padding: 12px;
    white-space: normal;
  }

  .comp-auth-gate-banner {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }

  .comp-auth-gate-link {
    width: 100%;
    text-align: center;
  }

  /* these two sit inside inline styles in the JSX, so !important is needed */
  .comp-ai-card .comp-card-text {
    font-size: 12px !important;
  }

  .comp-ai-explanation {
    font-size: 15px;
    padding: 10px 12px;
  }

  .comp-ai-explanation-full p {
    font-size: 15px !important;
  }

  /* --- Specs table (stays 3 columns, text wraps instead of scrolling) --- */
  .comp-table th {
    font-size: 12px;
    padding: 10px 8px;
    overflow-wrap: anywhere;
  }

  .comp-table td {
    font-size: 12px;
    padding: 10px 8px;
    overflow-wrap: anywhere;
  }

  .comp-th-label {
    width: 28%;
  }

  .comp-th-val {
    width: 36%;
  }

  /* --- Takeaways --- */
  .comp-verdict-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }

  .comp-verdict-item {
    padding: 14px;
  }
}
      `}</style>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import bgImage from '../assets/main bg.png';
import { supabase } from '../lib/supabaseClient';
import { estimatePerformanceScore, getPerformanceTier, PERFORMANCE_TIERS } from '../shared/performanceScore';
import { fetchCatalog } from '../shared/catalog';
import { PART_CATEGORIES, type Category, type Product } from '../models/ProductModel';
import {
  explainPerformance,
  explainWattage,
  explainComparison,
  type PerformanceExplanationResponse,
  type WattageExplanationResponse,
  type ComparisonExplanationResponse,
} from '../lib/geminiService';

interface PartOption {
  id: string;
  label: string;
  benchmarkScore: number;
}

interface PerformanceResult {
  cpuScore: number;
  gpuScore: number;
  performanceScore: number;
}

type FieldKey = 'cpu' | 'gpu';
type CalculatorTab = 'performance' | 'wattage' | 'comparison';

interface PcPartRow {
  pcpart_id: string;
  pcpart_name: string;
  pcpart_category: string | null;
  pcpart_benchmark_score: number | null;
}

interface PsuOption {
  id: string;
  name: string;
  capacity: number;
}

const FIELD_META: Record<FieldKey, { label: string; placeholder: string; category: string }> = {
  cpu: { label: 'CPU', placeholder: 'Choose a CPU...', category: 'CPU' },
  gpu: { label: 'GPU', placeholder: 'Choose a GPU...', category: 'GPU' },
};

interface SearchSelectProps {
  field: FieldKey;
  options: PartOption[];
  value: string;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onTyping: (value: string) => void;
  onSelect: (option: PartOption) => void;
}

const SearchSelect: React.FC<SearchSelectProps> = ({ field, options, value, isOpen, onOpen, onClose, onTyping, onSelect }) => {
  const meta = FIELD_META[field];
  const query = value.trim().toLowerCase();
  const suggestions = query ? options.filter((o) => o.label.toLowerCase().includes(query)) : options;

  return (
    <>
      <label className="field-label">{meta.label}</label>
      <div className="search-select-wrap">
        <input
          type="text"
          className="search-select"
          value={value}
          placeholder={meta.placeholder}
          onFocus={onOpen}
          onChange={(e) => onTyping(e.target.value)}
          onBlur={() => setTimeout(onClose, 120)}
        />
        {isOpen && suggestions.length > 0 && (
          <div className="search-suggestions">
            {suggestions.map((option) => (
              <div
                key={option.id}
                className="search-suggestion-item"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(option);
                }}
              >
                {option.label}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
};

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
        const full = `${o.brand ? `${o.brand} ` : ''}${o.name}`.toLowerCase();
        return full.includes(query);
      })
    : options;

  return (
    <div className="product-search-select-wrap">
      <label className="field-label">{label}</label>
      <div className="search-select-wrap">
        <input
          type="text"
          className="search-select"
          value={value}
          placeholder={placeholder}
          onFocus={onOpen}
          onChange={(e) => onTyping(e.target.value)}
          onBlur={() => setTimeout(onClose, 140)}
        />
        {isOpen && (
          <div className="search-suggestions">
            {suggestions.length === 0 ? (
              <div className="search-suggestion-empty">No components found</div>
            ) : (
              suggestions.slice(0, 40).map((product) => {
                const isSelected = selectedId === product.id;
                return (
                  <div
                    key={product.id}
                    className={`search-suggestion-item comp-suggestion-item${isSelected ? ' selected' : ''}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelect(product);
                    }}
                  >
                    <div className="comp-suggestion-title">
                      {product.brand ? `${product.brand} ` : ''}{product.name}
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

export const CalculatorView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<CalculatorTab>('performance');
  const [catalog, setCatalog] = useState<Record<FieldKey, PartOption[]>>({ cpu: [], gpu: [] });
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [selected, setSelected] = useState<Record<FieldKey, PartOption | null>>({ cpu: null, gpu: null });
  const [text, setText] = useState<Record<FieldKey, string>>({ cpu: '', gpu: '' });
  const [openField, setOpenField] = useState<FieldKey | null>(null);
  const [result, setResult] = useState<PerformanceResult | null>(null);
  const [wattageInput, setWattageInput] = useState({ cpu: '', gpu: '', system: '' });
  const [psuInventory, setPsuInventory] = useState<PsuOption[]>([]);

  // Comparison Module State
  const [compCategory, setCompCategory] = useState<Category>('CPU');
  const [compCatalog, setCompCatalog] = useState<Product[]>([]);
  const [compCatalogLoading, setCompCatalogLoading] = useState(false);
  const [partA, setPartA] = useState<Product | null>(null);
  const [partB, setPartB] = useState<Product | null>(null);
  const [textA, setTextA] = useState('');
  const [textB, setTextB] = useState('');
  const [openSelectA, setOpenSelectA] = useState(false);
  const [openSelectB, setOpenSelectB] = useState(false);
  // AI Explanation States for all 3 calculator modules
  const [perfAi, setPerfAi] = useState<PerformanceExplanationResponse | null>(null);
  const [perfAiLoading, setPerfAiLoading] = useState(false);

  const [wattageAi, setWattageAi] = useState<WattageExplanationResponse | null>(null);
  const [wattageAiLoading, setWattageAiLoading] = useState(false);

  const [compAi, setCompAi] = useState<ComparisonExplanationResponse | null>(null);
  const [compAiLoading, setCompAiLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setCatalogLoading(true);
    supabase
      .from('nb_pcparts')
      .select('pcpart_id, pcpart_name, pcpart_category, pcpart_benchmark_score')
      .eq('pcpart_is_published', true)
      .in('pcpart_category', ['CPU', 'GPU'])
      .not('pcpart_benchmark_score', 'is', null)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.error('[CalculatorView] failed to load catalog:', error);
          setCatalogLoading(false);
          return;
        }
        const rows = (data ?? []) as PcPartRow[];
        const toOption = (row: PcPartRow): PartOption => ({
          id: row.pcpart_id,
          label: row.pcpart_name,
          benchmarkScore: row.pcpart_benchmark_score as number,
        });
        setCatalog({
          cpu: rows.filter((r) => r.pcpart_category === 'CPU').map(toOption),
          gpu: rows.filter((r) => r.pcpart_category === 'GPU').map(toOption),
        });
        setCatalogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchCatalog({ categories: ['PSU'] }).then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        console.error('[CalculatorView] failed to load PSU inventory:', error);
        return;
      }
      const inventory = (data ?? [])
        .map((product) => {
          const wattage = Object.values(product.specs).join(' ').match(/(\d{3,4})\s*W(?:atts?)?/i);
          return wattage ? { id: product.id, name: product.name, capacity: Number(wattage[1]) } : null;
        })
        .filter((product): product is PsuOption => product !== null)
        .sort((a, b) => a.capacity - b.capacity);
      setPsuInventory(inventory);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const canGenerate = selected.cpu !== null && selected.gpu !== null;

  const currentTier = result ? getPerformanceTier(result.performanceScore) : null;
  const isImbalanced = result
    ? Math.min(result.cpuScore, result.gpuScore) / Math.max(result.cpuScore, result.gpuScore) < 0.6
    : false;

  const handleTyping = (field: FieldKey, value: string) => {
    setText((prev) => ({ ...prev, [field]: value }));
    setOpenField(field);
    setPerfAi(null);
    if (value.trim() === '') {
      setSelected((prev) => ({ ...prev, [field]: null }));
      return;
    }
    const match = catalog[field].find((o) => o.label.toLowerCase() === value.toLowerCase());
    if (match) setSelected((prev) => ({ ...prev, [field]: match }));
  };

  const handleSelect = (field: FieldKey, option: PartOption) => {
    setSelected((prev) => ({ ...prev, [field]: option }));
    setText((prev) => ({ ...prev, [field]: option.label }));
    setOpenField(null);
    setPerfAi(null);
  };

  const handleGenerate = () => {
    if (!selected.cpu || !selected.gpu) return;
    setPerfAi(null);
    setResult({
      cpuScore: selected.cpu.benchmarkScore,
      gpuScore: selected.gpu.benchmarkScore,
      performanceScore: Math.round(estimatePerformanceScore(selected.cpu.benchmarkScore, selected.gpu.benchmarkScore)),
    });
  };

  const handleClear = () => {
    setSelected({ cpu: null, gpu: null });
    setText({ cpu: '', gpu: '' });
    setOpenField(null);
    setResult(null);
    setPerfAi(null);
  };

  const handleExplainPerformance = async () => {
    if (!result || !selected.cpu || !selected.gpu || !currentTier) return;
    setPerfAiLoading(true);
    try {
      const balanceRatio = Math.min(result.cpuScore, result.gpuScore) / Math.max(result.cpuScore, result.gpuScore);
      const weaker = result.cpuScore < result.gpuScore ? 'CPU' : 'GPU';
      const explanation = await explainPerformance({
        cpuName: selected.cpu.label,
        cpuScore: result.cpuScore,
        gpuName: selected.gpu.label,
        gpuScore: result.gpuScore,
        performanceScore: result.performanceScore,
        balanceRatio,
        tierLabel: currentTier.label,
        weakerComponent: weaker,
        isImbalanced,
      });
      setPerfAi(explanation);
    } catch (err) {
      console.error('[CalculatorView] Performance AI error:', err);
    } finally {
      setPerfAiLoading(false);
    }
  };

  const totalWattage = Number(wattageInput.cpu || 0) + Number(wattageInput.gpu || 0) + Number(wattageInput.system || 0);
  const calculatedTDP = Math.ceil((totalWattage * 1.2) / 50) * 50;
  const hasCalculatedWattage = Object.values(wattageInput).some((value) => value !== '');
  const suitablePsuInventory = psuInventory.filter((product) => product.capacity >= calculatedTDP);
  const recommendedPsu = suitablePsuInventory[0] ?? null;

  const updateWattage = (field: keyof typeof wattageInput, value: string) => {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 3);
    setWattageInput((previous) => ({ ...previous, [field]: digitsOnly }));
    setWattageAi(null);
  };

  const handleExplainWattage = async () => {
    if (!hasCalculatedWattage || totalWattage <= 0) return;
    setWattageAiLoading(true);
    try {
      const explanation = await explainWattage({
        cpuWattage: Number(wattageInput.cpu || 0),
        gpuWattage: Number(wattageInput.gpu || 0),
        systemWattage: Number(wattageInput.system || 0),
        totalRawWattage: totalWattage,
        calculatedTDPWithHeadroom: calculatedTDP,
        recommendedPsu: recommendedPsu
          ? {
              name: recommendedPsu.name,
              capacity: recommendedPsu.capacity,
              efficiencyRating: '80 PLUS',
            }
          : null,
      });
      setWattageAi(explanation);
    } catch (err) {
      console.error('[CalculatorView] Wattage AI error:', err);
    } finally {
      setWattageAiLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setCompCatalogLoading(true);
    fetchCatalog().then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        console.error('[CalculatorView] failed to load comparison catalog:', error);
        setCompCatalogLoading(false);
        return;
      }
      setCompCatalog(data ?? []);
      setCompCatalogLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const categoryProducts = compCatalog.filter((p) => p.category === compCategory);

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
      (p) => `${p.brand ? `${p.brand} ` : ''}${p.name}`.toLowerCase() === val.toLowerCase() || p.name.toLowerCase() === val.toLowerCase()
    );
    if (match) {
      setPartA(match);
      setCompAi(null);
    }
  };

  const handleSelectPartA = (product: Product) => {
    setPartA(product);
    setTextA(`${product.brand ? `${product.brand} ` : ''}${product.name}`);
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
      (p) => `${p.brand ? `${p.brand} ` : ''}${p.name}`.toLowerCase() === val.toLowerCase() || p.name.toLowerCase() === val.toLowerCase()
    );
    if (match) {
      setPartB(match);
      setCompAi(null);
    }
  };

  const handleSelectPartB = (product: Product) => {
    setPartB(product);
    setTextB(`${product.brand ? `${product.brand} ` : ''}${product.name}`);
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
      console.error('[CalculatorView] AI comparison error:', err);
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
    <div className="calculator-view">
      <div className="calculator-tabs topbar-pill" role="tablist" aria-label="Calculator type">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'performance'}
          className={`calculator-tab${activeTab === 'performance' ? ' active' : ''}`}
          onClick={() => setActiveTab('performance')}
        >
          Performance Estimator
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'wattage'}
          className={`calculator-tab${activeTab === 'wattage' ? ' active' : ''}`}
          onClick={() => setActiveTab('wattage')}
        >
          Wattage Calculator
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'comparison'}
          className={`calculator-tab${activeTab === 'comparison' ? ' active' : ''}`}
          onClick={() => setActiveTab('comparison')}
        >
          Component Comparison
        </button>
      </div>

      <section className="calculator-header">
        <h1 className="page-title">
          {activeTab === 'performance'
            ? 'Performance Estimator'
            : activeTab === 'wattage'
            ? 'Wattage Calculator'
            : 'Component Comparison'}
        </h1>
        <p className="page-desc">
          {activeTab === 'performance'
            ? 'Pick a CPU and GPU to get an estimated combined performance score.'
            : activeTab === 'wattage'
            ? "Calculate your system's total TDP based on your component wattages."
            : 'Compare two components side-by-side to evaluate specifications, pricing, and benchmark performance.'}
        </p>
      </section>

      {activeTab === 'performance' ? (
        <div className="calculator-layout">
        <div className="calculator-col">
          <div className="info-card">
            <h2 className="card-title">Check Laptop Specs</h2>
            <p className="card-text">
              Press <strong>Ctrl + Shift + Esc</strong> to open <strong>Task Manager</strong>, then go to the{' '}
              <strong>Performance tab</strong>. There you'll find your <strong>CPU and GPU</strong> details.
            </p>
          </div>

          <div className="info-card">
            <h2 className="card-title">Choose your parts</h2>

            {catalogLoading && <p className="field-label">Loading catalog…</p>}

            {(['cpu', 'gpu'] as FieldKey[]).map((field) => (
              <SearchSelect
                key={field}
                field={field}
                options={catalog[field]}
                value={text[field]}
                isOpen={openField === field}
                onOpen={() => setOpenField(field)}
                onClose={() => setOpenField((prev) => (prev === field ? null : prev))}
                onTyping={(value) => handleTyping(field, value)}
                onSelect={(option) => handleSelect(field, option)}
              />
            ))}

            <button className="btn btn-primary full-width" onClick={handleGenerate} disabled={!canGenerate}>
              Estimate Performance
            </button>
            <button className="btn btn-ghost full-width" onClick={handleClear}>
              Clear Selection
            </button>
          </div>
        </div>

        <div className="calculator-col">
          <div className="info-card result-card">
            <h2 className="card-title">Result</h2>

            {!result ? (
              <div className="result-empty">Estimate to see results</div>
            ) : (
              <div className="result-filled">
                <div>
                  <span className="result-percentage">{result.performanceScore}</span>
                  <span className="result-label">Estimated performance score</span>
                  {currentTier && (
                    <span className="tier-badge" style={{ borderColor: currentTier.color, color: currentTier.color }}>
                      {currentTier.label}
                    </span>
                  )}
                </div>

                <div className="score-row">
                  <span className="load-label">CPU score</span>
                  <span>{result.cpuScore}</span>
                </div>
                <div className="score-row">
                  <span className="load-label">GPU score</span>
                  <span>{result.gpuScore}</span>
                </div>

                <div className="ai-explanation">
                  Computed as the geometric mean of the CPU and GPU benchmark scores (√(cpu × gpu)) — rewards
                  balanced builds without ignoring the stronger part entirely.
                </div>

                {isImbalanced && (
                  <div className="ai-explanation">
                    CPU ({result.cpuScore}) and GPU ({result.gpuScore}) are far apart — the weaker part is holding
                    the stronger one back. A more evenly matched pair gets more out of the same combined score.
                  </div>
                )}

                {/* AI Performance Analysis */}
                <div className="calc-ai-section">
                  <div className="calc-ai-header">
                    <div>
                      <div className="calc-ai-title">AI Performance Analysis</div>
                      <div className="calc-ai-subtitle">Powered by Gemini · Workload synergy & bottleneck evaluation</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary calc-ai-btn"
                      onClick={handleExplainPerformance}
                      disabled={perfAiLoading}
                    >
                      {perfAiLoading ? 'Analyzing…' : perfAi ? 'Regenerate Analysis' : 'Analyze with Gemini'}
                    </button>
                  </div>

                  {perfAiLoading && (
                    <div className="ai-explanation">
                      <span className="ai-loading">Analyzing pairing balance, geometric mean throughput, and bottleneck limits…</span>
                    </div>
                  )}

                  {!perfAiLoading && perfAi && (
                    <div className="ai-explanation ai-explanation-full">
                      <p style={{ margin: '0 0 8px' }}>
                        {perfAi.performanceSummary} {perfAi.tierAssessment}
                      </p>
                      <p style={{ margin: 0 }}>
                        {perfAi.bottleneckAnalysis} {perfAi.recommendation}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="info-card">
            <h2 className="card-title">What the score means</h2>
            <div className="tier-legend">
              {PERFORMANCE_TIERS.map((tier, i) => {
                const next = PERFORMANCE_TIERS[i + 1];
                const range = next ? `${tier.minScore}–${next.minScore - 1}` : `${tier.minScore}+`;
                const isCurrent = currentTier?.label === tier.label;
                return (
                  <div key={tier.label} className={`legend-row${isCurrent ? ' legend-row-active' : ''}`}>
                    <span className="legend-swatch" style={{ background: tier.color }} />
                    <span className="legend-tier-name">{tier.label}</span>
                    <span className="legend-range">{range}</span>
                    <span className="legend-desc">{tier.description}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    ) : activeTab === 'wattage' ? (
      <>
          <div className="wattage-layout">
            <div className="info-card wattage-input-card">
            <h2 className="card-title">Calculate your system's total power draw.</h2>
            <p className="card-text">Enter the expected peak draw for your main components and the rest of your system. The calculation includes 20% headroom for power spikes and sustained demand.</p>
            <p className="card-text">Use exact power ratings for each component found in your component's packaging or the manufacturer's website.</p>
            <p className="card-text">In putting your system's total wattage, use the following guidelines: </p>
            <p className="card-text">
                                     - CPU Cooler: around 5-15W (may vary on cooler model)<br />
                                     - Motherboard: around 15-80W (may vary on motherboard model)<br />
                                     - RAM sticks: around ~3-4W each<br />
                                     - NVME SSD: up to 9W each (PCIe Gen5 can go up to 11W+)<br />
                                     - SATA SSD: up to 5W each<br />
                                     - Hard Drives: 5W per drive (2.5" HDDs) or up to 25W per drive (3.5" HDDs)<br />
                                     - Case Fans: around ~12W<br />
                                     Account for every component present in your system and add their wattages. Use this as the total system wattage.</p>
            <label className="field-label" htmlFor="wattage-cpu">CPU wattage</label>
            <div className="wattage-input-wrap">
              <input id="wattage-cpu" className="search-select" type="number" min="0" max="999" step="1" inputMode="numeric" placeholder="0" value={wattageInput.cpu} onChange={(event) => updateWattage('cpu', event.target.value)} />
              <span>W</span>
            </div>

            <label className="field-label" htmlFor="wattage-gpu">GPU wattage</label>
            <div className="wattage-input-wrap">
              <input id="wattage-gpu" className="search-select" type="number" min="0" max="999" step="1" inputMode="numeric" placeholder="0" value={wattageInput.gpu} onChange={(event) => updateWattage('gpu', event.target.value)} />
              <span>W</span>
            </div>

            <label className="field-label" htmlFor="wattage-system">Total System Wattage (other PC components)</label>
            <div className="wattage-input-wrap">
              <input id="wattage-system" className="search-select" type="number" min="0" max="999" step="1" inputMode="numeric" placeholder="0" value={wattageInput.system} onChange={(event) => updateWattage('system', event.target.value)} />
              <span>W</span>
            </div>
          </div>

            <div className="info-card result-card wattage-result-card">
            <h2 className="card-title">Calculated System TDP</h2>
            <div className="result-filled">
              <div>
                <span className="result-percentage">{calculatedTDP}W</span>
                <span className="result-label">Total calculated system TDP</span>
              </div>
              <div className="score-row">
                <span className="load-label">Estimated peak draw</span>
                <span><strong>{totalWattage}W</strong></span>
              </div>
              <span className="result-label">The calculation includes 20% headroom for transient spikes and sustained system demand.</span>
              {hasCalculatedWattage && (
                <div className="ai-explanation">
                  Your total power draw was calculated using the following formula: <br />
                  <strong>Total System Wattage = {wattageInput.cpu} + {wattageInput.gpu} + {wattageInput.system} = Result x 1.2 (20% headroom) = {calculatedTDP} Watts</strong><br />
                </div>
              )}
              {hasCalculatedWattage && (
                <div className="ai-explanation">
                  {recommendedPsu ? (
                    <>
                      <strong>Suggested power supply: {recommendedPsu.name} ({recommendedPsu.capacity}W)</strong><br />
                      This is the smallest power supply capacity in the current inventory that meets the calculated
                      TDP, with room for transient spikes and sustained system demand.
                    </>
                  ) : (
                    <>No power supply in the current inventory meets the calculated TDP of {calculatedTDP}W.</>
                  )}
                </div>
              )}

              {hasCalculatedWattage && totalWattage > 0 && (
                <div className="calc-ai-section">
                  <div className="calc-ai-header">
                    <div>
                      <div className="calc-ai-title">AI Power Supply Analysis</div>
                      <div className="calc-ai-subtitle">Powered by Gemini · Headroom margins & inventory PSU matching</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary calc-ai-btn"
                      onClick={handleExplainWattage}
                      disabled={wattageAiLoading}
                    >
                      {wattageAiLoading ? 'Analyzing…' : wattageAi ? 'Regenerate Analysis' : 'Analyze with Gemini'}
                    </button>
                  </div>

                  {wattageAiLoading && (
                    <div className="ai-explanation">
                      <span className="ai-loading">Evaluating power spikes, safety headroom, and matching inventory power supplies…</span>
                    </div>
                  )}

                  {!wattageAiLoading && wattageAi && (
                    <div className="ai-explanation ai-explanation-full">
                      <p style={{ margin: '0 0 8px' }}>
                        {wattageAi.wattageSummary} {wattageAi.headroomExplanation}
                      </p>
                      <p style={{ margin: 0 }}>
                        {wattageAi.psuRecommendation} {wattageAi.efficiencyAdvice}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          </div>
          <div className="info-card wattage-info-card">
            <h2 className="card-title">Why should I calculate my system's power draw?</h2>
            <p className="card-text">
              Electricity is a major part of your system, even if it isn't immediately obvious. Calculating your system's potential power draw beforehand in PC building is essential, as it helps you pick the right power supply for your setup. Picking just the right power supply with enough power ensures that your system stays stable under normal or heavy loads, and none of your components suffer when power fluctuations happen. In PC building, a general rule of thumb is that never get a power supply that is just around the same capacity as your system's power draw. It limits your upgradability, bottlenecks your system when new parts are added, or could become unstable when power issues happen. Your system's power supply should always at least account for 20% headroom that allows for a more stable system and provides room for future hardware upgrades. <br />
              <br />
              <strong>Never skip out on your power supply. Skipping out on it and buying a dubious, cheaper alternative can prove to be costly later down the line. Power supplies from reputable brands are always worth the extra penny, and look out for their 80 PLUS certification. This ensures that your power supply is efficient, is able to handle heavy loads and can last for a long time. </strong>
            </p>
          </div>
        </>
      ) : (
        <div className="comparison-layout">
          <div className="info-card comparison-selection-card">
            <h2 className="card-title">Choose category & parts to compare</h2>
            <p className="card-text">
              Select any component category, then pick two products from the NorthBridge catalog to inspect side-by-side specs, price variations, and benchmark metrics.
            </p>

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
                {compCatalogLoading
                  ? 'Loading catalog…'
                  : `${categoryProducts.length} published ${compCategory}s in catalog`}
              </span>
              {(partA || partB) && (
                <button type="button" className="btn btn-ghost comp-clear-btn" onClick={handleClearComparison}>
                  Clear Selection
                </button>
              )}
            </div>
          </div>

          {!partA || !partB ? (
            <div className="info-card comp-empty-card">
              <div className="result-empty">
                {partA && !partB
                  ? `Component A (${partA.brand ? `${partA.brand} ` : ''}${partA.name}) selected. Choose Component B above to start comparison.`
                  : !partA && partB
                  ? `Component B (${partB.brand ? `${partB.brand} ` : ''}${partB.name}) selected. Choose Component A above to start comparison.`
                  : 'Select both Component A and Component B above to compare their specifications, pricing, and benchmark scores.'}
              </div>
            </div>
          ) : (
            <>
              <div className="comp-cards-grid">
                {/* Component A Card */}
                <div className="info-card comp-part-card">
                  <div className="comp-part-top">
                    <span className="comp-part-badge">Component A</span>
                    <span className="comp-stock-tag">{partA.stock !== undefined ? `${partA.stock} in stock` : 'Available'}</span>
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
                      {partA.brand ? `${partA.brand} ` : ''}{partA.name}
                    </h3>
                  </div>

                  <div className="comp-price-section">
                    <div className="comp-price-val">₱{partA.price.toLocaleString('en-PH')}</div>
                    <div className="comp-diff-tag">
                      {priceDiff === 0 ? (
                        <span className="diff-badge neutral">Same price</span>
                      ) : priceDiff > 0 ? (
                        <span className="diff-badge cheaper">
                          ₱{Math.abs(priceDiff).toLocaleString('en-PH')} cheaper (-{pricePercentDiff}%)
                        </span>
                      ) : (
                        <span className="diff-badge pricier">
                          ₱{Math.abs(priceDiff).toLocaleString('en-PH')} more (+{pricePercentDiff}%)
                        </span>
                      )}
                    </div>
                  </div>

                  {partA.benchmarkScore !== undefined && (
                    <div className="comp-benchmark-box">
                      <div className="comp-benchmark-header">
                        <span className="load-label">Benchmark Score</span>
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
                </div>

                {/* Component B Card */}
                <div className="info-card comp-part-card">
                  <div className="comp-part-top">
                    <span className="comp-part-badge">Component B</span>
                    <span className="comp-stock-tag">{partB.stock !== undefined ? `${partB.stock} in stock` : 'Available'}</span>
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
                      {partB.brand ? `${partB.brand} ` : ''}{partB.name}
                    </h3>
                  </div>

                  <div className="comp-price-section">
                    <div className="comp-price-val">₱{partB.price.toLocaleString('en-PH')}</div>
                    <div className="comp-diff-tag">
                      {priceDiff === 0 ? (
                        <span className="diff-badge neutral">Same price</span>
                      ) : priceDiff < 0 ? (
                        <span className="diff-badge cheaper">
                          ₱{Math.abs(priceDiff).toLocaleString('en-PH')} cheaper (-{pricePercentDiff}%)
                        </span>
                      ) : (
                        <span className="diff-badge pricier">
                          ₱{Math.abs(priceDiff).toLocaleString('en-PH')} more (+{pricePercentDiff}%)
                        </span>
                      )}
                    </div>
                  </div>

                  {partB.benchmarkScore !== undefined && (
                    <div className="comp-benchmark-box">
                      <div className="comp-benchmark-header">
                        <span className="load-label">Benchmark Score</span>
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
                </div>
              </div>

              {/* Gemini AI Comparison Analysis */}
              <div className="info-card comp-ai-card">
                <div className="comp-ai-header">
                  <div>
                    <h2 className="card-title" style={{ margin: 0 }}>AI Comparison Analysis</h2>
                    <p className="card-text" style={{ margin: '4px 0 0', fontSize: 'var(--fs-sm)' }}>
                      Powered by Gemini — evaluates specs, price-to-performance, and buyer recommendations.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary comp-ai-btn"
                    onClick={handleGenerateAiComparison}
                    disabled={compAiLoading}
                  >
                    {compAiLoading ? 'Analyzing…' : compAi ? 'Regenerate Analysis' : 'Analyze Comparison with Gemini'}
                  </button>
                </div>

                {compAiLoading && (
                  <div className="ai-explanation">
                    <span className="ai-loading">Analyzing architectural differences, performance benchmarks, and pricing trade-offs…</span>
                  </div>
                )}

                {!compAiLoading && compAi && (
                  <div className="ai-explanation ai-explanation-full">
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
              <div className="info-card comp-specs-card">
                <h2 className="card-title">Specifications Breakdown</h2>
                <div className="comp-table-wrap">
                  <table className="comp-table">
                    <thead>
                      <tr>
                        <th className="comp-th-label">Specification</th>
                        <th className="comp-th-val">{partA.brand ? `${partA.brand} ` : ''}{partA.name}</th>
                        <th className="comp-th-val">{partB.brand ? `${partB.brand} ` : ''}{partB.name}</th>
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
              <div className="info-card comp-verdict-card">
                <h2 className="card-title">Comparison Takeaways</h2>
                <div className="comp-verdict-grid">
                  <div className="comp-verdict-item">
                    <span className="load-label">Price Difference</span>
                    <p className="card-text" style={{ marginTop: '8px' }}>
                      {priceDiff === 0 ? (
                        'Both components are priced identically in the NorthBridge catalog.'
                      ) : priceDiff > 0 ? (
                        <>
                          <strong>{partA.name}</strong> is <strong>₱{Math.abs(priceDiff).toLocaleString('en-PH')} cheaper</strong> ({pricePercentDiff}% less), making it the more budget-friendly option.
                        </>
                      ) : (
                        <>
                          <strong>{partB.name}</strong> is <strong>₱{Math.abs(priceDiff).toLocaleString('en-PH')} cheaper</strong> ({pricePercentDiff}% less), making it the more budget-friendly option.
                        </>
                      )}
                    </p>
                  </div>

                  {hasBenchmarks && (
                    <div className="comp-verdict-item">
                      <span className="load-label">Performance Comparison</span>
                      <p className="card-text" style={{ marginTop: '8px' }}>
                        {scoreDiff === 0 ? (
                          'Both parts share identical benchmark ratings.'
                        ) : scoreDiff > 0 ? (
                          <>
                            <strong>{partB.name}</strong> holds a <strong>+{scorePercentDiff}% benchmark advantage</strong> ({partB.benchmarkScore} vs {partA.benchmarkScore}).
                          </>
                        ) : (
                          <>
                            <strong>{partA.name}</strong> holds a <strong>+{scorePercentDiff}% benchmark advantage</strong> ({partA.benchmarkScore} vs {partB.benchmarkScore}).
                          </>
                        )}
                      </p>
                    </div>
                  )}

                  <div className="comp-verdict-item">
                    <span className="load-label">Value Evaluation</span>
                    <p className="card-text" style={{ marginTop: '8px' }}>
                      {hasBenchmarks ? (
                        partA.benchmarkScore! / partA.price > partB.benchmarkScore! / partB.price ? (
                          <><strong>{partA.name}</strong> delivers higher performance-per-peso ({(partA.benchmarkScore! / partA.price * 1000).toFixed(2)} pts/k₱ vs {(partB.benchmarkScore! / partB.price * 1000).toFixed(2)} pts/k₱).</>
                        ) : (
                          <><strong>{partB.name}</strong> delivers higher performance-per-peso ({(partB.benchmarkScore! / partB.price * 1000).toFixed(2)} pts/k₱ vs {(partA.benchmarkScore! / partA.price * 1000).toFixed(2)} pts/k₱).</>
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
      )}

      <style>{`
        :root {
          --gradient: linear-gradient(135deg, #1200B7, #5E2B4F);
          --gradient-soft: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          --border-soft: rgba(255, 255, 255, 0.12);
          --border-strong: rgba(255, 255, 255, 0.2);
          --text: #FFFFFF;
          --text-dim: rgba(255, 255, 255, 0.7);
          --text-faint: rgba(255, 255, 255, 0.45);
          --fs-xl: 64px;
          --fs-lg: 24px;
          --fs-md: 18px;
          --fs-sm: 12px;
          --fw-bold: 700;
          --fw-medium: 500;
          --fw-regular: 400;
        }

        .calculator-view {
          position: relative;
          width: 100%;
          min-height: 100vh;
          color: #FFFFFF;
          box-sizing: border-box;
          padding: 0 64px 96px;
        }

        .calculator-view::before {
          content: "";
          position: fixed;
          inset: 0;
          z-index: -1;
          background-image: url(${bgImage});
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
        }

        .calculator-header {
          margin-bottom: 40px;
        }

        .calculator-tabs {
          justify-content: center;
          width: fit-content;
          margin: 12px auto 40px;
          padding: 6px;
          border-radius: 999px;
        }

        .calculator-tab {
          border: 0;
          border-radius: 999px;
          padding: 12px 24px;
          background: transparent;
          color: var(--text-dim);
          font: inherit;
          font-size: var(--fs-md);
          cursor: pointer;
        }

        .calculator-tab:hover,
        .calculator-tab.active {
          color: var(--text);
          background: var(--gradient);
        }

        .page-title {
          font-size: var(--fs-xl);
          font-weight: var(--fw-bold);
          margin: 30px 0 12px;
        }

        .page-desc {
          font-size: var(--fs-md);
          font-weight: var(--fw-regular);
          color: var(--text-dim);
          margin: 0;
        }

        .calculator-layout {
          display: grid;
          grid-template-columns: 30% 70%;
          gap: 24px;
          align-items: start;
        }

        .calculator-col {
          display: flex;
          flex-direction: column;
          gap: 24px;
        }

        .wattage-layout {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
          align-items: stretch;
        }

        .wattage-info-card {
          margin-top: 24px;
        }

        .wattage-input-wrap {
          position: relative;
        }

        .wattage-input-wrap span {
          position: absolute;
          top: 50%;
          right: 16px;
          color: var(--text-faint);
          transform: translateY(-50%);
        }

        .wattage-input-wrap .search-select {
          padding-right: 42px;
        }

        .info-card {
          background: var(--gradient-soft);
          border: 1px solid var(--border-soft);
          border-radius: 16px;
          padding: 32px;
        }

        .card-title {
          font-size: var(--fs-lg);
          font-weight: var(--fw-bold);
          margin: 0 0 16px;
        }

        .card-text {
          font-size: var(--fs-md);
          font-weight: var(--fw-regular);
          color: var(--text-dim);
          margin: 0 0 12px;
        }

        .card-text:last-child {
          margin-bottom: 0;
        }

        .field-label {
          display: block;
          font-size: var(--fs-sm);
          font-weight: var(--fw-medium);
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #8CA0FF;
          margin: 20px 0 8px;
        }

        .search-select-wrap {
          position: relative;
        }

        .search-select {
          width: 100%;
          font-size: var(--fs-md);
          font-weight: var(--fw-regular);
          padding: 12px 16px;
          border-radius: 10px;
          border: 1px solid var(--border-soft);
          background: #0B0714;
          color: var(--text);
          box-sizing: border-box;
          font-family: inherit;
        }

        .search-select::placeholder {
          color: var(--text-faint);
        }

        .search-suggestions {
          position: absolute;
          top: calc(100% + 6px);
          left: 0;
          right: 0;
          background: #0B0714;
          border: 1px solid var(--border-soft);
          border-radius: 10px;
          max-height: 240px;
          overflow-y: auto;
          z-index: 20;
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.4);
        }

        .search-suggestion-item {
          padding: 12px 14px;
          font-size: var(--fs-md);
          color: var(--text);
          cursor: pointer;
        }

        .search-suggestion-item:hover {
          background: rgba(255, 255, 255, 0.06);
        }

        .btn {
          font-size: var(--fs-md);
          font-weight: var(--fw-medium);
          padding: 14px 24px;
          border-radius: 999px;
          border: none;
          cursor: pointer;
        }

        .btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .full-width {
          width: 100%;
          margin-top: 24px;
        }

        .btn-primary {
          background: var(--gradient);
          color: var(--text);
        }

        .btn-ghost {
          background: transparent;
          border: 1px solid var(--border-strong);
          color: var(--text);
          margin-top: 12px;
        }

        .result-card {
          flex: 1;
          display: flex;
          flex-direction: column;
        }

        .result-empty {
          font-size: var(--fs-md);
          font-weight: var(--fw-regular);
          color: var(--text-faint);
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 160px;
        }

        .result-filled {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .result-percentage {
          font-size: var(--fs-xl);
          font-weight: var(--fw-bold);
          display: block;
          background: var(--gradient);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
        }

        .result-label {
          font-size: var(--fs-md);
          font-weight: var(--fw-medium);
          display: block;
          color: var(--text-dim);
        }

        .score-row {
          display: flex;
          justify-content: space-between;
          font-size: var(--fs-md);
          color: var(--text-dim);
        }

        .load-label {
          font-size: var(--fs-sm);
          font-weight: var(--fw-medium);
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #8CA0FF;
        }

        .ai-explanation {
          font-size: var(--fs-md);
          font-weight: var(--fw-regular);
          color: var(--text-dim);
          border-left: 2px solid #4C6EF5;
          padding: 12px 16px;
          background: rgba(76, 110, 245, 0.06);
          border-radius: 0 8px 8px 0;
        }

        .ai-explanation-full {
          line-height: 1.6;
          color: var(--text);
        }

        .ai-explanation-full p {
          color: var(--text);
          font-size: var(--fs-md);
        }

        .ai-loading {
          color: rgba(255, 255, 255, 0.6);
          font-style: italic;
          display: inline-block;
        }

        .calc-ai-section {
          margin-top: 20px;
          padding-top: 16px;
          border-top: 1px solid var(--border-soft);
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .calc-ai-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
        }

        .calc-ai-title {
          font-size: var(--fs-md);
          font-weight: var(--fw-semibold);
          color: var(--text);
        }

        .calc-ai-subtitle {
          font-size: var(--fs-xs);
          color: var(--text-dim);
          margin-top: 2px;
        }

        .calc-ai-btn {
          margin: 0;
          padding: 8px 18px;
          font-size: var(--fs-sm);
          white-space: nowrap;
        }

        .ai-structured-content {
          display: flex;
          flex-direction: column;
          gap: 10px;
          margin-top: 4px;
        }

        .ai-block {
          padding: 12px 14px;
          background: rgba(76, 110, 245, 0.05);
          border-left: 3px solid #4C6EF5;
          border-radius: 0 8px 8px 0;
        }

        .ai-block-warning {
          border-left-color: #f59e0b;
          background: rgba(245, 158, 11, 0.06);
        }

        .ai-block-balanced {
          border-left-color: #2ed573;
          background: rgba(46, 213, 115, 0.05);
        }

        .ai-block-label {
          display: block;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: #8CA0FF;
          margin-bottom: 4px;
        }

        .ai-block-warning .ai-block-label {
          color: #f59e0b;
        }

        .ai-block-balanced .ai-block-label {
          color: #2ed573;
        }

        .ai-block-text {
          font-size: var(--fs-sm);
          line-height: 1.5;
          color: var(--text);
          margin: 0;
        }

        .ai-block-badge-wrap {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 4px;
        }

        .ai-tag {
          display: inline-block;
          font-size: 11px;
          font-weight: 600;
          padding: 2px 8px;
          border-radius: 999px;
          letter-spacing: 0.03em;
          text-transform: uppercase;
        }

        .ai-tag-warn {
          background: rgba(245, 158, 11, 0.15);
          color: #fbbf24;
          border: 1px solid rgba(245, 158, 11, 0.3);
        }

        .ai-tag-ok {
          background: rgba(46, 213, 115, 0.15);
          color: #2ed573;
          border: 1px solid rgba(46, 213, 115, 0.3);
        }

        .tier-badge {
          display: inline-block;
          margin-top: 8px;
          font-size: var(--fs-sm);
          font-weight: var(--fw-medium);
          letter-spacing: 0.04em;
          text-transform: uppercase;
          padding: 4px 12px;
          border-radius: 999px;
          border: 1px solid;
          background: rgba(255, 255, 255, 0.04);
        }

        .tier-legend {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .legend-row {
          display: grid;
          grid-template-columns: 10px 96px 64px 1fr;
          align-items: center;
          gap: 12px;
          padding: 10px 12px;
          border-radius: 8px;
          border: 1px solid transparent;
        }

        .legend-row-active {
          background: rgba(255, 255, 255, 0.05);
          border-color: var(--border-soft);
        }

        .legend-swatch {
          width: 10px;
          height: 10px;
          border-radius: 999px;
        }

        .legend-tier-name {
          font-size: var(--fs-md);
          font-weight: var(--fw-medium);
          color: var(--text);
        }

        .legend-range {
          font-size: var(--fs-sm);
          font-weight: var(--fw-regular);
          color: var(--text-faint);
        }

        .legend-desc {
          font-size: var(--fs-sm);
          font-weight: var(--fw-regular);
          color: var(--text-dim);
        }

        @media (max-width: 640px) {
          .legend-row {
            grid-template-columns: 10px 1fr;
            grid-template-areas:
              "swatch name"
              "range range"
              "desc desc";
          }
          .legend-swatch { grid-area: swatch; }
          .legend-tier-name { grid-area: name; }
          .legend-range { grid-area: range; }
          .legend-desc { grid-area: desc; }
        }

        /* Component Comparison Styles */
        .comparison-layout {
          display: flex;
          flex-direction: column;
          gap: 24px;
        }

        .comparison-selection-card {
          position: relative;
        }

        .comp-category-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin: 20px 0 24px;
        }

        .comp-category-pill {
          padding: 8px 20px;
          border-radius: 999px;
          border: 1px solid var(--border-soft);
          background: rgba(255, 255, 255, 0.04);
          color: var(--text-dim);
          font-family: inherit;
          font-size: var(--fs-md);
          font-weight: var(--fw-medium);
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .comp-category-pill:hover {
          color: var(--text);
          border-color: var(--border-strong);
          background: rgba(255, 255, 255, 0.08);
        }

        .comp-category-pill.active {
          color: var(--text);
          background: var(--gradient);
          border-color: transparent;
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

        .comp-swap-col {
          padding-bottom: 2px;
          display: flex;
          justify-content: center;
        }

        .comp-swap-btn {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          border: 1px solid var(--border-strong);
          background: #0B0714;
          color: var(--text);
          font-size: 20px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s ease;
        }

        .comp-swap-btn:hover:not(:disabled) {
          background: var(--gradient);
          border-color: transparent;
          transform: rotate(180deg);
        }

        .comp-swap-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        .comp-suggestion-item {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .comp-suggestion-item.selected {
          background: rgba(140, 160, 255, 0.12);
        }

        .comp-suggestion-title {
          font-size: var(--fs-md);
          font-weight: var(--fw-medium);
          color: var(--text);
        }

        .comp-suggestion-meta {
          display: flex;
          gap: 12px;
          font-size: var(--fs-sm);
          color: var(--text-dim);
        }

        .comp-suggestion-price {
          color: #8CA0FF;
          font-weight: var(--fw-medium);
        }

        .comp-suggestion-score {
          color: var(--text-faint);
        }

        .search-suggestion-empty {
          padding: 16px;
          font-size: var(--fs-md);
          color: var(--text-faint);
          text-align: center;
        }

        .comp-controls-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-top: 20px;
          padding-top: 16px;
          border-top: 1px solid var(--border-soft);
        }

        .comp-catalog-count {
          font-size: var(--fs-sm);
          color: var(--text-faint);
        }

        .comp-clear-btn {
          margin: 0;
          padding: 8px 18px;
          font-size: var(--fs-sm);
        }

        .comp-empty-card {
          margin-top: 8px;
        }

        .comp-cards-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
        }

        .comp-part-card {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .comp-part-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .comp-part-badge {
          font-size: var(--fs-sm);
          font-weight: var(--fw-bold);
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #8CA0FF;
          padding: 4px 12px;
          border-radius: 999px;
          background: rgba(140, 160, 255, 0.12);
          border: 1px solid rgba(140, 160, 255, 0.25);
        }

        .comp-stock-tag {
          font-size: var(--fs-sm);
          color: var(--text-dim);
        }

        .comp-part-img-wrap {
          width: 100%;
          height: 160px;
          background: #0B0714;
          border-radius: 12px;
          border: 1px solid var(--border-soft);
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          padding: 12px;
          box-sizing: border-box;
        }

        .comp-part-img {
          max-width: 100%;
          max-height: 100%;
          object-fit: contain;
        }

        .comp-part-placeholder {
          color: var(--text-faint);
          font-size: var(--fs-lg);
          font-weight: var(--fw-medium);
          letter-spacing: 0.04em;
          text-transform: uppercase;
        }

        .comp-part-name {
          font-size: var(--fs-lg);
          font-weight: var(--fw-bold);
          color: var(--text);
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
          font-size: 32px;
          font-weight: var(--fw-bold);
          background: var(--gradient);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
        }

        .diff-badge {
          font-size: var(--fs-sm);
          font-weight: var(--fw-medium);
          padding: 4px 10px;
          border-radius: 999px;
          display: inline-block;
        }

        .diff-badge.cheaper {
          background: rgba(46, 213, 115, 0.15);
          color: #2ed573;
          border: 1px solid rgba(46, 213, 115, 0.3);
        }

        .diff-badge.pricier {
          background: rgba(255, 71, 87, 0.15);
          color: #ff4757;
          border: 1px solid rgba(255, 71, 87, 0.3);
        }

        .diff-badge.neutral {
          background: rgba(255, 255, 255, 0.08);
          color: var(--text-dim);
          border: 1px solid var(--border-soft);
        }

        .comp-benchmark-box {
          background: #0B0714;
          border-radius: 12px;
          border: 1px solid var(--border-soft);
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .comp-benchmark-header {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
        }

        .comp-score-num {
          font-size: var(--fs-lg);
          font-weight: var(--fw-bold);
          color: var(--text);
        }

        .comp-benchmark-bar-track {
          width: 100%;
          height: 8px;
          background: rgba(255, 255, 255, 0.08);
          border-radius: 999px;
          overflow: hidden;
        }

        .comp-benchmark-bar-fill {
          height: 100%;
          border-radius: 999px;
          background: var(--gradient);
          transition: width 0.4s ease;
        }

        .comp-advantage-tag {
          font-size: var(--fs-sm);
          font-weight: var(--fw-medium);
          color: #2ed573;
          align-self: flex-start;
        }

        .comp-ai-card {
          margin-top: 0;
        }

        .comp-ai-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 16px;
          margin-bottom: 16px;
        }

        .comp-ai-btn {
          margin: 0;
          padding: 10px 22px;
          font-size: var(--fs-sm);
          white-space: nowrap;
        }

        .comp-specs-card {
          margin-top: 0;
        }

        .comp-table-wrap {
          width: 100%;
          overflow-x: auto;
          margin-top: 16px;
          border-radius: 12px;
          border: 1px solid var(--border-soft);
          background: #0B0714;
        }

        .comp-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }

        .comp-table th {
          padding: 16px 20px;
          font-size: var(--fs-sm);
          font-weight: var(--fw-medium);
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #8CA0FF;
          border-bottom: 1px solid var(--border-strong);
          background: rgba(255, 255, 255, 0.02);
        }

        .comp-th-label {
          width: 25%;
        }

        .comp-th-val {
          width: 37.5%;
        }

        .comp-table td {
          padding: 14px 20px;
          font-size: var(--fs-md);
          color: var(--text);
          border-bottom: 1px solid var(--border-soft);
          line-height: 1.4;
        }

        .comp-table tr:last-child td {
          border-bottom: none;
        }

        .comp-row-diff {
          background: rgba(140, 160, 255, 0.03);
        }

        .comp-spec-label {
          font-weight: var(--fw-medium);
          color: var(--text-dim);
        }

        .comp-val-highlight {
          color: #FFFFFF;
          font-weight: var(--fw-medium);
        }

        .comp-verdict-card {
          margin-top: 0;
        }

        .comp-verdict-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
          gap: 20px;
          margin-top: 8px;
        }

        .comp-verdict-item {
          background: #0B0714;
          border-radius: 12px;
          border: 1px solid var(--border-soft);
          padding: 20px;
        }

        @media (max-width: 960px) {
          .calculator-layout {
            grid-template-columns: 1fr;
          }

          .wattage-layout {
            grid-template-columns: 1fr;
          }

          .comp-pickers-row {
            grid-template-columns: 1fr;
          }

          .comp-swap-col {
            padding: 8px 0;
          }

          .comp-cards-grid {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 640px) {
          .calculator-tabs {
            width: 100%;
            box-sizing: border-box;
          }

          .calculator-tab {
            flex: 1;
            padding: 11px 12px;
            font-size: 14px;
          }
        }
      `}</style>
    </div>
  );
};

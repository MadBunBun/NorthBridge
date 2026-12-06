import React, { useEffect, useState } from 'react';
import bgImage from '../assets/main bg.png';
import { supabase } from '../lib/supabaseClient';
import { estimatePerformanceScore, getPerformanceTier, PERFORMANCE_TIERS } from '../shared/performanceScore';
import { fetchCatalog } from '../shared/catalog';
import { calculateRecommendedPsuWattage, extractPsuCapacity } from '../shared/wattageCalculator';
import {
  explainPerformance,
  explainWattage,
  type PerformanceExplanationResponse,
  type WattageExplanationResponse,
} from '../lib/geminiService';
import { getAiActionButtonState } from '../lib/aiCacheStorage';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { PageId } from '../models/NavigationModel';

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
type CalculatorTab = 'performance' | 'wattage';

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

interface CalculatorViewProps {
  authVM?: ReturnType<typeof useAuthViewModel>;
  navigateTo?: (page: PageId) => void;
}

export const CalculatorView: React.FC<CalculatorViewProps> = ({ authVM, navigateTo }) => {
  const [activeTab, setActiveTab] = useState<CalculatorTab>('performance');
  const [catalog, setCatalog] = useState<Record<FieldKey, PartOption[]>>({ cpu: [], gpu: [] });
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [selected, setSelected] = useState<Record<FieldKey, PartOption | null>>({ cpu: null, gpu: null });
  const [text, setText] = useState<Record<FieldKey, string>>({ cpu: '', gpu: '' });
  const [openField, setOpenField] = useState<FieldKey | null>(null);
  const [result, setResult] = useState<PerformanceResult | null>(null);
  const [wattageInput, setWattageInput] = useState({ cpu: '', gpu: '', system: '' });
  const [psuInventory, setPsuInventory] = useState<PsuOption[]>([]);

  // AI Explanation States
  const [perfAi, setPerfAi] = useState<PerformanceExplanationResponse | null>(null);
  const [perfAiLoading, setPerfAiLoading] = useState(false);
  const [showPerfAiAuth, setShowPerfAiAuth] = useState(false);

  const [wattageAi, setWattageAi] = useState<WattageExplanationResponse | null>(null);
  const [wattageAiLoading, setWattageAiLoading] = useState(false);
  const [showWattageAiAuth, setShowWattageAiAuth] = useState(false);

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
          const capacity = extractPsuCapacity(product);
          return capacity !== null ? { id: product.id, name: product.name, capacity } : null;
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
    setShowPerfAiAuth(false);
  };

  const handleExplainPerformance = async () => {
    if (!authVM?.isLoggedIn) {
      setShowPerfAiAuth(true);
      return;
    }
    setShowPerfAiAuth(false);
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
  const calculatedTDP = calculateRecommendedPsuWattage(totalWattage);
  const hasCalculatedWattage = Object.values(wattageInput).some((value) => value !== '');
  const suitablePsuInventory = psuInventory.filter((product) => product.capacity >= calculatedTDP);
  const recommendedPsu = suitablePsuInventory[0] ?? null;

  const updateWattage = (field: keyof typeof wattageInput, value: string) => {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 3);
    setWattageInput((previous) => ({ ...previous, [field]: digitsOnly }));
    setWattageAi(null);
    setShowWattageAiAuth(false);
  };

  const handleExplainWattage = async () => {
    if (!authVM?.isLoggedIn) {
      setShowWattageAiAuth(true);
      return;
    }
    setShowWattageAiAuth(false);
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

  const perfAiBtn = getAiActionButtonState({
    loading: perfAiLoading,
    data: perfAi,
    idleLabel: 'Analyze with Gemini',
    loadingLabel: 'Analyzing…',
    loadedLabel: 'Analysis Loaded',
    retryLabel: 'Retry Analysis',
  });

  const wattageAiBtn = getAiActionButtonState({
    loading: wattageAiLoading,
    data: wattageAi,
    idleLabel: 'Analyze with Gemini',
    loadingLabel: 'Analyzing…',
    loadedLabel: 'Analysis Loaded',
    retryLabel: 'Retry Analysis',
  });

  return (
    <div className="calculator-view">
      <div className="calculator-tabs" role="tablist" aria-label="Calculator type">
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
      </div>

      <section className="calculator-header">
        <h1 className="page-title">
          {activeTab === 'performance' ? 'Performance Estimator' : 'Wattage Calculator'}
        </h1>
        <p className="page-desc">
          {activeTab === 'performance'
            ? 'Pick a CPU and GPU to get an estimated combined performance score.'
            : "Calculate your system's total TDP based on your component wattages."}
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
            <h2 className="card-title">Estimated Performance Result</h2>

            {!result ? (
              <div className="result-empty">Calculate to see results</div>
            ) : (
              <div className="result-filled">
                <div className="result-headline">
                  <div className="result-headline-row">
                    <span className="result-percentage">{result.performanceScore}</span>
                    {currentTier && (
                      <span className="tier-badge" style={{ borderColor: currentTier.color, color: currentTier.color }}>
                        {currentTier.label}
                      </span>
                    )}
                  </div>
                  <span className="result-label">Estimated performance score</span>
                </div>

                <div className="score-block">
                  <span className="load-label">CPU Score</span>
                  <div className="score-row">
                    <span className="score-name">{selected.cpu?.label}</span>
                    <span className="score-value">{result.cpuScore}</span>
                  </div>
                </div>
                <div className="score-block">
                  <span className="load-label">GPU Score</span>
                  <div className="score-row">
                    <span className="score-name">{selected.gpu?.label}</span>
                    <span className="score-value">{result.gpuScore}</span>
                  </div>
                </div>

                <div className="ai-explanation">
                  <strong>How it's calculated:</strong> Computed as the geometric mean of the CPU and GPU benchmark scores (√(cpu × gpu)) — rewards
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
                      disabled={perfAiBtn.disabled}
                    >
                      {perfAiBtn.label}
                    </button>
                  </div>

                  {showPerfAiAuth && !authVM?.isLoggedIn && (
                    <div className="calc-auth-gate-banner">
                      <div className="calc-auth-gate-text">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8ca0ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                          <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                        </svg>
                        <span>Please log in or create an account to access Gemini AI performance and bottleneck insights.</span>
                      </div>
                      <button
                        type="button"
                        className="calc-auth-gate-link"
                        onClick={() => navigateTo?.('login')}
                      >
                        Log in / Sign up
                      </button>
                    </div>
                  )}

                  {perfAiLoading && (
                    <div className="ai-explanation">
                      <span className="ai-loading">Analyzing pairing balance, geometric mean throughput, and bottleneck limits…</span>
                    </div>
                  )}

                  {!perfAiLoading && perfAi && (
                    <div className="ai-explanation ai-explanation-full">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#38bdf8', background: 'rgba(56, 189, 248, 0.12)', border: '1px solid rgba(56, 189, 248, 0.25)', padding: '3px 9px', borderRadius: '4px' }}>
                          Gaming &amp; Throughput Benchmark
                        </span>
                      </div>
                      <p style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 500, lineHeight: 1.65, color: '#f8fafc' }}>
                        {perfAi.performanceSummary} {perfAi.tierAssessment}
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '10px', borderTop: '1px solid rgba(255, 255, 255, 0.1)' }}>
                        <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.5, color: 'rgba(255, 255, 255, 0.85)' }}>
                          <strong style={{ color: '#f59e0b', fontWeight: 700 }}>Bottleneck Analysis: </strong>
                          {perfAi.bottleneckAnalysis}
                        </p>
                        <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.5, color: 'rgba(255, 255, 255, 0.85)' }}>
                          <strong style={{ color: '#34d399', fontWeight: 700 }}>Recommendation: </strong>
                          {perfAi.recommendation}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="info-card">
            <h2 className="card-title">Results Breakdown</h2>
            <div className="tier-legend">
              {PERFORMANCE_TIERS.map((tier, i) => {
                const next = PERFORMANCE_TIERS[i + 1];
                const range = next ? `${tier.minScore}–${next.minScore - 1}` : `${tier.minScore}+`;
                const isCurrent = currentTier?.label === tier.label;
                return (
                  <div key={tier.label} className={`legend-row${isCurrent ? ' legend-row-active' : ''}`}>
                    <span className="legend-text">
                      <strong style={{ color: tier.color }}>({range}) {tier.label}:</strong> {tier.description}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    ) : (
      <>
          <div className="wattage-layout">
            <div className="info-card wattage-guide-card">
            <h2 className="card-title">Calculate your system's total power draw.</h2>
            <p className="card-text">Enter the expected peak draw for your main components and the rest of your system. The calculation includes 20% headroom for power spikes and sustained demand.</p>
            <p className="card-text">Use exact power ratings for each component found in your component's packaging or the manufacturer's website.</p>
            <p className="card-text">In putting your system's total wattage, use the following guidelines:</p>
            <ul className="wattage-guidelines">
              <li><strong>CPU Cooler:</strong> around 5-15W (may vary on cooler model)</li>
              <li><strong>Motherboard:</strong> around 15-80W (may vary on motherboard model)</li>
              <li><strong>RAM sticks:</strong> around ~3-4W each</li>
              <li><strong>NVME SSD:</strong> up to 9W each (PCIe Gen5 can go up to 11W+)</li>
              <li><strong>SATA SSD:</strong> up to 5W each</li>
              <li><strong>Hard Drives:</strong> 5W per drive (2.5" HDDs) or up to 25W per drive (3.5" HDDs)</li>
              <li><strong>Case Fans:</strong> around ~12W</li>
            </ul>
            <p className="card-text">Account for every component present in your system and add their wattages. Use this as the total system wattage.</p>
          </div>

            <div className="info-card wattage-fields-card">
              <h2 className="card-title">Wattage Input</h2>
              <label className="field-label" htmlFor="wattage-cpu">CPU Wattage</label>
              <div className="wattage-input-wrap">
                <input id="wattage-cpu" className="search-select" type="number" min="0" max="999" step="1" inputMode="numeric" placeholder="0" value={wattageInput.cpu} onChange={(event) => updateWattage('cpu', event.target.value)} />
                <span>W</span>
              </div>

              <label className="field-label" htmlFor="wattage-gpu">GPU Wattage</label>
              <div className="wattage-input-wrap">
                <input id="wattage-gpu" className="search-select" type="number" min="0" max="999" step="1" inputMode="numeric" placeholder="0" value={wattageInput.gpu} onChange={(event) => updateWattage('gpu', event.target.value)} />
                <span>W</span>
              </div>

              <label className="field-label" htmlFor="wattage-system">Total System Wattage (other part)</label>
              <div className="wattage-input-wrap">
                <input id="wattage-system" className="search-select" type="number" min="0" max="999" step="1" inputMode="numeric" placeholder="0" value={wattageInput.system} onChange={(event) => updateWattage('system', event.target.value)} />
                <span>W</span>
              </div>
            </div>
          </div>

            <div className="info-card result-card wattage-result-card" style={{ marginTop: '20px' }}>
            <h2 className="card-title">Calculated System TDP Result</h2>
            {!hasCalculatedWattage ? (
              <div className="result-empty">Calculate to see results</div>
            ) : (
              <div className="result-filled">
                <div className="tdp-stats-row">
                  <div className="tdp-stat">
                    <span className="result-percentage">{calculatedTDP}W</span>
                    <span className="result-label">Total calculated system TDP</span>
                  </div>
                  <div className="tdp-stat tdp-stat-secondary">
                    <span className="tdp-secondary-value">{totalWattage}W</span>
                    <span className="result-label">Estimated Peak Draw</span>
                  </div>
                </div>
                <span className="result-label">The calculation includes 20% headroom for transient spikes and sustained system demand.</span>

                <div className="ai-explanation">
                  Your total power draw was calculated using the following formula: <br />
                  <strong>Total System Wattage = {wattageInput.cpu || 0} + {wattageInput.gpu || 0} + {wattageInput.system || 0} = Result x 1.2 (20% headroom) = {calculatedTDP} Watts</strong>
                </div>

                <div className="psu-suggestion">
                  <span className="psu-suggestion-label">Suggested Power Supply</span>
                  {recommendedPsu ? (
                    <div className="psu-card">
                      <div className="psu-card-name">{recommendedPsu.capacity}Watts {recommendedPsu.name}</div>
                      <div className="psu-card-desc">
                        Meets the calculated TDP, with room for transient spikes and sustained system demand.
                      </div>
                    </div>
                  ) : (
                    <div className="psu-card psu-card-empty">
                      No power supply in the current inventory meets the calculated TDP of {calculatedTDP}W.
                    </div>
                  )}
                </div>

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
                      disabled={wattageAiBtn.disabled}
                    >
                      {wattageAiBtn.label}
                    </button>
                  </div>

                  {showWattageAiAuth && !authVM?.isLoggedIn && (
                    <div className="calc-auth-gate-banner">
                      <div className="calc-auth-gate-text">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8ca0ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                          <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                        </svg>
                        <span>Please log in or create an account to access Gemini AI power supply analysis and efficiency recommendations.</span>
                      </div>
                      <button
                        type="button"
                        className="calc-auth-gate-link"
                        onClick={() => navigateTo?.('login')}
                      >
                        Log in / Sign up
                      </button>
                    </div>
                  )}

                  {wattageAiLoading && (
                    <div className="ai-explanation">
                      <span className="ai-loading">Evaluating power spikes, safety headroom, and matching inventory power supplies…</span>
                    </div>
                  )}

                  {!wattageAiLoading && wattageAi && (
                    <div className="ai-explanation ai-explanation-full">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#34d399', background: 'rgba(52, 211, 153, 0.12)', border: '1px solid rgba(52, 211, 153, 0.25)', padding: '3px 9px', borderRadius: '4px' }}>
                          Electrical &amp; Headroom Verdict
                        </span>
                      </div>
                      <p style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 500, lineHeight: 1.65, color: '#f8fafc' }}>
                        {wattageAi.wattageSummary} {wattageAi.headroomExplanation}
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '10px', borderTop: '1px solid rgba(255, 255, 255, 0.1)' }}>
                        <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.5, color: 'rgba(255, 255, 255, 0.85)' }}>
                          <strong style={{ color: '#38bdf8', fontWeight: 700 }}>PSU Sizing: </strong>
                          {wattageAi.psuRecommendation}
                        </p>
                        <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.5, color: 'rgba(255, 255, 255, 0.85)' }}>
                          <strong style={{ color: '#a78bfa', fontWeight: 700 }}>Efficiency &amp; Bills: </strong>
                          {wattageAi.efficiencyAdvice}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="info-card wattage-info-card">
            <h2 className="card-title">Why should I calculate my system's power draw?</h2>
            <p className="card-text">
              Electricity is a major part of your system, even if it isn't immediately obvious. Knowing your power draw beforehand helps you pick the right PSU for your setup.
            </p>
            <ul className="wattage-guidelines">
              <li><strong>Match your PSU to your system</strong> — Getting a PSU with the right capacity keeps your system stable under normal and heavy loads, so your components don't suffer from power fluctuations.</li>
              <li><strong>Leave at least 20% headroom</strong> — Avoid PSUs that just barely cover your system's draw. It limits upgradability, can bottleneck your system when new parts are added, and may cause instability over time.</li>
              <li><strong>Don't skimp on quality</strong> — A cheap, dubious PSU can cost you more down the line. Stick to reputable brands and look for 80 PLUS certification — it's a good sign of efficiency, reliability, and lifespan.</li>
            </ul>
          </div>
        </>
      )}

      <style>{`
        :root {
          --gradient: linear-gradient(135deg, #1200B7, #5E2B4F);
          --gradient-soft: linear-gradient(135deg, rgba(18, 0, 183, 0.08), rgba(94, 43, 79, 0.08));
          --border-soft: rgba(255, 255, 255, 0.1);
          --border-strong: rgba(255, 255, 255, 0.2);
          --text: #FFFFFF;
          --text-dim: rgba(255, 255, 255, 0.68);
          --text-faint: rgba(255, 255, 255, 0.45);
          --accent: #8B7CF6;
          --fs-xl: 52px;
          --fs-lg: 22px;
          --fs-md: 16px;
          --fs-sm: 12px;
          --fw-bold: 700;
          --fw-semibold: 600;
          --fw-medium: 500;
          --fw-regular: 400;
        }

        .calculator-view {
          position: relative;
          width: 100%;
          min-height: 100vh;
          color: #FFFFFF;
          box-sizing: border-box;
          padding: 32px 64px 96px;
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
          margin-bottom: 32px;
        }

        .calculator-tabs {
          display: flex;
          align-items: center;
          gap: 40px;
          width: 100%;
          margin: 0 0 32px;
          padding: 0;
          border-bottom: 1px solid var(--border-soft);
        }

        .calculator-tab {
          position: relative;
          border: 0;
          background: transparent;
          color: var(--text-faint);
          font: inherit;
          font-size: var(--fs-md);
          font-weight: var(--fw-medium);
          cursor: pointer;
          padding: 0 0 16px;
          margin-bottom: -1px;
          border-bottom: 2px solid transparent;
          transition: color 0.15s ease, border-color 0.15s ease;
        }

        .calculator-tab:hover {
          color: var(--text-dim);
        }

        .calculator-tab.active {
          color: var(--text);
          font-weight: var(--fw-semibold);
          border-bottom-color: var(--accent);
        }

        .page-title {
          font-size: var(--fs-xl);
          font-weight: var(--fw-bold);
          margin: 0 0 12px;
          line-height: 1.1;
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
          grid-template-columns: 74% 25%;
          gap: 20px;
          align-items: stretch;
        }

        .wattage-info-card {
          margin-top: 24px;
        }

        .wattage-guidelines {
          margin: 0 0 12px;
          padding-left: 20px;
          font-size: var(--fs-md);
          color: var(--text-dim);
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .wattage-guidelines li {
          line-height: 1.5;
        }

        .wattage-guidelines strong {
          color: var(--text);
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
          background-color: rgba(20, 12, 36, 0.35);
          border: 1px solid var(--border-soft);
          border-radius: 20px;
          padding: 28px 32px;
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
          line-height: 1.5;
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

        .result-headline {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .result-headline-row {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .result-percentage {
          font-size: var(--fs-xl);
          font-weight: var(--fw-bold);
          display: inline-block;
          background: var(--gradient);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          line-height: 1;
        }

        .result-label {
          font-size: var(--fs-md);
          font-weight: var(--fw-medium);
          display: block;
          color: var(--text-dim);
        }

        .score-block {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .score-row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 12px;
          font-size: var(--fs-md);
          color: var(--text);
        }

        .score-name {
          color: var(--text);
        }

        .score-value {
          font-weight: var(--fw-semibold);
          color: var(--text);
          white-space: nowrap;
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
          line-height: 1.5;
        }

        .ai-explanation strong {
          color: var(--text);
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
          margin-top: 4px;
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
          font-size: var(--fs-sm);
          color: var(--text-dim);
          margin-top: 2px;
        }

        .calc-ai-btn {
          margin: 0;
          padding: 8px 18px;
          font-size: var(--fs-sm);
          white-space: nowrap;
        }

        .calc-auth-gate-banner {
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
          animation: fadeIn 0.2s ease;
        }

        .calc-auth-gate-text {
          display: flex;
          align-items: center;
          gap: 10px;
          flex: 1;
          min-width: 240px;
        }

        .calc-auth-gate-link {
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

        .calc-auth-gate-link:hover {
          filter: brightness(1.15);
        }

        .tier-badge {
          display: inline-block;
          font-size: var(--fs-sm);
          font-weight: var(--fw-medium);
          letter-spacing: 0.04em;
          text-transform: uppercase;
          padding: 4px 14px;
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
          padding: 12px 14px;
          border-radius: 10px;
          border: 1px solid transparent;
        }

        .legend-row-active {
          background: rgba(255, 255, 255, 0.05);
          border-color: var(--border-soft);
        }

        .legend-text {
          font-size: var(--fs-md);
          color: var(--text-dim);
          line-height: 1.5;
        }

        /* Wattage Calculator */
        .tdp-stats-row {
          display: flex;
          align-items: flex-end;
          gap: 40px;
          flex-wrap: wrap;
        }

        .tdp-stat {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .tdp-secondary-value {
          font-size: var(--fs-lg);
          font-weight: var(--fw-bold);
          color: var(--text);
        }

        .psu-suggestion {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .psu-suggestion-label {
          font-size: var(--fs-sm);
          font-weight: var(--fw-medium);
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #8CA0FF;
        }

        .psu-card {
          background: #0B0714;
          border: 1px solid var(--border-soft);
          border-radius: 12px;
          padding: 16px 18px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .psu-card-name {
          font-size: var(--fs-md);
          font-weight: var(--fw-semibold);
          color: var(--text);
        }

        .psu-card-desc {
          font-size: var(--fs-sm);
          color: var(--text-dim);
          line-height: 1.5;
        }

        .psu-card-empty {
          color: var(--text-faint);
          font-size: var(--fs-md);
        }

        /* ---------- Tablet ---------- */
@media (max-width: 960px) {
  .calculator-view {
    padding: 24px 32px 72px;
    --fs-xl: 40px;
  }

  .calculator-layout,
  .wattage-layout {
    grid-template-columns: minmax(0, 1fr);   /* stops content overflowing sideways */
    gap: 20px;
  }

  .calculator-col,
  .info-card {
    min-width: 0;
  }

  .calculator-header {
    margin-bottom: 24px;
  }
}

/* ---------- Mobile: font sizes 12 / 15 / 18 / 24 / 32 ---------- */
@media (max-width: 600px) {
  /* All text in this page runs on these variables, so changing them resizes everything */
  .calculator-view {
    padding: 20px 20px 56px;
    --fs-xl: 32px;   /* page title + big result numbers */
    --fs-lg: 18px;   /* card titles */
    --fs-md: 15px;   /* body text, inputs, buttons */
    --fs-sm: 12px;   /* labels, small text */
  }

  /* --- Tabs --- */
  .calculator-tabs {
    gap: 16px;
    margin-bottom: 24px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .calculator-tabs::-webkit-scrollbar {
    display: none;
  }

  .calculator-tab {
    flex: none;
    white-space: nowrap;
    padding-bottom: 12px;
    font-size: 15px;
  }

  /* --- Header --- */
  .calculator-header {
    margin-bottom: 20px;
  }

  .page-title {
    margin-bottom: 8px;
  }

  /* --- Cards --- */
  .calculator-layout,
  .wattage-layout,
  .calculator-col {
    gap: 16px;
  }

  .info-card {
    padding: 20px 16px;
    border-radius: 16px;
  }

  .card-title {
    margin-bottom: 12px;
  }

  .wattage-info-card {
    margin-top: 16px;
  }

  .wattage-guidelines {
    padding-left: 18px;
  }

  /* --- Inputs and buttons --- */
  .search-select {
    padding: 10px 12px;
  }

  .search-suggestion-item {
    padding: 10px 12px;
  }

  .btn {
    padding: 12px 20px;
  }

  .full-width {
    margin-top: 20px;
  }

  .btn-ghost {
    margin-top: 10px;
  }

  /* --- Performance result --- */
  .result-empty {
    min-height: 120px;
  }

  .result-filled {
    gap: 16px;
  }

  .result-headline-row {
    flex-wrap: wrap;
    gap: 10px;
  }

  .score-row {
    gap: 10px;
    align-items: flex-start;
  }

  .score-name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .score-value {
    flex-shrink: 0;
  }

  .ai-explanation {
    padding: 10px 12px;
  }

  .legend-row {
    padding: 10px 12px;
  }

  /* --- AI sections: stack with a full-width button --- */
  .calc-ai-header {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
  }

  .calc-ai-btn {
    width: 100%;
    font-size: 15px;
    padding: 12px;
  }

  .calc-auth-gate-banner {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }

  .calc-auth-gate-link {
    width: 100%;
    text-align: center;
  }

  /* --- Wattage result --- */
  .tdp-stats-row {
    gap: 20px;
  }

  .psu-card {
    padding: 14px;
  }
}
      `}</style>
    </div>
  );
};
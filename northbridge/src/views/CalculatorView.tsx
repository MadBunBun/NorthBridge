import React, { useEffect, useState } from 'react';
import bgImage from '../assets/main bg.png';
import { supabase } from '../lib/supabaseClient';
import { estimatePerformanceScore, getPerformanceTier, PERFORMANCE_TIERS } from '../shared/performanceScore';
import { fetchCatalog } from '../shared/catalog';
import {
  explainPerformance,
  explainWattage,
  type PerformanceExplanationResponse,
  type WattageExplanationResponse,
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

  // AI Explanation States for calculator modules
  const [perfAi, setPerfAi] = useState<PerformanceExplanationResponse | null>(null);
  const [perfAiLoading, setPerfAiLoading] = useState(false);

  const [wattageAi, setWattageAi] = useState<WattageExplanationResponse | null>(null);
  const [wattageAiLoading, setWattageAiLoading] = useState(false);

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
    ) : (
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

        @media (max-width: 960px) {
          .calculator-layout {
            grid-template-columns: 1fr;
          }

          .wattage-layout {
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

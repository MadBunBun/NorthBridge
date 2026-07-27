import React, { useState } from 'react';
import bgImage from '../assets/main bg.png'; // place the provided background image here

// ---------------------------------------------
// Types
// ---------------------------------------------

interface PartOption {
  id: string;
  label: string;
}

interface ResolutionOption {
  id: string;
  label: string;
}

interface BottleneckResult {
  percentage: number;
  label: string;
  cpuLoad: number;
  gpuLoad: number;
  explanation: string;
}

type BalanceTier = 'excellent' | 'good' | 'noticeable' | 'poor';

// ---------------------------------------------
// Sample / mock data (front-end only, no backend wired up yet)
// ---------------------------------------------

const CPU_OPTIONS: PartOption[] = [
  { id: 'i5-1135g7', label: 'Intel Core i5-1135G7' },
  { id: 'ryzen5-7600x', label: 'AMD Ryzen 5 7600X' },
  { id: 'i5-14600k', label: 'Intel Core i5-14600K' },
];

const GPU_OPTIONS: PartOption[] = [
  { id: 'iris-xe', label: 'Intel Iris Xe' },
  { id: 'rtx-4060', label: 'NVIDIA GeForce RTX 4060' },
  { id: 'rtx-4070-super', label: 'NVIDIA GeForce RTX 4070 Super' },
];

const RESOLUTION_OPTIONS: ResolutionOption[] = [
  { id: '1080p', label: '1080p Resolution' },
  { id: '1440p', label: '1440p Resolution' },
  { id: '4k', label: '4K Resolution' },
];

const BREAKDOWN_LEGEND: { range: string; label: string; tier: BalanceTier }[] = [
  { range: '0-10%', label: 'Excellent balance, optimal performance', tier: 'excellent' },
  { range: '10-20%', label: 'Good balance, minor bottleneck', tier: 'good' },
  { range: '20-30%', label: 'Noticeable bottleneck, upgrade recommended', tier: 'noticeable' },
  { range: '30%+', label: 'Significant bottleneck, upgrade needed', tier: 'poor' },
];

// Mock result used when the user hits "Generate Build" with the default sample picks
const SAMPLE_RESULT: BottleneckResult = {
  percentage: 66,
  label: 'Poor Balance',
  cpuLoad: 95,
  gpuLoad: 55,
  explanation:
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Nunc vel nisi tristique, viverra ipsum vel, mollis lacus. Morbi varius, erat eget convallis rutrum, nulla eros laoreet augue, non congue nibh tortor id.',
};

// ---------------------------------------------
// Helpers
// ---------------------------------------------

const getTier = (percentage: number): BalanceTier => {
  if (percentage <= 10) return 'excellent';
  if (percentage <= 20) return 'good';
  if (percentage <= 30) return 'noticeable';
  return 'poor';
};

// ---------------------------------------------
// Component
// ---------------------------------------------

export const CalculatorView: React.FC = () => {
  const [cpu, setCpu] = useState<string>('');
  const [gpu, setGpu] = useState<string>('');
  const [resolution, setResolution] = useState<string>('');
  const [result, setResult] = useState<BottleneckResult | null>(null);

  const canGenerate = cpu !== '' && gpu !== '' && resolution !== '';

  const handleGenerate = () => {
    // placeholder calculation — swap for real logic / API call
    setResult(SAMPLE_RESULT);
  };

  const handleClear = () => {
    setCpu('');
    setGpu('');
    setResolution('');
    setResult(null);
  };

  return (
    <div className="calculator-view">
      <section className="calculator-header">
        <h1 className="page-title">Bottleneck Calculator</h1>
        <p className="page-desc">Pick a CPU and GPU to see which one holds the other back at your target resolution.</p>
      </section>

      <div className="calculator-layout">
        {/* ---------------- Left column ---------------- */}
        <div className="calculator-col">
          <div className="info-card">
            <h2 className="card-title">Check Laptop Specs</h2>
            <p className="card-text">
              Press <strong>Ctrl + Shift + Esc</strong> to open <strong>Task Manager</strong>, then go to the{' '}
              <strong>Performance tab</strong>. There you'll find your <strong>CPU, RAM, and GPU</strong> details.
            </p>
            <p className="card-text">
              To check screen resolution: <strong>Right-click desktop → Display settings</strong>.
            </p>
          </div>

          <div className="info-card">
            <h2 className="card-title">Choose your parts</h2>

            <label className="field-label">CPU</label>
            <select className="select-input" value={cpu} onChange={(e) => setCpu(e.target.value)}>
              <option value="">Search CPU</option>
              {CPU_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>

            <label className="field-label">GPU</label>
            <select className="select-input" value={gpu} onChange={(e) => setGpu(e.target.value)}>
              <option value="">Search GPU</option>
              {GPU_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>

            <label className="field-label">Resolution</label>
            <select className="select-input" value={resolution} onChange={(e) => setResolution(e.target.value)}>
              <option value="">Search Resolution</option>
              {RESOLUTION_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>

            <button className="btn btn-primary full-width" onClick={handleGenerate} disabled={!canGenerate}>
              Check Bottleneck
            </button>
            <button className="btn btn-ghost full-width" onClick={handleClear}>
              Clear Selection
            </button>
          </div>
        </div>

        {/* ---------------- Right column ---------------- */}
        <div className="calculator-col">
          <div className="info-card">
            <h2 className="card-title">Results Breakdown</h2>
            <ul className="legend-list">
              {BREAKDOWN_LEGEND.map((item) => (
                <li key={item.range}>
                  <span className={`legend-dot tier-${item.tier}`} />
                  <span className={`legend-range tier-${item.tier}`}>{item.range}:</span> {item.label}
                </li>
              ))}
            </ul>
          </div>

          <div className="info-card result-card">
            <h2 className="card-title">Result</h2>

            {!result ? (
              <div className="result-empty">Calculate to see results</div>
            ) : (
              <div className="result-filled">
                <div>
                  <span className={`result-percentage tier-${getTier(result.percentage)}`}>{result.percentage}%</span>
                  <span className={`result-label tier-${getTier(result.percentage)}`}>{result.label}</span>
                </div>

                <div className="load-row">
                  <span className="load-label">CPU Load</span>
                  <div className="load-track">
                    <div className="load-fill" style={{ width: `${result.cpuLoad}%` }} />
                  </div>
                </div>

                <div className="load-row">
                  <span className="load-label">GPU Load</span>
                  <div className="load-track">
                    <div className="load-fill" style={{ width: `${result.gpuLoad}%` }} />
                  </div>
                </div>

                <div className="ai-explanation">
                  <span className="ai-explanation-label">AI Explanation</span> of the part. {result.explanation}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{`
        :root {
          --gradient: linear-gradient(135deg, #1200B7, #5E2B4F);
          --gradient-soft: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          --border-soft: rgba(255, 255, 255, 0.12);
          --border-strong: rgba(255, 255, 255, 0.2);
          --text: #FFFFFF;
          --text-dim: rgba(255, 255, 255, 0.7);
          --text-faint: rgba(255, 255, 255, 0.45);
          --tier-excellent: #4ADE80;
          --tier-good: #60A5FA;
          --tier-noticeable: #FBBF24;
          --tier-poor: #FF6B6B;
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
          /* background-image/size/position/repeat/attachment removed from here */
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
          grid-template-columns: 30% 70%;   /* now this */
          gap: 24px;
          align-items: start;
        }

        .calculator-col {
          display: flex;
          flex-direction: column;
          gap: 24px;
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

        .select-input {
          width: 100%;
          font-size: var(--fs-md);
          font-weight: var(--fw-regular);
          padding: 12px 16px;
          border-radius: 10px;
          border: 1px solid var(--border-soft);
          background: rgba(255, 255, 255, 0.03);
          color: var(--text);
          appearance: none;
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

        /* ---------------- Results breakdown legend ---------------- */

        .legend-list {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .legend-list li {
          font-size: var(--fs-md);
          font-weight: var(--fw-regular);
          color: var(--text-dim);
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .legend-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          flex-shrink: 0;
        }

        .legend-range {
          font-weight: var(--fw-bold);
        }

        .tier-excellent { color: var(--tier-excellent); }
        .tier-good { color: var(--tier-good); }
        .tier-noticeable { color: var(--tier-noticeable); }
        .tier-poor { color: var(--tier-poor); }

        .legend-dot.tier-excellent { background: var(--tier-excellent); }
        .legend-dot.tier-good { background: var(--tier-good); }
        .legend-dot.tier-noticeable { background: var(--tier-noticeable); }
        .legend-dot.tier-poor { background: var(--tier-poor); }

        /* ---------------- Result card ---------------- */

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
        }

        .result-label {
          font-size: var(--fs-md);
          font-weight: var(--fw-medium);
          display: block;
        }

        .load-row {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .load-label {
          font-size: var(--fs-sm);
          font-weight: var(--fw-medium);
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #8CA0FF;
        }

        .load-track {
          width: 100%;
          height: 6px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.1);
          overflow: hidden;
        }

        .load-fill {
          height: 100%;
          background: var(--gradient);
          border-radius: 999px;
        }

        .ai-explanation {
          font-size: var(--fs-md);   /* was var(--fs-sm) */
          font-weight: var(--fw-regular);
          color: var(--text-dim);
          border-left: 2px solid #4C6EF5;
          padding: 12px 16px;
          background: rgba(76, 110, 245, 0.06);
          border-radius: 0 8px 8px 0;
        }

        .ai-explanation-label {
          font-weight: var(--fw-bold);
          color: var(--text);
        }

        @media (max-width: 960px) {
          .calculator-layout {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};
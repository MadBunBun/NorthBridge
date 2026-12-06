import React, { useMemo, useState } from 'react';
import type { Category, Product } from '../../models/ProductModel';
import type { PortsByPart } from '../../shared/compatibility';
import { calculateBuildWattage, type PsuStatus } from '../../shared/wattageCalculator';

interface BuilderWattageCardProps {
  selectedParts: Partial<Record<Category, Product | null>>;
  portsByPart?: PortsByPart | null;
}

const STATUS_META: Record<
  Exclude<PsuStatus, 'empty'>,
  { pill: string; toneClass: string }
> = {
  sufficient: { pill: 'Healthy', toneClass: 'wattage-tone-ok' },
  tight: { pill: 'Tight', toneClass: 'wattage-tone-warn' },
  underpowered: { pill: 'Underpowered', toneClass: 'wattage-tone-danger' },
  'no-psu': { pill: 'No PSU', toneClass: 'wattage-tone-neutral' },
};

export const BuilderWattageCard: React.FC<BuilderWattageCardProps> = ({
  selectedParts,
  portsByPart,
}) => {
  const [showBreakdown, setShowBreakdown] = useState(false);

  const summary = useMemo(
    () => calculateBuildWattage(selectedParts, portsByPart),
    [selectedParts, portsByPart]
  );

  const {
    estimatedLoadWatts,
    recommendedPsuWatts,
    gpuRecommendedPsuWatts,
    gpuFloorApplied,
    psuCapacityWatts,
    psuStatus,
    utilizationPercent,
    items,
    assumedCount,
  } = summary;

  const targetReferenceWatts = psuCapacityWatts ?? recommendedPsuWatts;
  const rawBarPercent =
    targetReferenceWatts > 0
      ? Math.round((estimatedLoadWatts / targetReferenceWatts) * 100)
      : 0;
  const clampedBarPercent = Math.max(0, Math.min(100, rawBarPercent));

  const statusMeta = psuStatus === 'empty' ? null : STATUS_META[psuStatus];

  const statusMessage = (() => {
    if (psuStatus === 'sufficient' && psuCapacityWatts !== null) {
      const spare = psuCapacityWatts - estimatedLoadWatts;
      return `${psuCapacityWatts}W PSU meets the ${recommendedPsuWatts}W recommendation (~${spare}W spare headroom).`;
    }
    if (psuStatus === 'tight' && psuCapacityWatts !== null) {
      return `${psuCapacityWatts}W PSU covers peak draw, but sits below the ${recommendedPsuWatts}W (+20% headroom) target.`;
    }
    if (psuStatus === 'underpowered' && psuCapacityWatts !== null) {
      if (gpuRecommendedPsuWatts !== null && psuCapacityWatts < gpuRecommendedPsuWatts) {
        return `${psuCapacityWatts}W PSU is below the GPU's ${gpuRecommendedPsuWatts}W minimum requirement. Upgrade to ${recommendedPsuWatts}W+.`;
      }
      return `${psuCapacityWatts}W PSU is below the ${estimatedLoadWatts}W estimated load. Upgrade to ${recommendedPsuWatts}W+.`;
    }
    if (psuStatus === 'no-psu') {
      return `Aim for at least a ${recommendedPsuWatts}W PSU for stable headroom under load.`;
    }
    return '';
  })();

  return (
    <section className="wattage-sidebar-card" aria-label="PSU Wattage Estimator">
      <div className="wattage-card-head">
        <div className="wattage-card-title-wrap">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#8ca0ff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
          </svg>
          <h3 className="wattage-card-title">PSU Wattage</h3>
        </div>
        {statusMeta && (
          <span className={`wattage-status-pill ${statusMeta.toneClass}`}>
            {statusMeta.pill}
          </span>
        )}
      </div>

      {psuStatus === 'empty' ? (
        <p className="wattage-empty-text">
          {psuCapacityWatts !== null
            ? `${psuCapacityWatts}W PSU selected. Pick or generate components to measure estimated load and headroom.`
            : 'Pick or generate components to live-estimate power draw and recommended PSU wattage.'}
        </p>
      ) : (
        <>
          <div className="wattage-metrics-grid">
            <div className="wattage-metric-tile">
              <span className="wattage-metric-label">Est. Load</span>
              <span className="wattage-metric-value">{estimatedLoadWatts}W</span>
            </div>
            <div className="wattage-metric-tile wattage-metric-tile-accent">
              <span className="wattage-metric-label">Recommended</span>
              <span className="wattage-metric-value">{recommendedPsuWatts}W</span>
            </div>
          </div>

          <div className="wattage-meter-block">
            <div className="wattage-meter-meta">
              <span>
                {psuCapacityWatts !== null
                  ? `Selected PSU: ${psuCapacityWatts}W`
                  : `Target PSU: ${recommendedPsuWatts}W`}
              </span>
              <span className="wattage-meter-pct">
                {utilizationPercent !== null ? `${utilizationPercent}% load` : `${rawBarPercent}% of target`}
              </span>
            </div>
            <div
              className="wattage-meter-track"
              role="progressbar"
              aria-label="Estimated power supply load"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={clampedBarPercent}
            >
              <div
                className={`wattage-meter-fill ${statusMeta?.toneClass ?? 'wattage-tone-neutral'}`}
                style={{ width: `${clampedBarPercent}%` }}
              />
            </div>
          </div>

          <div className={`wattage-status-note ${statusMeta?.toneClass ?? 'wattage-tone-neutral'}`}>
            <span>{statusMessage}</span>
            {gpuFloorApplied && gpuRecommendedPsuWatts !== null && (
              <span className="wattage-floor-note">
                Floored to GPU minimum ({gpuRecommendedPsuWatts}W).
              </span>
            )}
          </div>

          <button
            type="button"
            className="wattage-breakdown-toggle"
            aria-expanded={showBreakdown}
            onClick={() => setShowBreakdown((prev) => !prev)}
          >
            <span className={`wattage-chev ${showBreakdown ? 'open' : ''}`}>›</span>
            <span>
              Breakdown ({items.length} {items.length === 1 ? 'part' : 'parts'}
              {assumedCount > 0 ? ` · ${assumedCount} est.` : ''})
            </span>
          </button>

          {showBreakdown && (
            <div className="wattage-breakdown-panel">
              <ul className="wattage-breakdown-list">
                {items.map((item) => (
                  <li
                    key={item.category}
                    className="wattage-breakdown-row"
                    title={item.reason}
                  >
                    <div className="wattage-breakdown-left">
                      <span className="wattage-breakdown-cat">{item.category}</span>
                      <span className="wattage-breakdown-name">{item.productName}</span>
                    </div>
                    <div className="wattage-breakdown-right">
                      <span className="wattage-breakdown-watts">{item.watts}W</span>
                      <span
                        className={`wattage-source-badge ${
                          item.source === 'spec' ? 'wattage-source-spec' : 'wattage-source-est'
                        }`}
                      >
                        {item.source === 'spec' ? 'Spec' : 'Est.'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="wattage-footnote">
                Recommended PSU adds +20% headroom (rounded to 50W). Parts without TDP specs use conservative minimum defaults.
              </p>
            </div>
          )}
        </>
      )}

      <style>{`
        .wattage-sidebar-card {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 14px;
          color: #FFFFFF;
          box-sizing: border-box;
        }

        .wattage-card-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }

        .wattage-card-title-wrap {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }

        .wattage-card-title {
          font-size: 20px;
          font-weight: 700;
          margin: 0;
          color: #FFFFFF;
        }

        .wattage-status-pill {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          padding: 3px 9px;
          border-radius: 999px;
          border: 1px solid transparent;
          white-space: nowrap;
        }

        .wattage-status-pill.wattage-tone-ok {
          color: #34d399;
          background: rgba(52, 211, 153, 0.12);
          border-color: rgba(52, 211, 153, 0.28);
        }

        .wattage-status-pill.wattage-tone-warn {
          color: #fbbf24;
          background: rgba(245, 158, 11, 0.14);
          border-color: rgba(245, 158, 11, 0.32);
        }

        .wattage-status-pill.wattage-tone-danger {
          color: #f87171;
          background: rgba(248, 113, 113, 0.12);
          border-color: rgba(248, 113, 113, 0.3);
        }

        .wattage-status-pill.wattage-tone-neutral {
          color: #8ca0ff;
          background: rgba(140, 160, 255, 0.1);
          border-color: rgba(140, 160, 255, 0.28);
        }

        .wattage-empty-text {
          margin: 0;
          font-size: 13px;
          line-height: 1.5;
          color: rgba(255, 255, 255, 0.62);
        }

        .wattage-metrics-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }

        .wattage-metric-tile {
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 10px;
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .wattage-metric-tile-accent {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.22), rgba(94, 43, 79, 0.22));
          border-color: rgba(140, 160, 255, 0.28);
        }

        .wattage-metric-label {
          font-size: 11px;
          font-weight: 500;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: rgba(255, 255, 255, 0.6);
        }

        .wattage-metric-value {
          font-size: 22px;
          font-weight: 700;
          color: #FFFFFF;
          line-height: 1.15;
        }

        .wattage-meter-block {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .wattage-meter-meta {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.72);
        }

        .wattage-meter-pct {
          font-weight: 600;
          color: #FFFFFF;
          white-space: nowrap;
        }

        .wattage-meter-track {
          width: 100%;
          height: 8px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          overflow: hidden;
        }

        .wattage-meter-fill {
          height: 100%;
          border-radius: 999px;
          transition: width 0.25s ease;
        }

        .wattage-meter-fill.wattage-tone-ok,
        .wattage-meter-fill.wattage-tone-neutral {
          background: linear-gradient(90deg, #4f46e5, #8b7cf6);
        }

        .wattage-meter-fill.wattage-tone-warn {
          background: linear-gradient(90deg, #d97706, #fbbf24);
        }

        .wattage-meter-fill.wattage-tone-danger {
          background: linear-gradient(90deg, #dc2626, #f87171);
        }

        .wattage-status-note {
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding: 10px 12px;
          border-radius: 10px;
          font-size: 12px;
          line-height: 1.45;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.03);
          color: rgba(255, 255, 255, 0.85);
        }

        .wattage-status-note.wattage-tone-ok {
          background: rgba(52, 211, 153, 0.08);
          border-color: rgba(52, 211, 153, 0.25);
          color: #d1fae5;
        }

        .wattage-status-note.wattage-tone-warn {
          background: rgba(245, 158, 11, 0.1);
          border-color: rgba(245, 158, 11, 0.28);
          color: #fef3c7;
        }

        .wattage-status-note.wattage-tone-danger {
          background: rgba(248, 113, 113, 0.1);
          border-color: rgba(248, 113, 113, 0.28);
          color: #fee2e2;
        }

        .wattage-status-note.wattage-tone-neutral {
          background: rgba(140, 160, 255, 0.08);
          border-color: rgba(140, 160, 255, 0.28);
          color: rgba(255, 255, 255, 0.88);
        }

        .wattage-floor-note {
          font-size: 11px;
          opacity: 0.85;
        }

        .wattage-breakdown-toggle {
          background: none;
          border: none;
          padding: 2px 0;
          color: rgba(255, 255, 255, 0.78);
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 7px;
          text-align: left;
          font-family: inherit;
        }

        .wattage-breakdown-toggle:hover {
          color: #FFFFFF;
        }

        .wattage-chev {
          display: inline-block;
          font-size: 16px;
          line-height: 1;
          transition: transform 0.15s ease;
        }

        .wattage-chev.open {
          transform: rotate(90deg);
        }

        .wattage-breakdown-panel {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding-top: 8px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }

        .wattage-breakdown-list {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .wattage-breakdown-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          font-size: 12px;
        }

        .wattage-breakdown-left {
          display: flex;
          flex-direction: column;
          min-width: 0;
          flex: 1;
        }

        .wattage-breakdown-cat {
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: rgba(255, 255, 255, 0.58);
        }

        .wattage-breakdown-name {
          color: rgba(255, 255, 255, 0.9);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .wattage-breakdown-right {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
        }

        .wattage-breakdown-watts {
          font-weight: 600;
          color: #FFFFFF;
        }

        .wattage-source-badge {
          font-size: 10px;
          font-weight: 600;
          padding: 2px 6px;
          border-radius: 999px;
          border: 1px solid transparent;
        }

        .wattage-source-spec {
          color: #8ca0ff;
          background: rgba(140, 160, 255, 0.12);
          border-color: rgba(140, 160, 255, 0.3);
        }

        .wattage-source-est {
          color: rgba(255, 255, 255, 0.7);
          background: rgba(255, 255, 255, 0.05);
          border-color: rgba(255, 255, 255, 0.14);
        }

        .wattage-footnote {
          margin: 0;
          font-size: 11px;
          line-height: 1.45;
          color: rgba(255, 255, 255, 0.52);
        }

        @media (max-width: 600px) {
          .wattage-sidebar-card {
            padding: 20px;
          }

          .wattage-card-title {
            font-size: 18px;
          }

          .wattage-metric-value {
            font-size: 20px;
          }
        }
      `}</style>
    </section>
  );
};

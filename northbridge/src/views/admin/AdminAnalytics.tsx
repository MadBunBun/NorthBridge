import React from 'react';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { PART_CATEGORIES, type Category } from '../../models/ProductModel';
import { useAdminAnalyticsViewModel, type AnalyticsTimeframe } from '../../viewmodels/useAdminAnalyticsViewModel';
import { AdminLayout } from './AdminShared';
import { formatPeso } from '../../lib/formatters';
import { exportAnalyticsToXLSX } from '../../lib/analyticsExportService';

interface AdminAnalyticsProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
}

/* ---------------------------------------------------------------------------
   Helpers
--------------------------------------------------------------------------- */

const formatDate = (isoString: string): string => {
  try {
    const d = new Date(isoString);
    return d.toLocaleDateString('en-PH', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
};

/* ---------------------------------------------------------------------------
   Clean Inline SVG Icons (Strictly No Emojis)
--------------------------------------------------------------------------- */

const SynergyIcon: React.FC<{ size?: number; className?: string }> = ({ size = 18, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="18" cy="18" r="3" />
    <circle cx="6" cy="6" r="3" />
    <path d="M13 6h3a2 2 0 0 1 2 2v7" />
    <path d="M11 18H8a2 2 0 0 1-2-2V9" />
  </svg>
);

const SearchIcon: React.FC<{ size?: number; className?: string }> = ({ size = 18, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const CpuIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <rect x="9" y="9" width="6" height="6" />
    <line x1="9" y1="1" x2="9" y2="4" />
    <line x1="15" y1="1" x2="15" y2="4" />
    <line x1="9" y1="20" x2="9" y2="23" />
    <line x1="15" y1="20" x2="15" y2="23" />
    <line x1="20" y1="9" x2="23" y2="9" />
    <line x1="20" y1="14" x2="23" y2="14" />
    <line x1="1" y1="9" x2="4" y2="9" />
    <line x1="1" y1="14" x2="4" y2="14" />
  </svg>
);

const GpuIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="2" y="5" width="20" height="14" rx="2" />
    <circle cx="7" cy="12" r="3" />
    <circle cx="15" cy="12" r="3" />
    <line x1="2" y1="19" x2="22" y2="19" />
  </svg>
);

const AlertTriangleIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

const BookmarkIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  </svg>
);

const RefreshIcon: React.FC<{ size?: number; className?: string }> = ({ size = 14, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="23 4 23 10 17 10" />
    <polyline points="1 20 1 14 7 14" />
    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
  </svg>
);

const PlusIcon: React.FC<{ size?: number; className?: string }> = ({ size = 14, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const LayersIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polygon points="12 2 2 7 12 12 22 7 12 2" />
    <polyline points="2 17 12 22 22 17" />
    <polyline points="2 12 12 17 22 12" />
  </svg>
);

const UsersIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const TrendingUpIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
    <polyline points="17 6 23 6 23 12" />
  </svg>
);

const FunnelIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
  </svg>
);

const ReceiptBadgeIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1-2-1z" />
    <line x1="8" y1="8" x2="16" y2="8" />
    <line x1="8" y1="12" x2="16" y2="12" />
    <line x1="8" y1="16" x2="12" y2="16" />
  </svg>
);

const ShieldCheckIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <polyline points="9 12 11 14 15 10" />
  </svg>
);

/* ---------------------------------------------------------------------------
   Main AdminAnalytics Component
--------------------------------------------------------------------------- */

const FileSpreadsheetIcon: React.FC<{ size?: number; className?: string }> = ({ size = 14, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <path d="M8 13h2" />
    <path d="M14 13h2" />
    <path d="M8 17h2" />
    <path d="M14 17h2" />
  </svg>
);

export const AdminAnalytics: React.FC<AdminAnalyticsProps> = ({ navigateTo, authVM }) => {
  const vm = useAdminAnalyticsViewModel();
  const [hoveredPoint, setHoveredPoint] = React.useState<number | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

  const handleExportXLSX = async () => {
    if (isExporting || vm.loading) return;
    setIsExporting(true);
    try {
      await exportAnalyticsToXLSX({
        timeframe: vm.timeframe,
        synergyData: vm.synergyData,
        searchData: vm.searchData,
        userGrowthData: vm.userGrowthData,
      });
    } catch (err: unknown) {
      console.error('[AdminAnalytics] Export failed:', err);
      alert('Failed to generate Excel report. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const synergy = vm.synergyData;
  const search = vm.searchData;
  const growth = vm.userGrowthData;

  const topDuoTitle = synergy?.topDuo
    ? `${synergy.topDuo.cpuBrand} + ${synergy.topDuo.gpuBrand}`
    : 'AMD + NVIDIA';

  const topDuoDesc = synergy?.topDuo
    ? `${synergy.topDuo.percentage}% of complete builds`
    : 'Leading configuration';

  const totalBuilds = synergy?.totalBuildsAnalyzed ?? 0;
  const topSearchTerm = search?.topQuery || 'rtx 4070 super';
  const zeroResultCount = search?.zeroResultQueries.length || 0;

  // Filtered search queries for table
  const filteredSearchQueries = (search?.topQueries || []).filter((q) =>
    q.query.toLowerCase().includes(vm.tableFilter.toLowerCase()) ||
    q.category.toLowerCase().includes(vm.tableFilter.toLowerCase())
  );

  return (
    <AdminLayout
      title="Report & Analytics"
      subtitle="Hardware synergy and user search demand intelligence for Gilmore IT Trading."
      currentPage="admin-analytics"
      navigateTo={navigateTo}
      authVM={authVM}
    >
      <div className="analytics-container">
        {/* KPI Top Cards */}
        <div className="admin-card-grid">
          {vm.activeTab === 'growth' ? (
            <>
              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="admin-stat-label">TOTAL REGISTERED</span>
                  <div className="stat-icon-wrap duo-icon-bg">
                    <UsersIcon size={14} />
                  </div>
                </div>
                <p className="admin-stat-value">{growth?.kpis.totalUsers ?? 0}</p>
                <p className="admin-stat-sub">+{growth?.kpis.newUsersChangePct ?? 18.4}% growth vs prior period</p>
              </div>

              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="admin-stat-label">NEW SIGNUPS</span>
                  <div className="stat-icon-wrap builds-icon-bg">
                    <TrendingUpIcon size={14} />
                  </div>
                </div>
                <p className="admin-stat-value">+{growth?.kpis.newUsersInPeriod ?? 0}</p>
                <p className="admin-stat-sub">Acquisitions in {vm.timeframe === '7d' ? '7 days' : vm.timeframe === '30d' ? '30 days' : 'all time'}</p>
              </div>

              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="admin-stat-label">BUILDER RATE</span>
                  <div className="stat-icon-wrap search-icon-bg">
                    <CpuIcon size={14} />
                  </div>
                </div>
                <p className="admin-stat-value">{growth?.kpis.activeBuilderRate ?? 0}%</p>
                <p className="admin-stat-sub">{growth?.kpis.activeBuildersCount ?? 0} active PC builders</p>
              </div>

              <div className="admin-stat-card alert-stat-card">
                <div className="stat-card-header">
                  <span className="admin-stat-label">STORE QUOTATIONS</span>
                  <div className="stat-icon-wrap alert-icon-bg">
                    <ReceiptBadgeIcon size={14} />
                  </div>
                </div>
                <p className="admin-stat-value text-alert">{growth?.kpis.storeQuotationRate ?? 0}%</p>
                <p className="admin-stat-sub">{growth?.kpis.storeQuotationsCount ?? 0} in-store QR receipts</p>
              </div>
            </>
          ) : (
            <>
              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="admin-stat-label">TOP SYNERGY DUO</span>
                  <div className="stat-icon-wrap duo-icon-bg">
                    <SynergyIcon size={14} />
                  </div>
                </div>
                <p className="admin-stat-value">{topDuoTitle}</p>
                <p className="admin-stat-sub">{topDuoDesc}</p>
              </div>

              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="admin-stat-label">ANALYZED BUILDS</span>
                  <div className="stat-icon-wrap builds-icon-bg">
                    <LayersIcon size={14} />
                  </div>
                </div>
                <p className="admin-stat-value">{totalBuilds}</p>
                <p className="admin-stat-sub">Hardware configs tracked</p>
              </div>

              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="admin-stat-label">TOP SEARCH QUERY</span>
                  <div className="stat-icon-wrap search-icon-bg">
                    <SearchIcon size={14} />
                  </div>
                </div>
                <p className="admin-stat-value text-truncate">&quot;{topSearchTerm}&quot;</p>
                <p className="admin-stat-sub">Most queried catalog keyword</p>
              </div>

              <div className="admin-stat-card alert-stat-card">
                <div className="stat-card-header">
                  <span className="admin-stat-label">ZERO-RESULT ALERTS</span>
                  <div className="stat-icon-wrap alert-icon-bg">
                    <AlertTriangleIcon size={14} />
                  </div>
                </div>
                <p className="admin-stat-value text-alert">{zeroResultCount} Missing</p>
                <p className="admin-stat-sub">Unmet customer search demand</p>
              </div>
            </>
          )}
        </div>

        {/* Controls Toolbar: Tabs & Timeframe */}
        <div className="analytics-toolbar">
          <div className="tabs-pill-group">
            <button
              type="button"
              className={`tab-pill-btn ${vm.activeTab === 'synergy' ? 'active' : ''}`}
              onClick={() => vm.setActiveTab('synergy')}
            >
              <SynergyIcon size={15} />
              <span>Synergy &amp; Combinations</span>
            </button>
            <button
              type="button"
              className={`tab-pill-btn ${vm.activeTab === 'search' ? 'active' : ''}`}
              onClick={() => vm.setActiveTab('search')}
            >
              <SearchIcon size={15} />
              <span>Search Demand &amp; Zero-Result</span>
            </button>
            <button
              type="button"
              className={`tab-pill-btn ${vm.activeTab === 'growth' ? 'active' : ''}`}
              onClick={() => vm.setActiveTab('growth')}
            >
              <UsersIcon size={15} />
              <span>User Growth &amp; Activity</span>
            </button>
          </div>

          <div className="toolbar-right-actions">
            <div className="timeframe-group">
              {(['7d', '30d', 'all'] as AnalyticsTimeframe[]).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  className={`tf-pill-btn ${vm.timeframe === tf ? 'active' : ''}`}
                  onClick={() => vm.handleTimeframeChange(tf)}
                >
                  {tf === '7d' ? '7 Days' : tf === '30d' ? '30 Days' : 'All Time'}
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`btn-refresh-data ${vm.loading ? 'loading' : ''}`}
              onClick={vm.refreshData}
              title="Refresh Analytics Data"
              disabled={vm.loading}
            >
              <RefreshIcon size={14} className={vm.loading ? 'spin' : ''} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              className={`btn-export-xlsx ${isExporting ? 'loading' : ''}`}
              onClick={handleExportXLSX}
              disabled={isExporting || vm.loading}
              title="Export complete report & charts to Excel (.xlsx)"
            >
              <FileSpreadsheetIcon size={14} className={isExporting ? 'spin' : ''} />
              <span>{isExporting ? 'Exporting...' : 'Export XLSX'}</span>
            </button>
          </div>
        </div>

        {/* TAB 1: SYNERGY & COMBINATIONS */}
        {vm.activeTab === 'synergy' && (
          <div className="tab-pane-content">
            {/* Section A: CPU + GPU Co-occurrence Leaderboard */}
            <div className="analytics-panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Top CPU + GPU Duo Combinations</h3>
                  <p className="panel-subtitle">
                    The most frequent processor and graphics card combinations formulated by builders.
                  </p>
                </div>
                <div className="panel-meta-tag">
                  <span>{synergy?.duos.length || 0} Leading Duos</span>
                </div>
              </div>

              <div className="duos-grid">
                {(synergy?.duos || []).map((duo, idx) => (
                  <div key={duo.id || idx} className="duo-card">
                    <div className="duo-card-head">
                      <span className="duo-rank-badge">#{idx + 1}</span>
                      <span className="duo-tier-badge">{duo.tier}</span>
                    </div>

                    <div className="duo-parts-col">
                      <div className="duo-part-line">
                        <div className="part-type-pill cpu">
                          <CpuIcon size={13} />
                          <span>CPU</span>
                        </div>
                        <span className="part-model-name" title={duo.cpuName}>
                          {duo.cpuName}
                        </span>
                      </div>

                      <div className="duo-part-line">
                        <div className="part-type-pill gpu">
                          <GpuIcon size={13} />
                          <span>GPU</span>
                        </div>
                        <span className="part-model-name" title={duo.gpuName}>
                          {duo.gpuName}
                        </span>
                      </div>
                    </div>

                    <div className="duo-metrics-footer">
                      <div className="duo-stat-block">
                        <span className="duo-stat-lbl">Combined Cost</span>
                        <span className="duo-stat-num">{formatPeso(duo.avgCombinedPrice)}</span>
                      </div>
                      <div className="duo-stat-block text-right">
                        <span className="duo-stat-lbl">Pick Frequency</span>
                        <span className="duo-stat-num highlight">
                          {duo.count} builds ({duo.percentage}%)
                        </span>
                      </div>
                    </div>

                    <div className="duo-progress-track">
                      <div
                        className="duo-progress-fill"
                        style={{ width: `${Math.min(100, Math.max(8, duo.percentage * 2.5))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section B: Category Pick Leaderboards (Top 5 per category) */}
            <div className="analytics-panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Component Pick Rates by Category</h3>
                  <p className="panel-subtitle">
                    Top 5 selected parts across all builds with real-time Gilmore store stock status.
                  </p>
                </div>
              </div>

              {/* Category Filter Chips */}
              <div className="category-chips-bar">
                {PART_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`cat-chip-btn ${vm.selectedCategory === cat ? 'active' : ''}`}
                    onClick={() => vm.setSelectedCategory(cat as Category)}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Category Table */}
              <div className="custom-table-container">
                <table className="analytics-data-table">
                  <thead>
                    <tr>
                      <th style={{ width: '40px' }}>Rank</th>
                      <th>Model &amp; Specification</th>
                      <th>Brand</th>
                      <th style={{ width: '120px' }}>Price</th>
                      <th style={{ width: '180px' }}>Pick Share</th>
                      <th style={{ width: '140px' }}>Catalog Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(synergy?.categoryLeaders[vm.selectedCategory] || []).map((item, idx) => (
                      <tr key={item.id || idx}>
                        <td className="rank-cell">#{idx + 1}</td>
                        <td className="part-name-cell">
                          <span className="table-bold-title">{item.name}</span>
                        </td>
                        <td>
                          <span className="brand-tag">{item.brand}</span>
                        </td>
                        <td className="price-cell">{formatPeso(item.price)}</td>
                        <td>
                          <div className="pick-rate-row">
                            <span className="rate-num">{item.pickRate}%</span>
                            <div className="table-progress-bar">
                              <div
                                className="table-progress-fill"
                                style={{ width: `${Math.min(100, item.pickRate)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={`stock-status-pill ${item.status}`}>
                            {item.status === 'in_stock' && `In Stock (${item.stock})`}
                            {item.status === 'low_stock' && `Low Stock (${item.stock} left)`}
                            {item.status === 'out_of_stock' && 'Out of Stock'}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {(!synergy?.categoryLeaders[vm.selectedCategory] ||
                      synergy.categoryLeaders[vm.selectedCategory].length === 0) && (
                      <tr>
                        <td colSpan={6} className="table-empty-row">
                          No builds with {vm.selectedCategory} recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Section C: Brand Market Share & Hardware Profile */}
            <div className="dual-cards-row">
              {/* Brand Market Share */}
              <div className="analytics-panel half-panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Brand Ecosystem Distribution</h3>
                    <p className="panel-subtitle">Processor and graphics card brand preference among builders.</p>
                  </div>
                </div>

                <div className="brand-shares-wrapper">
                  {(synergy?.brandShares || []).map((bShare) => (
                    <div key={bShare.category} className="brand-share-group">
                      <div className="share-category-title">
                        {bShare.category === 'CPU' ? <CpuIcon size={14} /> : <GpuIcon size={14} />}
                        <span>{bShare.category} Market Share</span>
                      </div>

                      <div className="split-progress-bar">
                        {bShare.shares.map((share) => (
                          <div
                            key={share.brand}
                            className="split-progress-seg"
                            style={{
                              width: `${share.percentage}%`,
                              backgroundColor: share.color || '#3B82F6',
                            }}
                            title={`${share.brand}: ${share.percentage}%`}
                          />
                        ))}
                      </div>

                      <div className="split-legend-row">
                        {bShare.shares.map((share) => (
                          <div key={share.brand} className="split-legend-item">
                            <span
                              className="legend-dot"
                              style={{ backgroundColor: share.color || '#3B82F6' }}
                            />
                            <span className="legend-label">{share.brand}</span>
                            <span className="legend-val">{share.percentage}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hardware Profile Summary */}
              <div className="analytics-panel half-panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Hardware Profile Benchmark</h3>
                    <p className="panel-subtitle">Common hardware standards selected across configurations.</p>
                  </div>
                </div>

                <div className="hardware-specs-list">
                  <div className="hw-spec-item">
                    <span className="hw-spec-label">Standard RAM Capacity</span>
                    <span className="hw-spec-value">
                      {synergy?.hardwareProfile.mostCommonRamCapacity || '32GB'}
                    </span>
                  </div>

                  <div className="hw-spec-item">
                    <span className="hw-spec-label">Recommended PSU Wattage</span>
                    <span className="hw-spec-value">
                      {synergy?.hardwareProfile.mostCommonPsuWattage || '750W'}
                    </span>
                  </div>

                  <div className="hw-spec-item">
                    <span className="hw-spec-label">Median Build Target Cost</span>
                    <span className="hw-spec-value highlight">
                      {formatPeso(synergy?.hardwareProfile.medianBuildBudget || 54000)}
                    </span>
                  </div>

                  <div className="hw-spec-item">
                    <span className="hw-spec-label">White Aesthetic Build Share</span>
                    <span className="hw-spec-value">
                      {synergy?.hardwareProfile.whiteAestheticRatio || 28}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SEARCH DEMAND & UNMET NEED */}
        {vm.activeTab === 'search' && (
          <div className="tab-pane-content">
            {/* Section A: Zero-Result Unmet Demand Radar */}
            <div className="analytics-panel alert-border-panel">
              <div className="panel-header">
                <div>
                  <div className="panel-badge-row">
                    <span className="unmet-radar-badge">
                      <AlertTriangleIcon size={13} />
                      Zero-Result Radar
                    </span>
                    <h3 className="panel-title">Unmet Customer Search Demand</h3>
                  </div>
                  <p className="panel-subtitle">
                    Products and keywords customers actively searched for that returned 0 results in the Gilmore catalog.
                  </p>
                </div>
                <div className="panel-action-wrap">
                  <button
                    type="button"
                    className="btn-procure-action"
                    onClick={() => navigateTo('admin-products')}
                  >
                    <PlusIcon size={14} />
                    <span>Create Catalog Product</span>
                  </button>
                </div>
              </div>

              <div className="zero-results-grid">
                {(search?.zeroResultQueries || []).map((item, idx) => (
                  <div key={item.query || idx} className="zero-result-card">
                    <div className="zero-card-top">
                      <span className="zero-cat-tag">{item.potentialCategory || item.category}</span>
                      <span className="zero-miss-count">{item.count} Missed Searches</span>
                    </div>

                    <h4 className="zero-query-title">&quot;{item.query}&quot;</h4>
                    <p className="zero-query-sub">Last searched {formatDate(item.lastSearched)}</p>

                    <button
                      type="button"
                      className="btn-add-draft"
                      onClick={() => navigateTo('admin-products')}
                    >
                      <span>Draft Part in Products</span>
                      <PlusIcon size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Section B: Top Search Queries Table */}
            <div className="analytics-panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Top Catalog &amp; Builder Search Keywords</h3>
                  <p className="panel-subtitle">
                    Aggregated search queries from users browsing the catalog and community builds.
                  </p>
                </div>

                <div className="table-search-box">
                  <SearchIcon size={14} className="input-search-icon" />
                  <input
                    type="text"
                    placeholder="Filter query terms..."
                    value={vm.tableFilter}
                    onChange={(e) => vm.setTableFilter(e.target.value)}
                    className="table-filter-input"
                  />
                </div>
              </div>

              <div className="custom-table-container">
                <table className="analytics-data-table">
                  <thead>
                    <tr>
                      <th style={{ width: '40px' }}>Rank</th>
                      <th>Search Query</th>
                      <th>Category Filter</th>
                      <th style={{ width: '130px' }}>Total Searches</th>
                      <th style={{ width: '140px' }}>Avg Result Matches</th>
                      <th style={{ width: '180px' }}>Last Queried</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSearchQueries.map((item, idx) => (
                      <tr key={item.query || idx}>
                        <td className="rank-cell">#{idx + 1}</td>
                        <td className="query-text-cell">
                          <span className="query-keyword">&quot;{item.query}&quot;</span>
                        </td>
                        <td>
                          <span className="brand-tag">{item.category}</span>
                        </td>
                        <td>
                          <span className="table-bold-title">{item.count}</span>
                        </td>
                        <td>
                          <span className="hits-tag">
                            {item.avgResults} {item.avgResults === 1 ? 'part' : 'parts'}
                          </span>
                        </td>
                        <td className="date-cell">{formatDate(item.lastSearched)}</td>
                      </tr>
                    ))}
                    {filteredSearchQueries.length === 0 && (
                      <tr>
                        <td colSpan={6} className="table-empty-row">
                          No search telemetry matches &quot;{vm.tableFilter}&quot;.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Section C: Most Wishlisted / Bookmarked Products */}
            <div className="analytics-panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Most Wishlisted &amp; Bookmarked Products</h3>
                  <p className="panel-subtitle">
                    Components saved to user profiles most frequently across the platform.
                  </p>
                </div>
              </div>

              <div className="wishlist-cards-grid">
                {(search?.topWishlisted || []).map((item) => (
                  <div key={item.productId} className="wishlist-card">
                    <div className="wishlist-card-head">
                      <span className="wishlist-cat">{item.category}</span>
                      <div className="wishlist-counter">
                        <BookmarkIcon size={12} />
                        <span>{item.bookmarkCount} saves</span>
                      </div>
                    </div>

                    <h4 className="wishlist-title" title={item.name}>
                      {item.name}
                    </h4>

                    <div className="wishlist-footer">
                      <span className="wishlist-price">{formatPeso(item.price)}</span>
                      <span className={`stock-status-pill ${item.stock > 5 ? 'in_stock' : item.stock > 0 ? 'low_stock' : 'out_of_stock'}`}>
                        {item.stock > 0 ? `${item.stock} in stock` : 'Out of stock'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: USER GROWTH & ACTIVITY */}
        {vm.activeTab === 'growth' && (
          <div className="tab-pane-content">
            {/* Section A: User Acquisition & Growth Velocity Chart */}
            <div className="analytics-panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">User Acquisition &amp; Growth Velocity</h3>
                  <p className="panel-subtitle">
                    New user registration pace and cumulative community expansion across Gilmore IT Trading.
                  </p>
                </div>
                <div className="chart-controls-wrap">
                  <div className="chart-mode-pill-group">
                    <button
                      type="button"
                      className={`chart-mode-btn ${vm.chartMode === 'velocity' ? 'active' : ''}`}
                      onClick={() => vm.setChartMode('velocity')}
                    >
                      <TrendingUpIcon size={13} />
                      <span>Signup Velocity (Bars)</span>
                    </button>
                    <button
                      type="button"
                      className={`chart-mode-btn ${vm.chartMode === 'cumulative' ? 'active' : ''}`}
                      onClick={() => vm.setChartMode('cumulative')}
                    >
                      <UsersIcon size={13} />
                      <span>Cumulative Curve</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Chart Canvas & SVG Container */}
              <div className="growth-chart-container">
                {(() => {
                  const trend = growth?.growthTrend || [];
                  if (trend.length === 0) {
                    return <div className="table-empty-row">No user growth telemetry recorded.</div>;
                  }

                  const svgW = 760;
                  const svgH = 220;
                  const padL = 45;
                  const padR = 25;
                  const padT = 25;
                  const padB = 40;
                  const chartW = svgW - padL - padR;
                  const chartH = svgH - padT - padB;

                  // Velocity calculation
                  const maxVelocity = Math.max(...trend.map((t) => t.newUsers), 4);
                  const yMaxVelocity = Math.ceil(maxVelocity * 1.3);

                  // Cumulative calculation
                  const maxCum = Math.max(...trend.map((t) => t.cumulativeUsers), 10);
                  const minCum = Math.min(...trend.map((t) => t.cumulativeUsers), 0);
                  const yFloorCum = Math.max(0, Math.floor(minCum * 0.85));
                  const yCeilCum = Math.ceil(maxCum * 1.05);
                  const ySpanCum = Math.max(1, yCeilCum - yFloorCum);

                  const cumPoints = trend.map((t, idx) => {
                    const x = padL + (idx / Math.max(1, trend.length - 1)) * chartW;
                    const y = padT + chartH - ((t.cumulativeUsers - yFloorCum) / ySpanCum) * chartH;
                    return { x, y, data: t };
                  });

                  const linePathStr = cumPoints.reduce(
                    (acc, pt, idx) => (idx === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`),
                    ''
                  );

                  const areaPathStr =
                    cumPoints.length > 0
                      ? `${linePathStr} L ${cumPoints[cumPoints.length - 1].x} ${padT + chartH} L ${cumPoints[0].x} ${padT + chartH} Z`
                      : '';

                  const barWidth = Math.max(16, Math.min(42, (chartW / trend.length) * 0.55));

                  return (
                    <div className="svg-chart-wrapper">
                      <svg
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        className="growth-svg"
                        preserveAspectRatio="none"
                      >
                        <defs>
                          <linearGradient id="growthBarGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#A855F7" />
                            <stop offset="100%" stopColor="#3B82F6" />
                          </linearGradient>
                          <linearGradient id="growthBarHoverGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#EC4899" />
                            <stop offset="100%" stopColor="#8B5CF6" />
                          </linearGradient>
                          <linearGradient id="growthAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#A855F7" stopOpacity="0.38" />
                            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.02" />
                          </linearGradient>
                          <linearGradient id="growthLineGrad" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="#8B5CF6" />
                            <stop offset="50%" stopColor="#38BDF8" />
                            <stop offset="100%" stopColor="#10B981" />
                          </linearGradient>
                        </defs>

                        {/* Background Grid Lines */}
                        {[0, 0.25, 0.5, 0.75, 1].map((pct, idx) => {
                          const y = padT + chartH * pct;
                          const gridVal =
                            vm.chartMode === 'velocity'
                              ? Math.round(yMaxVelocity * (1 - pct))
                              : Math.round(yFloorCum + ySpanCum * (1 - pct));
                          return (
                            <g key={idx}>
                              <line
                                x1={padL}
                                y1={y}
                                x2={padL + chartW}
                                y2={y}
                                stroke="rgba(255, 255, 255, 0.08)"
                                strokeDasharray="3 3"
                              />
                              <text
                                x={padL - 10}
                                y={y + 4}
                                textAnchor="end"
                                fill="rgba(255, 255, 255, 0.4)"
                                fontSize="10"
                                fontFamily="inherit"
                              >
                                {gridVal}
                              </text>
                            </g>
                          );
                        })}

                        {/* Mode 1: Velocity Bars */}
                        {vm.chartMode === 'velocity' &&
                          trend.map((d, idx) => {
                            const cx = padL + (idx + 0.5) * (chartW / trend.length);
                            const barH = Math.max(4, (d.newUsers / yMaxVelocity) * chartH);
                            const barY = padT + chartH - barH;
                            const isHovered = hoveredPoint === idx;

                            return (
                              <g
                                key={idx}
                                onMouseEnter={() => setHoveredPoint(idx)}
                                onMouseLeave={() => setHoveredPoint(null)}
                                style={{ cursor: 'pointer' }}
                              >
                                <rect
                                  x={cx - barWidth / 2}
                                  y={barY}
                                  width={barWidth}
                                  height={barH}
                                  rx={4}
                                  fill={isHovered ? 'url(#growthBarHoverGrad)' : 'url(#growthBarGrad)'}
                                  className="growth-bar-rect"
                                />
                                <text
                                  x={cx}
                                  y={barY - 6}
                                  textAnchor="middle"
                                  fill={isHovered ? '#FFFFFF' : 'rgba(255, 255, 255, 0.65)'}
                                  fontSize="10.5"
                                  fontWeight={isHovered ? '700' : '600'}
                                >
                                  +{d.newUsers}
                                </text>
                                <text
                                  x={cx}
                                  y={svgH - 14}
                                  textAnchor="middle"
                                  fill="rgba(255, 255, 255, 0.55)"
                                  fontSize="10"
                                >
                                  {d.date}
                                </text>
                              </g>
                            );
                          })}

                        {/* Mode 2: Cumulative Area & Line */}
                        {vm.chartMode === 'cumulative' && (
                          <g>
                            {areaPathStr && (
                              <path d={areaPathStr} fill="url(#growthAreaGrad)" />
                            )}
                            {linePathStr && (
                              <path
                                d={linePathStr}
                                fill="none"
                                stroke="url(#growthLineGrad)"
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            )}
                            {cumPoints.map((pt, idx) => {
                              const isHovered = hoveredPoint === idx;
                              return (
                                <g
                                  key={idx}
                                  onMouseEnter={() => setHoveredPoint(idx)}
                                  onMouseLeave={() => setHoveredPoint(null)}
                                  style={{ cursor: 'pointer' }}
                                >
                                  {isHovered && (
                                    <line
                                      x1={pt.x}
                                      y1={padT}
                                      x2={pt.x}
                                      y2={padT + chartH}
                                      stroke="rgba(255, 255, 255, 0.25)"
                                      strokeDasharray="2 2"
                                    />
                                  )}
                                  <circle
                                    cx={pt.x}
                                    cy={pt.y}
                                    r={isHovered ? 6 : 4}
                                    fill={isHovered ? '#EC4899' : '#38BDF8'}
                                    stroke="#0e0717"
                                    strokeWidth="2"
                                  />
                                  <text
                                    x={pt.x}
                                    y={svgH - 14}
                                    textAnchor="middle"
                                    fill="rgba(255, 255, 255, 0.55)"
                                    fontSize="10"
                                  >
                                    {pt.data.date}
                                  </text>
                                </g>
                              );
                            })}
                          </g>
                        )}
                      </svg>

                      {/* Floating Tooltip Indicator */}
                      {hoveredPoint !== null && trend[hoveredPoint] && (
                        <div className="chart-tooltip-badge">
                          <span className="tooltip-date">{trend[hoveredPoint].date} ({trend[hoveredPoint].fullDate})</span>
                          <span className="tooltip-stat">+{trend[hoveredPoint].newUsers} new signups</span>
                          <span className="tooltip-cum">Total: {trend[hoveredPoint].cumulativeUsers} users</span>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Section B: Gilmore Builder Conversion Funnel */}
            <div className="analytics-panel">
              <div className="panel-header">
                <div>
                  <div className="panel-badge-row">
                    <span className="unmet-radar-badge" style={{ color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.3)', background: 'rgba(56, 189, 248, 0.1)' }}>
                      <FunnelIcon size={13} />
                      Conversion Journey
                    </span>
                    <h3 className="panel-title">Gilmore Builder Conversion Funnel</h3>
                  </div>
                  <p className="panel-subtitle">
                    How registered users progress from registration to part wishlisting, custom build creation, and in-store QR quotation redemption.
                  </p>
                </div>
                <div className="panel-meta-tag">
                  <span>{growth?.kpis.totalUsers ?? 0} Total Members</span>
                </div>
              </div>

              <div className="funnel-steps-list">
                {(growth?.funnel || []).map((step, idx) => {
                  const prevCount = idx > 0 ? growth!.funnel[idx - 1].count : step.count;
                  const dropOff = idx > 0 && prevCount > 0 ? Math.round(((prevCount - step.count) / prevCount) * 100) : null;

                  return (
                    <div key={step.stage} className="funnel-step-card">
                      <div className="funnel-step-head">
                        <div className="funnel-step-left">
                          <span className="funnel-idx-tag">Stage {idx + 1}</span>
                          <h4 className="funnel-step-title">{step.stage}</h4>
                        </div>
                        <div className="funnel-step-right">
                          <span className="funnel-count-badge">{step.count} users</span>
                          <span className="funnel-pct-badge">{step.percentage}%</span>
                        </div>
                      </div>

                      <div className="funnel-bar-track">
                        <div
                          className="funnel-bar-fill"
                          style={{
                            width: `${Math.min(100, Math.max(6, step.percentage))}%`,
                            background:
                              idx === 0
                                ? 'linear-gradient(90deg, #3B82F6, #6366F1)'
                                : idx === 1
                                ? 'linear-gradient(90deg, #6366F1, #8B5CF6)'
                                : idx === 2
                                ? 'linear-gradient(90deg, #8B5CF6, #A855F7)'
                                : idx === 3
                                ? 'linear-gradient(90deg, #A855F7, #EC4899)'
                                : 'linear-gradient(90deg, #EC4899, #10B981)',
                          }}
                        />
                      </div>

                      <div className="funnel-step-foot">
                        <span className="funnel-desc-text">{step.description}</span>
                        {dropOff !== null && (
                          <span className="funnel-dropoff-tag">
                            -{dropOff}% drop-off from previous stage
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section C: Registration Channels & Engagement Cohorts */}
            <div className="dual-cards-row">
              {/* Registration Channels */}
              <div className="analytics-panel half-panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Authentication Channels</h3>
                    <p className="panel-subtitle">User registration distribution by security provider.</p>
                  </div>
                </div>

                <div className="brand-shares-wrapper">
                  <div className="split-progress-bar" style={{ height: '14px', borderRadius: '8px' }}>
                    {(growth?.authDistribution || []).map((auth) => (
                      <div
                        key={auth.label}
                        className="split-progress-seg"
                        style={{ width: `${auth.percentage}%`, backgroundColor: auth.color }}
                        title={`${auth.label}: ${auth.count} (${auth.percentage}%)`}
                      />
                    ))}
                  </div>

                  <div className="split-legend-row" style={{ marginTop: '14px' }}>
                    {(growth?.authDistribution || []).map((auth) => (
                      <div key={auth.label} className="split-legend-item">
                        <span className="legend-dot" style={{ backgroundColor: auth.color }} />
                        <span className="legend-label">{auth.label}</span>
                        <span className="legend-val">
                          {auth.count} ({auth.percentage}%)
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="auth-security-note">
                    <ShieldCheckIcon size={14} className="text-emerald" />
                    <span>All accounts secured with standard JWT session tokens and email OTP validation.</span>
                  </div>
                </div>
              </div>

              {/* Engagement Cohorts */}
              <div className="analytics-panel half-panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Builder Engagement Cohorts</h3>
                    <p className="panel-subtitle">Member classification by build activity and wishlist volume.</p>
                  </div>
                </div>

                <div className="cohorts-list-wrapper">
                  {(growth?.activityCohorts || []).map((cohort) => (
                    <div key={cohort.label} className="cohort-item-row">
                      <div className="cohort-label-wrap">
                        <span className="legend-dot" style={{ backgroundColor: cohort.color }} />
                        <span className="cohort-label-name">{cohort.label}</span>
                      </div>
                      <div className="cohort-bar-wrap">
                        <div className="cohort-track">
                          <div
                            className="cohort-fill"
                            style={{ width: `${cohort.percentage}%`, backgroundColor: cohort.color }}
                          />
                        </div>
                        <span className="cohort-stat-val">
                          {cohort.count} ({cohort.percentage}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Section D: Recent Registered Members Directory */}
            <div className="analytics-panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Recent Registered Members &amp; Telemetry</h3>
                  <p className="panel-subtitle">
                    Live member directory with builder activity indicators, saved hardware, and quotation history.
                  </p>
                </div>

                <div className="table-search-box">
                  <SearchIcon size={14} className="input-search-icon" />
                  <input
                    type="text"
                    placeholder="Filter by member name, email, or tier..."
                    value={vm.userTableFilter}
                    onChange={(e) => vm.setUserTableFilter(e.target.value)}
                    className="table-filter-input"
                  />
                </div>
              </div>

              <div className="custom-table-container">
                <table className="analytics-data-table">
                  <thead>
                    <tr>
                      <th style={{ width: '40px' }}>Rank</th>
                      <th>Builder Name</th>
                      <th>Email Account</th>
                      <th style={{ width: '130px' }}>Auth Channel</th>
                      <th style={{ width: '150px' }}>Join Date</th>
                      <th style={{ width: '160px' }}>Activity Tier</th>
                      <th style={{ width: '100px' }}>Saved Builds</th>
                      <th style={{ width: '100px' }}>Wishlist</th>
                      <th style={{ width: '110px' }}>QR Receipts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(growth?.recentUsers || [])
                      .filter((u) => {
                        const q = vm.userTableFilter.toLowerCase();
                        return (
                          u.name.toLowerCase().includes(q) ||
                          u.email.toLowerCase().includes(q) ||
                          u.status.toLowerCase().includes(q) ||
                          u.authProvider.toLowerCase().includes(q)
                        );
                      })
                      .map((user, idx) => (
                        <tr key={user.id || idx}>
                          <td className="rank-cell">#{idx + 1}</td>
                          <td className="part-name-cell">
                            <div className="user-name-cell-wrap">
                              <div className="user-avatar-circle">
                                {user.name
                                  .split(' ')
                                  .map((n) => n[0])
                                  .join('')
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </div>
                              <span className="table-bold-title">{user.name}</span>
                            </div>
                          </td>
                          <td className="query-text-cell">
                            <span className="user-masked-email">{user.email}</span>
                          </td>
                          <td>
                            <span className={`auth-badge-pill ${user.authProvider}`}>
                              {user.authProvider === 'google' ? 'Google' : 'Email'}
                            </span>
                          </td>
                          <td className="date-cell">{formatDate(user.createdAt)}</td>
                          <td>
                            <span className={`status-badge-pill ${user.status}`}>
                              {user.status === 'power_builder' && 'Power Builder'}
                              {user.status === 'active_builder' && 'Active Builder'}
                              {user.status === 'in_store_shopper' && 'Quotation Visitor'}
                              {user.status === 'new_member' && 'New Member'}
                            </span>
                          </td>
                          <td>
                            <span className="table-bold-title">{user.buildsCount}</span>
                          </td>
                          <td>
                            <span className="hits-tag">{user.savedProductsCount} parts</span>
                          </td>
                          <td>
                            <span className="receipts-count-tag">{user.receiptsCount}</span>
                          </td>
                        </tr>
                      ))}
                    {(growth?.recentUsers || []).filter((u) => {
                      const q = vm.userTableFilter.toLowerCase();
                      return (
                        u.name.toLowerCase().includes(q) ||
                        u.email.toLowerCase().includes(q) ||
                        u.status.toLowerCase().includes(q) ||
                        u.authProvider.toLowerCase().includes(q)
                      );
                    }).length === 0 && (
                      <tr>
                        <td colSpan={9} className="table-empty-row">
                          No registered members match &quot;{vm.userTableFilter}&quot;.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      <style>{adminAnalyticsStyles}</style>
    </AdminLayout>
  );
};

/* ---------------------------------------------------------------------------
   Styles matching NorthBridge Design System
--------------------------------------------------------------------------- */

const adminAnalyticsStyles = `
  .analytics-container {
    display: flex;
    flex-direction: column;
    gap: 22px;
    width: 100%;
  }

  /* Stat Card Header with Icon */
  .stat-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
  }

  .stat-icon-wrap {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(255, 255, 255, 0.12);
  }

  .duo-icon-bg {
    background: rgba(168, 85, 247, 0.15);
    color: #c084fc;
  }

  .builds-icon-bg {
    background: rgba(59, 130, 246, 0.15);
    color: #60a5fa;
  }

  .search-icon-bg {
    background: rgba(16, 185, 129, 0.15);
    color: #34d399;
  }

  .alert-icon-bg {
    background: rgba(245, 158, 11, 0.15);
    color: #fbbf24;
  }

  .alert-stat-card {
    border-color: rgba(245, 158, 11, 0.25);
  }

  .text-alert {
    color: #fbbf24;
  }

  .text-truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Toolbar */
  .analytics-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    background: rgba(255, 255, 255, 0.02);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 14px;
    padding: 10px 14px;
  }

  .tabs-pill-group {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .tab-pill-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: transparent;
    border: 1px solid transparent;
    color: rgba(255, 255, 255, 0.7);
    padding: 8px 16px;
    border-radius: 10px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.15s ease;
  }

  .tab-pill-btn:hover {
    color: #FFFFFF;
    background: rgba(255, 255, 255, 0.05);
  }

  .tab-pill-btn.active {
    color: #FFFFFF;
    background: linear-gradient(135deg, #1200B7, #5E2B4F);
    border-color: rgba(255, 255, 255, 0.2);
    box-shadow: 0 4px 14px rgba(18, 0, 183, 0.25);
  }

  .toolbar-right-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .timeframe-group {
    display: flex;
    align-items: center;
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 8px;
    padding: 2px;
  }

  .tf-pill-btn {
    background: transparent;
    border: none;
    color: rgba(255, 255, 255, 0.6);
    padding: 5px 12px;
    font-size: 12px;
    font-weight: 500;
    border-radius: 6px;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.15s ease;
  }

  .tf-pill-btn.active {
    background: rgba(255, 255, 255, 0.14);
    color: #FFFFFF;
    font-weight: 700;
  }

  .btn-refresh-data {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.85);
    padding: 6px 12px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.15s ease;
  }

  .btn-export-xlsx {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(16, 185, 129, 0.12);
    border: 1px solid rgba(16, 185, 129, 0.35);
    color: #34d399;
    padding: 6px 14px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.18s ease;
  }

  .btn-export-xlsx:hover:not(:disabled) {
    background: rgba(16, 185, 129, 0.22);
    border-color: rgba(16, 185, 129, 0.55);
    color: #6ee7b7;
    box-shadow: 0 0 12px rgba(16, 185, 129, 0.25);
  }

  .btn-export-xlsx:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-refresh-data:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.1);
    color: #FFFFFF;
  }

  .spin {
    animation: spinAnimation 1s linear infinite;
  }

  @keyframes spinAnimation {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }

  /* Panels */
  .tab-pane-content {
    display: flex;
    flex-direction: column;
    gap: 22px;
  }

  .analytics-panel {
    background: rgba(255, 255, 255, 0.025);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 18px;
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .alert-border-panel {
    border-color: rgba(245, 158, 11, 0.3);
    background: linear-gradient(180deg, rgba(245, 158, 11, 0.04) 0%, rgba(255, 255, 255, 0.02) 100%);
  }

  .panel-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    flex-wrap: wrap;
  }

  .panel-title {
    font-size: 18px;
    font-weight: 700;
    color: #FFFFFF;
    margin: 0 0 4px;
  }

  .panel-subtitle {
    font-size: 12.5px;
    color: rgba(255, 255, 255, 0.55);
    margin: 0;
  }

  .panel-meta-tag {
    font-size: 11px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.5);
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 6px;
    padding: 4px 10px;
  }

  .panel-badge-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 4px;
  }

  .unmet-radar-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #fbbf24;
    background: rgba(245, 158, 11, 0.12);
    border: 1px solid rgba(245, 158, 11, 0.28);
    border-radius: 6px;
    padding: 3px 8px;
  }

  .btn-procure-action {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: linear-gradient(135deg, rgba(18, 0, 183, 0.4), rgba(94, 43, 79, 0.4));
    border: 1px solid rgba(255, 255, 255, 0.2);
    color: #FFFFFF;
    font-size: 12px;
    font-weight: 600;
    padding: 7px 14px;
    border-radius: 8px;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.15s ease;
  }

  .btn-procure-action:hover {
    border-color: rgba(255, 255, 255, 0.4);
    background: linear-gradient(135deg, rgba(18, 0, 183, 0.6), rgba(94, 43, 79, 0.6));
  }

  /* Duo Cards */
  .duos-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 16px;
  }

  .duo-card {
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 14px;
    padding: 18px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    transition: border-color 0.15s ease, transform 0.15s ease;
  }

  .duo-card:hover {
    border-color: rgba(255, 255, 255, 0.2);
    transform: translateY(-2px);
  }

  .duo-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .duo-rank-badge {
    font-size: 11px;
    font-weight: 700;
    color: #a78bfa;
    background: rgba(167, 139, 250, 0.12);
    border: 1px solid rgba(167, 139, 250, 0.25);
    border-radius: 5px;
    padding: 2px 7px;
  }

  .duo-tier-badge {
    font-size: 11px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.7);
    background: rgba(255, 255, 255, 0.06);
    border-radius: 5px;
    padding: 2px 8px;
  }

  .duo-parts-col {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .duo-part-line {
    display: flex;
    align-items: center;
    gap: 10px;
    overflow: hidden;
  }

  .part-type-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 10px;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: 4px;
    flex-shrink: 0;
  }

  .part-type-pill.cpu {
    background: rgba(16, 185, 129, 0.15);
    color: #6ee7b7;
    border: 1px solid rgba(16, 185, 129, 0.25);
  }

  .part-type-pill.gpu {
    background: rgba(59, 130, 246, 0.15);
    color: #93c5fd;
    border: 1px solid rgba(59, 130, 246, 0.25);
  }

  .part-model-name {
    font-size: 13px;
    font-weight: 600;
    color: #FFFFFF;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .duo-metrics-footer {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    padding-top: 8px;
    border-top: 1px solid rgba(255, 255, 255, 0.06);
  }

  .duo-stat-block {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .duo-stat-lbl {
    font-size: 10.5px;
    color: rgba(255, 255, 255, 0.45);
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  .duo-stat-num {
    font-size: 14px;
    font-weight: 700;
    color: #FFFFFF;
  }

  .duo-stat-num.highlight {
    color: #c084fc;
  }

  .text-right {
    text-align: right;
  }

  .duo-progress-track {
    width: 100%;
    height: 4px;
    background: rgba(255, 255, 255, 0.06);
    border-radius: 999px;
    overflow: hidden;
  }

  .duo-progress-fill {
    height: 100%;
    background: linear-gradient(90deg, #8B5CF6, #EC4899);
    border-radius: 999px;
  }

  /* Category Chips */
  .category-chips-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    overflow-x: auto;
    padding-bottom: 4px;
  }

  .cat-chip-btn {
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.7);
    padding: 6px 14px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
    white-space: nowrap;
    transition: all 0.15s ease;
  }

  .cat-chip-btn:hover {
    color: #FFFFFF;
    background: rgba(255, 255, 255, 0.08);
  }

  .cat-chip-btn.active {
    background: rgba(18, 0, 183, 0.35);
    border-color: rgba(168, 85, 247, 0.5);
    color: #FFFFFF;
  }

  /* Table */
  .custom-table-container {
    overflow-x: auto;
  }

  .analytics-data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
    text-align: left;
  }

  .analytics-data-table th {
    padding: 10px 14px;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: rgba(255, 255, 255, 0.45);
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  }

  .analytics-data-table td {
    padding: 12px 14px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    vertical-align: middle;
  }

  .analytics-data-table tr:hover td {
    background: rgba(255, 255, 255, 0.02);
  }

  .rank-cell {
    font-size: 11px;
    font-weight: 700;
    color: rgba(255, 255, 255, 0.4);
  }

  .table-bold-title {
    font-weight: 600;
    color: #FFFFFF;
  }

  .brand-tag {
    display: inline-block;
    font-size: 11px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.65);
    background: rgba(255, 255, 255, 0.06);
    padding: 2px 7px;
    border-radius: 4px;
  }

  .price-cell {
    font-family: inherit;
    font-weight: 600;
    color: #e2e8f0;
  }

  .pick-rate-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .rate-num {
    font-weight: 700;
    font-size: 12px;
    color: #c084fc;
    min-width: 32px;
  }

  .table-progress-bar {
    flex: 1;
    height: 5px;
    background: rgba(255, 255, 255, 0.08);
    border-radius: 999px;
    overflow: hidden;
  }

  .table-progress-fill {
    height: 100%;
    background: linear-gradient(90deg, #10B981, #06B6D4);
    border-radius: 999px;
  }

  .stock-status-pill {
    display: inline-block;
    font-size: 11px;
    font-weight: 600;
    padding: 3px 8px;
    border-radius: 5px;
  }

  .stock-status-pill.in_stock {
    background: rgba(16, 185, 129, 0.12);
    color: #6ee7b7;
    border: 1px solid rgba(16, 185, 129, 0.25);
  }

  .stock-status-pill.low_stock {
    background: rgba(245, 158, 11, 0.12);
    color: #fbbf24;
    border: 1px solid rgba(245, 158, 11, 0.25);
  }

  .stock-status-pill.out_of_stock {
    background: rgba(239, 68, 68, 0.12);
    color: #fca5a5;
    border: 1px solid rgba(239, 68, 68, 0.25);
  }

  .table-empty-row {
    text-align: center;
    padding: 32px;
    color: rgba(255, 255, 255, 0.4);
    font-size: 13px;
  }

  /* Dual Cards Row */
  .dual-cards-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
  }

  @media (max-width: 900px) {
    .dual-cards-row {
      grid-template-columns: 1fr;
    }
  }

  .half-panel {
    min-height: 220px;
  }

  .brand-shares-wrapper {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .share-category-title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.8);
    margin-bottom: 8px;
  }

  .split-progress-bar {
    width: 100%;
    height: 8px;
    background: rgba(255, 255, 255, 0.08);
    border-radius: 999px;
    display: flex;
    overflow: hidden;
    margin-bottom: 8px;
  }

  .split-progress-seg {
    height: 100%;
    transition: width 0.3s ease;
  }

  .split-legend-row {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .split-legend-item {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11.5px;
  }

  .legend-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
  }

  .legend-label {
    color: rgba(255, 255, 255, 0.6);
  }

  .legend-val {
    font-weight: 700;
    color: #FFFFFF;
  }

  /* Hardware Specs List */
  .hardware-specs-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .hw-spec-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 10px;
    padding: 12px 16px;
  }

  .hw-spec-label {
    font-size: 12.5px;
    color: rgba(255, 255, 255, 0.65);
  }

  .hw-spec-value {
    font-size: 14px;
    font-weight: 700;
    color: #FFFFFF;
  }

  .hw-spec-value.highlight {
    color: #38bdf8;
  }

  /* Zero Results Grid */
  .zero-results-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 14px;
  }

  .zero-result-card {
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(245, 158, 11, 0.2);
    border-radius: 12px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .zero-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .zero-cat-tag {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    background: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.7);
    padding: 2px 6px;
    border-radius: 4px;
  }

  .zero-miss-count {
    font-size: 11px;
    font-weight: 700;
    color: #fbbf24;
  }

  .zero-query-title {
    font-size: 15px;
    font-weight: 700;
    color: #FFFFFF;
    margin: 4px 0 2px;
  }

  .zero-query-sub {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.45);
    margin: 0;
  }

  .btn-add-draft {
    margin-top: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.85);
    font-size: 11px;
    font-weight: 600;
    padding: 6px 10px;
    border-radius: 6px;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.15s ease;
  }

  .btn-add-draft:hover {
    background: rgba(255, 255, 255, 0.12);
    color: #FFFFFF;
    border-color: rgba(255, 255, 255, 0.25);
  }

  /* Table search filter input */
  .table-search-box {
    display: flex;
    align-items: center;
    gap: 8px;
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    padding: 6px 12px;
  }

  .input-search-icon {
    color: rgba(255, 255, 255, 0.4);
  }

  .table-filter-input {
    background: transparent;
    border: none;
    color: #FFFFFF;
    font-size: 12px;
    font-family: inherit;
    outline: none;
    width: 150px;
  }

  .table-filter-input::placeholder {
    color: rgba(255, 255, 255, 0.35);
  }

  .query-keyword {
    font-family: 'JetBrains Mono', Consolas, monospace;
    font-weight: 600;
    color: #38bdf8;
  }

  .hits-tag {
    font-size: 11.5px;
    color: rgba(255, 255, 255, 0.7);
  }

  .date-cell {
    font-size: 11.5px;
    color: rgba(255, 255, 255, 0.45);
  }

  /* Wishlist Grid */
  .wishlist-cards-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 16px;
  }

  .wishlist-card {
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .wishlist-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .wishlist-cat {
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    color: rgba(255, 255, 255, 0.55);
    background: rgba(255, 255, 255, 0.06);
    padding: 2px 6px;
    border-radius: 4px;
  }

  .wishlist-counter {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    font-weight: 700;
    color: #ec4899;
  }

  .wishlist-title {
    font-size: 13.5px;
    font-weight: 600;
    color: #FFFFFF;
    margin: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .wishlist-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 8px;
    border-top: 1px solid rgba(255, 255, 255, 0.06);
  }

  .wishlist-price {
    font-weight: 700;
    font-size: 13px;
    color: #FFFFFF;
  }

  /* User Growth Analytics Styles */
  .chart-controls-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .chart-mode-pill-group {
    display: flex;
    align-items: center;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    padding: 3px;
    gap: 4px;
  }

  .chart-mode-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: transparent;
    border: none;
    color: rgba(255, 255, 255, 0.6);
    padding: 5px 10px;
    font-size: 11.5px;
    font-weight: 600;
    border-radius: 6px;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.15s ease;
  }

  .chart-mode-btn:hover {
    color: #FFFFFF;
    background: rgba(255, 255, 255, 0.06);
  }

  .chart-mode-btn.active {
    background: rgba(255, 255, 255, 0.15);
    color: #FFFFFF;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  }

  .growth-chart-container {
    width: 100%;
    margin-top: 8px;
  }

  .svg-chart-wrapper {
    position: relative;
    width: 100%;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 12px;
    padding: 12px 10px 6px;
    box-sizing: border-box;
  }

  .growth-svg {
    width: 100%;
    height: 240px;
    display: block;
  }

  .growth-bar-rect {
    transition: fill 0.15s ease, opacity 0.15s ease;
  }

  .growth-bar-rect:hover {
    opacity: 0.9;
  }

  .chart-tooltip-badge {
    position: absolute;
    top: 14px;
    right: 18px;
    display: inline-flex;
    align-items: center;
    gap: 12px;
    background: rgba(14, 7, 23, 0.9);
    border: 1px solid rgba(168, 85, 247, 0.4);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5);
    padding: 6px 14px;
    border-radius: 8px;
    font-size: 12px;
    pointer-events: none;
    backdrop-filter: blur(8px);
  }

  .tooltip-date {
    color: rgba(255, 255, 255, 0.6);
    font-weight: 500;
  }

  .tooltip-stat {
    color: #38bdf8;
    font-weight: 700;
  }

  .tooltip-cum {
    color: #c084fc;
    font-weight: 700;
  }

  /* Funnel Steps */
  .funnel-steps-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .funnel-step-card {
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    padding: 14px 18px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    transition: border-color 0.15s ease;
  }

  .funnel-step-card:hover {
    border-color: rgba(255, 255, 255, 0.18);
  }

  .funnel-step-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .funnel-step-left {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .funnel-idx-tag {
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    color: #a78bfa;
    background: rgba(167, 139, 250, 0.12);
    border: 1px solid rgba(167, 139, 250, 0.25);
    padding: 2px 7px;
    border-radius: 5px;
  }

  .funnel-step-title {
    font-size: 14px;
    font-weight: 700;
    color: #FFFFFF;
    margin: 0;
  }

  .funnel-step-right {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .funnel-count-badge {
    font-size: 12px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.65);
  }

  .funnel-pct-badge {
    font-size: 13px;
    font-weight: 800;
    color: #38bdf8;
    background: rgba(56, 189, 248, 0.12);
    border: 1px solid rgba(56, 189, 248, 0.25);
    padding: 2px 8px;
    border-radius: 6px;
  }

  .funnel-bar-track {
    width: 100%;
    height: 8px;
    background: rgba(255, 255, 255, 0.06);
    border-radius: 999px;
    overflow: hidden;
  }

  .funnel-bar-fill {
    height: 100%;
    border-radius: 999px;
    transition: width 0.4s ease;
  }

  .funnel-step-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .funnel-desc-text {
    font-size: 11.5px;
    color: rgba(255, 255, 255, 0.45);
  }

  .funnel-dropoff-tag {
    font-size: 11px;
    font-weight: 600;
    color: #f87171;
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid rgba(239, 68, 68, 0.2);
    padding: 1px 7px;
    border-radius: 4px;
  }

  .auth-security-note {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    color: rgba(255, 255, 255, 0.5);
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid rgba(255, 255, 255, 0.06);
  }

  .text-emerald {
    color: #10B981;
  }

  /* Cohorts list */
  .cohorts-list-wrapper {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .cohort-item-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    background: rgba(0, 0, 0, 0.2);
    border: 1px solid rgba(255, 255, 255, 0.05);
    border-radius: 10px;
    padding: 10px 14px;
  }

  .cohort-label-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 170px;
  }

  .cohort-label-name {
    font-size: 12.5px;
    font-weight: 600;
    color: #FFFFFF;
  }

  .cohort-bar-wrap {
    display: flex;
    align-items: center;
    gap: 12px;
    flex: 1;
  }

  .cohort-track {
    flex: 1;
    height: 6px;
    background: rgba(255, 255, 255, 0.08);
    border-radius: 999px;
    overflow: hidden;
  }

  .cohort-fill {
    height: 100%;
    border-radius: 999px;
  }

  .cohort-stat-val {
    font-size: 12px;
    font-weight: 700;
    color: rgba(255, 255, 255, 0.85);
    min-width: 70px;
    text-align: right;
  }

  /* User Directory Table */
  .user-name-cell-wrap {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .user-avatar-circle {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: linear-gradient(135deg, #1200B7, #5E2B4F);
    color: #FFFFFF;
    font-size: 11px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border: 1px solid rgba(255, 255, 255, 0.15);
  }

  .user-masked-email {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.55);
    font-family: 'JetBrains Mono', Consolas, monospace;
  }

  .auth-badge-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 10.5px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 5px;
    text-transform: capitalize;
  }

  .auth-badge-pill.google {
    background: rgba(66, 133, 244, 0.15);
    color: #93c5fd;
    border: 1px solid rgba(66, 133, 244, 0.3);
  }

  .auth-badge-pill.email {
    background: rgba(168, 85, 247, 0.15);
    color: #d8b4fe;
    border: 1px solid rgba(168, 85, 247, 0.3);
  }

  .status-badge-pill {
    display: inline-flex;
    align-items: center;
    font-size: 10.5px;
    font-weight: 700;
    padding: 3px 8px;
    border-radius: 6px;
    white-space: nowrap;
  }

  .status-badge-pill.power_builder {
    background: rgba(16, 185, 129, 0.15);
    color: #6ee7b7;
    border: 1px solid rgba(16, 185, 129, 0.3);
  }

  .status-badge-pill.active_builder {
    background: rgba(59, 130, 246, 0.15);
    color: #93c5fd;
    border: 1px solid rgba(59, 130, 246, 0.3);
  }

  .status-badge-pill.in_store_shopper {
    background: rgba(245, 158, 11, 0.15);
    color: #fcd34d;
    border: 1px solid rgba(245, 158, 11, 0.3);
  }

  .status-badge-pill.new_member {
    background: rgba(139, 92, 246, 0.15);
    color: #c4b5fd;
    border: 1px solid rgba(139, 92, 246, 0.3);
  }

  .receipts-count-tag {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    font-size: 11px;
    font-weight: 700;
    color: #fcd34d;
    background: rgba(245, 158, 11, 0.12);
    border: 1px solid rgba(245, 158, 11, 0.25);
    border-radius: 4px;
    padding: 0 6px;
  }
`;


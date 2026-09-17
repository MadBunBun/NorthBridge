import React, { useState, useEffect } from 'react';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { fetchCatalog } from '../../shared/catalog';
import type { Product } from '../../models/ProductModel';
import {
  type UseCaseConfig,
  type BrandFilterItem,
  type BuilderSidebarConfig,
  getBuilderFilterConfig,
  fetchBuilderFilterConfigFromSupabase,
  saveBuilderFilterConfig,
  saveBuilderFilterConfigToSupabase,
  resetBuilderFilterConfig,
  testEquation,
  generateEquationFromWeights,
  matchesProductWithFilterConfig,
} from '../../shared/builderFilterConfig';
import {
  optimizeUseCaseWeightsWithGemini,
  verifyEquationWithGemini,
  type UseCaseAiRecommendation,
  type EquationSanityReview,
} from '../../lib/geminiService';
import { AdminLayout } from './AdminShared';

interface AdminBuilderFilterEditorProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
  onBack?: () => void;
}

type EditorTab = 'usecases' | 'budget' | 'brands';

const BRAND_COLOR_PRESETS = [
  '#10B981', // Emerald
  '#EF4444', // Red
  '#3B82F6', // Blue
  '#EC4899', // Pink
  '#F59E0B', // Amber
  '#8B5CF6', // Purple
  '#06B6D4', // Cyan
  '#F97316', // Orange
  '#14B8A6', // Teal
  '#6366F1', // Indigo
];

/* ---------------------------------------------------------------------------
   Clean Inline SVG Stroke Icons (Matching NorthBridge Design System - No Emojis)
--------------------------------------------------------------------------- */

const CpuIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <rect x="9" y="9" width="6" height="6" />
    <path d="M15 2v2M9 2v2M15 20v2M9 20v2M2 15h2M2 9h2M20 15h2M20 9h2" />
  </svg>
);

const GpuIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="2" y="5" width="20" height="14" rx="2" />
    <path d="M6 9h4M6 15h4M14 9h4M14 15h4" />
    <circle cx="8" cy="12" r="1" fill="currentColor" />
    <circle cx="16" cy="12" r="1" fill="currentColor" />
  </svg>
);

const BalanceIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 3v18M6 8l6-5 6 5M3 13l3-5 3 5a3 3 0 0 1-6 0zM15 13l3-5 3 5a3 3 0 0 1-6 0z" />
  </svg>
);

const WalletIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
    <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
    <path d="M18 12a2 2 0 0 0 0 4h4v-4z" />
  </svg>
);

const SparklesIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 3l1.912 5.885L20 10.8l-4.5 4.385L16.568 21 12 17.585 7.432 21l1.068-5.815L4 10.8l6.088-1.915L12 3z" />
  </svg>
);

const CheckCircleIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="10" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);

const CloseIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const CloudSyncIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
    <path d="M12 12v9M8 17l4 4 4-4" />
  </svg>
);

const SlidersIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <line x1="4" y1="21" x2="4" y2="14" />
    <line x1="4" y1="10" x2="4" y2="3" />
    <line x1="12" y1="21" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12" y2="3" />
    <line x1="20" y1="21" x2="20" y2="16" />
    <line x1="20" y1="12" x2="20" y2="3" />
    <line x1="1" y1="14" x2="7" y2="14" />
    <line x1="9" y1="8" x2="15" y2="8" />
    <line x1="17" y1="16" x2="23" y2="16" />
  </svg>
);

const TagIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
    <line x1="7" y1="7" x2="7.01" y2="7" />
  </svg>
);

const RefreshCwIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M23 4v6h-6M1 20v-6h6" />
    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
  </svg>
);

const AlertTriangleIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

/* ---------------------------------------------------------------------------
   Main Component: AdminBuilder
--------------------------------------------------------------------------- */

export const AdminBuilderFilterEditor: React.FC<AdminBuilderFilterEditorProps> = ({ navigateTo, authVM, onBack }) => {
  const [config, setConfig] = useState<BuilderSidebarConfig>(() => getBuilderFilterConfig());
  const [activeTab, setActiveTab] = useState<EditorTab>('usecases');
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'synced' | 'local_only' | 'syncing'>('syncing');

  // Catalog for live inventory match counter
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  // Live Preview State
  const [previewBudget, setPreviewBudget] = useState(config.budgetConfig.defaultBudget);
  const [previewUseCase, setPreviewUseCase] = useState(config.useCases[0]?.name || 'Gaming');
  const [previewBrandFilter, setPreviewBrandFilter] = useState('');

  // Use Case Modal State
  const [editingUseCase, setEditingUseCase] = useState<UseCaseConfig | null>(null);
  const [isUseCaseModalOpen, setIsUseCaseModalOpen] = useState(false);
  const [useCustomFormula, setUseCustomFormula] = useState(false);
  const [equationTestResult, setEquationTestResult] = useState<{ score: number | null; error: string | null }>({ score: null, error: null });

  // Gemini AI Assistant State
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [geminiRecommendation, setGeminiRecommendation] = useState<UseCaseAiRecommendation | null>(null);
  const [geminiReview, setGeminiReview] = useState<EquationSanityReview | null>(null);

  // Brand Modal State
  const [editingBrand, setEditingBrand] = useState<BrandFilterItem | null>(null);
  const [isBrandModalOpen, setIsBrandModalOpen] = useState(false);

  // Sync with Supabase on mount
  useEffect(() => {
    let active = true;
    (async () => {
      setCloudSyncStatus('syncing');
      try {
        const remote = await fetchBuilderFilterConfigFromSupabase();
        if (active) {
          setConfig(remote);
          setCloudSyncStatus('synced');
        }
      } catch {
        if (active) {
          setCloudSyncStatus('local_only');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Fetch catalog for live matching preview
  useEffect(() => {
    fetchCatalog().then(({ data }) => {
      setCatalog(data ?? []);
      setCatalogLoading(false);
    });
  }, []);

  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => {
      setStatusMessage((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const handleSaveToCloudAndLocal = async () => {
    setIsSaving(true);
    try {
      const res = await saveBuilderFilterConfigToSupabase(config);
      setIsSaving(false);
      setHasUnsavedChanges(false);
      if (res.success) {
        setCloudSyncStatus('synced');
        showToast('Saved to Supabase database and active PC Builder', 'success');
      } else {
        setCloudSyncStatus('local_only');
        showToast('Saved locally. (Supabase cloud sync pending migration)', 'info');
      }
    } catch {
      setIsSaving(false);
      saveBuilderFilterConfig(config);
      setHasUnsavedChanges(false);
      setCloudSyncStatus('local_only');
      showToast('Saved to local storage cache.', 'info');
    }
  };

  const handleSyncFromSupabase = async () => {
    setCloudSyncStatus('syncing');
    try {
      const remote = await fetchBuilderFilterConfigFromSupabase();
      setConfig(remote);
      setPreviewBudget(remote.budgetConfig.defaultBudget);
      setPreviewUseCase(remote.useCases[0]?.name || 'Gaming');
      setHasUnsavedChanges(false);
      setCloudSyncStatus('synced');
      showToast('Loaded latest configuration from Supabase.', 'success');
    } catch {
      setCloudSyncStatus('local_only');
      showToast('Could not reach Supabase. Using local settings.', 'error');
    }
  };

  const handleReset = () => {
    if (window.confirm('Reset all builder buttons, equations, budget slider, and brand names back to default settings?')) {
      const def = resetBuilderFilterConfig();
      setConfig(def);
      setPreviewBudget(def.budgetConfig.defaultBudget);
      setPreviewUseCase(def.useCases[0]?.name || 'Gaming');
      setPreviewBrandFilter('');
      setHasUnsavedChanges(false);
      showToast('Restored all settings to default values.', 'info');
    }
  };

  /* USE CASE ACTIONS */
  const openAddUseCaseModal = () => {
    const newUc: UseCaseConfig = {
      id: `uc-${Date.now()}`,
      name: '',
      description: '',
      cpuWeight: 0.35,
      gpuWeight: 0.65,
      balanceFactor: 0.3,
      budgetBonusWeight: 0,
      equation: '(gpu * 0.65 + cpu * 0.35) * min(1, sqrt(cpu * gpu) / 40)',
    };
    setEditingUseCase(newUc);
    setUseCustomFormula(false);
    setGeminiRecommendation(null);
    setGeminiReview(null);
    setEquationTestResult(testEquation(newUc.equation, 75, 80, 48000, 50000));
    setIsUseCaseModalOpen(true);
  };

  const openEditUseCaseModal = (uc: UseCaseConfig) => {
    setEditingUseCase({ ...uc });
    setUseCustomFormula(false);
    setGeminiRecommendation(null);
    setGeminiReview(null);
    setEquationTestResult(testEquation(uc.equation, 75, 80, 48000, 50000));
    setIsUseCaseModalOpen(true);
  };

  const updateWeightField = (
    field: 'cpuWeight' | 'gpuWeight' | 'balanceFactor' | 'budgetBonusWeight',
    percentageVal: number
  ) => {
    if (!editingUseCase) return;
    const clampedPct = Math.max(0, Math.min(100, isNaN(percentageVal) ? 0 : percentageVal));
    const floatVal = Number((clampedPct / 100).toFixed(2));
    const updated = {
      ...editingUseCase,
      [field]: floatVal,
    };

    if (!useCustomFormula) {
      updated.equation = generateEquationFromWeights(
        updated.cpuWeight,
        updated.gpuWeight,
        updated.balanceFactor,
        updated.budgetBonusWeight
      );
    }
    setEditingUseCase(updated);
    setEquationTestResult(testEquation(updated.equation, 75, 80, 48000, 50000));
    setGeminiReview(null);
  };

  const autoBalanceCpuGpu = () => {
    if (!editingUseCase) return;
    const remaining = Math.max(0, 1.0 - editingUseCase.gpuWeight);
    updateWeightField('cpuWeight', Math.round(remaining * 100));
  };

  const handleManualEquationChange = (expr: string) => {
    if (!editingUseCase) return;
    setEditingUseCase({ ...editingUseCase, equation: expr });
    setEquationTestResult(testEquation(expr, 75, 80, 48000, 50000));
    setGeminiReview(null);
  };

  const insertEquationToken = (token: string) => {
    if (!editingUseCase) return;
    const nextEq = `${editingUseCase.equation} ${token}`.trim();
    handleManualEquationChange(nextEq);
  };

  /* GEMINI AI ASSISTANT ACTIONS */
  const handleAskGemini = async () => {
    if (!editingUseCase) return;
    setGeminiLoading(true);
    setGeminiReview(null);
    try {
      const rec = await optimizeUseCaseWeightsWithGemini(
        editingUseCase.name || 'Custom Workload',
        editingUseCase.description
      );
      setGeminiRecommendation(rec);
    } catch (e) {
      console.error('Gemini optimization error:', e);
    } finally {
      setGeminiLoading(false);
    }
  };

  const applyGeminiRecommendation = () => {
    if (!editingUseCase || !geminiRecommendation) return;
    const next: UseCaseConfig = {
      ...editingUseCase,
      gpuWeight: geminiRecommendation.gpuWeight,
      cpuWeight: geminiRecommendation.cpuWeight,
      balanceFactor: geminiRecommendation.balanceFactor,
      budgetBonusWeight: geminiRecommendation.budgetBonusWeight,
      equation: geminiRecommendation.equation,
    };
    setEditingUseCase(next);
    setEquationTestResult(testEquation(next.equation, 75, 80, 48000, 50000));
    showToast('Applied Gemini recommended weights and equation', 'success');
  };

  const handleVerifyWithGemini = async () => {
    if (!editingUseCase) return;
    setGeminiLoading(true);
    try {
      const review = await verifyEquationWithGemini(
        editingUseCase.name || 'Custom Workload',
        editingUseCase.gpuWeight,
        editingUseCase.cpuWeight,
        editingUseCase.balanceFactor,
        editingUseCase.budgetBonusWeight,
        editingUseCase.equation
      );
      setGeminiReview(review);
    } catch (e) {
      console.error('Gemini verification error:', e);
    } finally {
      setGeminiLoading(false);
    }
  };

  const saveUseCaseModal = () => {
    if (!editingUseCase || !editingUseCase.name.trim()) {
      alert('Please provide a name for this use case button.');
      return;
    }
    if (equationTestResult.error) {
      alert(`Please fix the equation syntax before saving: ${equationTestResult.error}`);
      return;
    }

    setConfig((prev) => {
      const exists = prev.useCases.some((u) => u.id === editingUseCase.id);
      const nextList = exists
        ? prev.useCases.map((u) => (u.id === editingUseCase.id ? editingUseCase : u))
        : [...prev.useCases, editingUseCase];
      const next = { ...prev, useCases: nextList };
      saveBuilderFilterConfigToSupabase(next).catch(() => {});
      return next;
    });

    setIsUseCaseModalOpen(false);
    setEditingUseCase(null);
    showToast(`Use Case button "${editingUseCase.name}" updated`, 'success');
  };

  const deleteUseCase = (id: string) => {
    if (config.useCases.length <= 1) {
      alert('You must keep at least one active Use Case button.');
      return;
    }
    if (window.confirm('Delete this Use Case button?')) {
      setConfig((prev) => {
        const next = {
          ...prev,
          useCases: prev.useCases.filter((u) => u.id !== id),
        };
        saveBuilderFilterConfigToSupabase(next).catch(() => {});
        return next;
      });
      showToast('Use Case button removed', 'info');
    }
  };

  /* BUDGET ACTIONS */
  const updateBudgetField = (field: keyof BuilderSidebarConfig['budgetConfig'], val: number) => {
    setConfig((prev) => ({
      ...prev,
      budgetConfig: { ...prev.budgetConfig, [field]: val },
    }));
    setHasUnsavedChanges(true);
  };

  /* BRAND ACTIONS */
  const openAddBrandModal = () => {
    setEditingBrand({
      id: `brand-${Date.now()}`,
      name: '',
      value: '',
      aliases: [],
      color: BRAND_COLOR_PRESETS[Math.floor(Math.random() * BRAND_COLOR_PRESETS.length)],
      enabled: true,
    });
    setIsBrandModalOpen(true);
  };

  const openEditBrandModal = (brand: BrandFilterItem) => {
    setEditingBrand({ ...brand, aliases: [...brand.aliases] });
    setIsBrandModalOpen(true);
  };

  const toggleBrandItem = (id: string) => {
    setConfig((prev) => {
      const next = {
        ...prev,
        brandNames: prev.brandNames.map((b) => (b.id === id ? { ...b, enabled: !b.enabled } : b)),
      };
      saveBuilderFilterConfigToSupabase(next).catch(() => {});
      return next;
    });
    showToast('Updated brand filter status', 'info');
  };

  const deleteBrandItem = (id: string) => {
    if (window.confirm('Delete this brand filter?')) {
      setConfig((prev) => {
        const next = {
          ...prev,
          brandNames: prev.brandNames.filter((b) => b.id !== id),
        };
        saveBuilderFilterConfigToSupabase(next).catch(() => {});
        return next;
      });
      showToast('Brand filter removed', 'info');
    }
  };

  const saveBrandModal = () => {
    if (!editingBrand || !editingBrand.name.trim() || !editingBrand.value.trim()) {
      alert('Please provide both brand name and keyword.');
      return;
    }

    setConfig((prev) => {
      const exists = prev.brandNames.some((b) => b.id === editingBrand.id);
      const nextList = exists
        ? prev.brandNames.map((b) => (b.id === editingBrand.id ? editingBrand : b))
        : [...prev.brandNames, editingBrand];
      const next = { ...prev, brandNames: nextList };
      saveBuilderFilterConfigToSupabase(next).catch(() => {});
      return next;
    });

    setIsBrandModalOpen(false);
    setEditingBrand(null);
    showToast(`Brand filter "${editingBrand.name}" saved`, 'success');
  };

  // Preview match counter calculation
  const previewMatchedCount = catalog.filter((p) => {
    if (previewBrandFilter && !matchesProductWithFilterConfig(p, previewBrandFilter)) {
      return false;
    }
    return p.price <= previewBudget;
  }).length;

  return (
    <AdminLayout
      title="Builder Filters & Optimization Rules"
      subtitle="Configure customer-facing use case buttons, optimization weights, budget controls, and brand chips"
      currentPage="admin-builder"
      navigateTo={navigateTo}
      authVM={authVM}
    >
      <div className="admin-builder-container">
        {/* TOP CONTROLS & STATUS BAR */}
        <div className="top-action-bar">
          <div className="sync-status-indicator">
            <span
              className={`status-dot ${cloudSyncStatus === 'synced' ? 'active' : cloudSyncStatus === 'syncing' ? 'syncing' : 'local'}`}
            />
            <span className="status-text">
              {cloudSyncStatus === 'synced'
                ? 'Supabase Cloud Sync: Connected'
                : cloudSyncStatus === 'syncing'
                ? 'Connecting to Supabase…'
                : 'Supabase Cloud: Local Cache'}
            </span>
            <button
              type="button"
              className="btn-sync-refresh"
              onClick={handleSyncFromSupabase}
              title="Reload from Supabase"
            >
              <RefreshCwIcon size={13} />
            </button>
          </div>

          <div className="header-buttons-cluster">
            {onBack && (
              <button
                type="button"
                className="btn-admin-secondary btn-back-overview"
                onClick={onBack}
                title="Return to Builder Placeholder Overview"
              >
                ← Back to Overview
              </button>
            )}
            {hasUnsavedChanges && (
              <span className="unsaved-badge">Unsaved changes pending</span>
            )}
            <button
              type="button"
              className="btn-admin-secondary"
              onClick={handleReset}
            >
              Restore Defaults
            </button>
            <button
              type="button"
              className="btn-admin-primary"
              disabled={isSaving}
              onClick={handleSaveToCloudAndLocal}
            >
              <CloudSyncIcon size={16} />
              {isSaving ? 'Saving…' : 'Save to Supabase'}
            </button>
          </div>
        </div>

        {/* TOAST MESSAGE */}
        {statusMessage && (
          <div className={`status-banner ${statusMessage.type}`}>
            <span className="status-icon">
              {statusMessage.type === 'success' ? <CheckCircleIcon size={15} /> : <AlertTriangleIcon size={15} />}
            </span>
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* TAB NAVIGATION */}
        <div className="editor-nav-tabs">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'usecases' ? 'active' : ''}`}
            onClick={() => setActiveTab('usecases')}
          >
            <SlidersIcon size={15} />
            Use Case Buttons & Weight Percentages
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'budget' ? 'active' : ''}`}
            onClick={() => setActiveTab('budget')}
          >
            <WalletIcon size={15} />
            Budget Slider Settings
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'brands' ? 'active' : ''}`}
            onClick={() => setActiveTab('brands')}
          >
            <TagIcon size={15} />
            Brand Names & Filter Chips
          </button>
        </div>

        {/* 2-COLUMN MAIN CONTENT: LEFT EDITORS, RIGHT LIVE STICKY PREVIEW */}
        <div className="filter-editor-layout">
          {/* LEFT: EDITING TABS */}
          <div className="editor-left-column">
            {/* TAB 1: USE CASES WITH PERCENTAGES & EQUATIONS */}
            {activeTab === 'usecases' && (
              <div className="editor-section-card">
                <div className="card-header-flex">
                  <div>
                    <h3 className="section-title">Use Case Buttons & Optimization Weights</h3>
                    <p className="section-desc">
                      Each button on the builder sidebar prioritizes components based on customized percentage weights
                      for GPU, CPU, bottleneck protection, and budget savings.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-add-primary"
                    onClick={openAddUseCaseModal}
                  >
                    + Add Use Case Button
                  </button>
                </div>

                <div className="usecase-cards-list">
                  {config.useCases.map((uc) => (
                    <div key={uc.id} className="usecase-card">
                      <div className="usecase-card-header">
                        <div className="usecase-badge-title">
                          <span className="usecase-pill">{uc.name}</span>
                          <span className="usecase-desc">{uc.description}</span>
                        </div>
                        <div className="usecase-card-actions">
                          <button
                            type="button"
                            className="btn-edit-action"
                            onClick={() => openEditUseCaseModal(uc)}
                          >
                            Edit Percentages
                          </button>
                          <button
                            type="button"
                            className="btn-delete-action"
                            onClick={() => deleteUseCase(uc.id)}
                            title="Delete"
                          >
                            <CloseIcon size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="percentages-summary-row">
                        <div className="summary-pill gpu">
                          <GpuIcon size={14} className="icon-gpu" />
                          <span>GPU:</span>
                          <strong>{Math.round(uc.gpuWeight * 100)}%</strong>
                        </div>
                        <div className="summary-pill cpu">
                          <CpuIcon size={14} className="icon-cpu" />
                          <span>CPU:</span>
                          <strong>{Math.round(uc.cpuWeight * 100)}%</strong>
                        </div>
                        <div className="summary-pill balance">
                          <BalanceIcon size={14} className="icon-balance" />
                          <span>Bottleneck Factor:</span>
                          <strong>{Math.round(uc.balanceFactor * 100)}%</strong>
                        </div>
                        <div className="summary-pill savings">
                          <WalletIcon size={14} className="icon-savings" />
                          <span>Savings Reward:</span>
                          <strong>{Math.round(uc.budgetBonusWeight * 100)}%</strong>
                        </div>
                      </div>

                      <div className="equation-display-box">
                        <span className="equation-label">Objective Function Equation:</span>
                        <code className="equation-code">{uc.equation}</code>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 2: BUDGET SLIDER */}
            {activeTab === 'budget' && (
              <div className="editor-section-card">
                <div className="card-header-flex">
                  <div>
                    <h3 className="section-title">Budget Slider Controls</h3>
                    <p className="section-desc">
                      Configure the minimum, maximum, step increment, and initial default starting value for the PC Builder budget slider.
                    </p>
                  </div>
                </div>

                <div className="budget-form-grid">
                  <div className="form-field">
                    <label>Minimum Budget (₱)</label>
                    <input
                      type="number"
                      step={1000}
                      value={config.budgetConfig.min}
                      onChange={(e) => updateBudgetField('min', Number(e.target.value))}
                    />
                    <span className="field-hint">Minimum price limit on the customer slider</span>
                  </div>

                  <div className="form-field">
                    <label>Maximum Budget (₱)</label>
                    <input
                      type="number"
                      step={5000}
                      value={config.budgetConfig.max}
                      onChange={(e) => updateBudgetField('max', Number(e.target.value))}
                    />
                    <span className="field-hint">Maximum ceiling on the customer slider</span>
                  </div>

                  <div className="form-field">
                    <label>Default Budget (₱)</label>
                    <input
                      type="number"
                      step={1000}
                      value={config.budgetConfig.defaultBudget}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateBudgetField('defaultBudget', val);
                        setPreviewBudget(val);
                      }}
                    />
                    <span className="field-hint">Default value when customer opens PC builder</span>
                  </div>

                  <div className="form-field">
                    <label>Step Increment (₱)</label>
                    <input
                      type="number"
                      step={500}
                      value={config.budgetConfig.step}
                      onChange={(e) => updateBudgetField('step', Number(e.target.value))}
                    />
                    <span className="field-hint">Amount changed per notch on the slider</span>
                  </div>
                </div>

                <div className="budget-presets-preview-box">
                  <span className="presets-box-title">Preset Increments Preview:</span>
                  <div className="budget-chips-preview">
                    {[
                      config.budgetConfig.min,
                      config.budgetConfig.defaultBudget,
                      Math.round((config.budgetConfig.min + config.budgetConfig.max) / 2),
                      config.budgetConfig.max,
                    ].map((amt, idx) => (
                      <span key={idx} className="budget-preview-pill">
                        ₱{amt.toLocaleString('en-PH')}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: BRAND NAMES & FILTER CHIPS */}
            {activeTab === 'brands' && (
              <div className="editor-section-card">
                <div className="card-header-flex">
                  <div>
                    <h3 className="section-title">Brand Names & Search Filters</h3>
                    <p className="section-desc">
                      Manage the clickable brand chips shown in the PC Builder filter section. Clicking a chip filters the catalog by brand name and aliases.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-add-primary"
                    onClick={openAddBrandModal}
                  >
                    + Add Brand Name
                  </button>
                </div>

                <div className="brand-cards-grid">
                  {config.brandNames.map((brand) => (
                    <div key={brand.id} className={`brand-card ${!brand.enabled ? 'disabled' : ''}`}>
                      <div className="brand-card-top">
                        <div className="brand-chip-preview" style={{ borderColor: brand.color }}>
                          <span className="color-dot" style={{ backgroundColor: brand.color }} />
                          <span className="brand-name-text">{brand.name}</span>
                        </div>
                        <label className="switch-toggle" title="Toggle Brand Filter Visibility">
                          <input
                            type="checkbox"
                            checked={brand.enabled}
                            onChange={() => toggleBrandItem(brand.id)}
                          />
                          <span className="slider-round" />
                        </label>
                      </div>

                      <div className="brand-meta-info">
                        <div className="meta-line">
                          <span className="meta-label">Primary Keyword:</span>
                          <code className="meta-code">{brand.value}</code>
                        </div>
                        <div className="meta-line">
                          <span className="meta-label">Search Aliases:</span>
                          <span className="meta-aliases">
                            {brand.aliases.length > 0 ? brand.aliases.join(', ') : 'None'}
                          </span>
                        </div>
                      </div>

                      <div className="brand-card-actions">
                        <button
                          type="button"
                          className="btn-brand-edit"
                          onClick={() => openEditBrandModal(brand)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-brand-delete"
                          onClick={() => deleteBrandItem(brand.id)}
                          title="Delete brand"
                        >
                          <CloseIcon size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: LIVE STICKY SIDEBAR PREVIEW */}
          <div className="editor-right-column">
            <div className="sticky-preview-wrapper">
              <div className="preview-header-bar">
                <div className="preview-title-group">
                  <span className="pulse-indicator" />
                  <strong>Filter Sidebar Preview</strong>
                </div>
                <span className="live-label">Live Sync</span>
              </div>

              <div className="preview-content-box">
                <aside className="builder-sidebar-mock">
                  <h4 className="mock-sidebar-title">Generate your build</h4>

                  <span className="mock-label">Budget</span>
                  <div className="mock-budget-display">₱{previewBudget.toLocaleString('en-PH')}</div>
                  <input
                    type="range"
                    min={config.budgetConfig.min}
                    max={config.budgetConfig.max}
                    step={config.budgetConfig.step}
                    value={previewBudget}
                    onChange={(e) => setPreviewBudget(Number(e.target.value))}
                    className="mock-range-slider"
                  />
                  <div className="mock-budget-bounds">
                    <span>₱{config.budgetConfig.min.toLocaleString('en-PH')}</span>
                    <span>₱{config.budgetConfig.max.toLocaleString('en-PH')}</span>
                  </div>

                  <span className="mock-label">Use case</span>
                  <div className="mock-usecase-grid">
                    {config.useCases.map((uc) => (
                      <button
                        key={uc.id}
                        type="button"
                        className={`mock-usecase-btn ${previewUseCase.toLowerCase() === uc.name.toLowerCase() ? 'active' : ''}`}
                        onClick={() => setPreviewUseCase(uc.name)}
                        title={uc.description}
                      >
                        {uc.name}
                      </button>
                    ))}
                  </div>

                  <span className="mock-label">Filters</span>

                  {/* Brand Filter Chips */}
                  <div className="mock-brand-chips-wrap">
                    {config.brandNames
                      .filter((b) => b.enabled)
                      .map((b) => {
                        const isSelected = previewBrandFilter.toLowerCase() === b.value.toLowerCase();
                        return (
                          <button
                            key={b.id}
                            type="button"
                            className={`mock-brand-chip ${isSelected ? 'active' : ''}`}
                            style={{
                              borderColor: isSelected ? b.color : 'rgba(255, 255, 255, 0.15)',
                              backgroundColor: isSelected ? `${b.color}25` : 'rgba(255, 255, 255, 0.04)',
                              color: isSelected ? '#FFFFFF' : 'rgba(255, 255, 255, 0.8)',
                            }}
                            onClick={() =>
                              setPreviewBrandFilter((prev) =>
                                prev.toLowerCase() === b.value.toLowerCase() ? '' : b.value
                              )
                            }
                          >
                            <span className="dot" style={{ backgroundColor: b.color }} />
                            {b.name}
                          </button>
                        );
                      })}
                  </div>

                  <div className="mock-input-wrap">
                    <input
                      type="text"
                      className="mock-brand-input"
                      placeholder="Specific Brand (Optional)"
                      value={previewBrandFilter}
                      onChange={(e) => setPreviewBrandFilter(e.target.value)}
                    />
                    {previewBrandFilter && (
                      <button
                        type="button"
                        className="mock-clear-btn"
                        onClick={() => setPreviewBrandFilter('')}
                      >
                        <CloseIcon size={12} />
                      </button>
                    )}
                  </div>

                  {/* Live Match Counter */}
                  <div className="mock-match-box">
                    <span>Matching Store Catalog:</span>
                    <strong>{catalogLoading ? 'Loading…' : `${previewMatchedCount} parts`}</strong>
                  </div>

                  <button type="button" className="mock-generate-btn">
                    Generate Build
                  </button>
                </aside>
              </div>
            </div>
          </div>
        </div>

        {/* MODAL: ADD / EDIT USE CASE BUTTON & PERCENTAGE VARIABLES */}
        {isUseCaseModalOpen && editingUseCase && (
          <div className="modal-backdrop" onClick={() => setIsUseCaseModalOpen(false)}>
            <div className="modal-container large" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <h3 className="modal-title">
                    {config.useCases.some((u) => u.id === editingUseCase.id)
                      ? 'Edit Use Case Button & Equation'
                      : 'Add Use Case Button'}
                  </h3>
                  <span className="modal-subtitle">
                    Configure optimization parameters and link to Gemini AI reasoning
                  </span>
                </div>
                <button type="button" className="close-btn" onClick={() => setIsUseCaseModalOpen(false)}>
                  <CloseIcon size={16} />
                </button>
              </div>

              <div className="modal-body">
                {/* Name & Description */}
                <div className="modal-grid-2">
                  <div className="modal-field">
                    <label>Button Label / Name</label>
                    <input
                      type="text"
                      value={editingUseCase.name}
                      placeholder="e.g. Gaming, Video Editing, Office, 3D Rendering"
                      onChange={(e) => setEditingUseCase({ ...editingUseCase, name: e.target.value })}
                    />
                  </div>

                  <div className="modal-field">
                    <label>Description</label>
                    <input
                      type="text"
                      value={editingUseCase.description}
                      placeholder="e.g. Dedicated GPU graphics compute with balanced processor"
                      onChange={(e) => setEditingUseCase({ ...editingUseCase, description: e.target.value })}
                    />
                  </div>
                </div>

                {/* GEMINI AI ASSISTANT CARD */}
                <div className="gemini-assistant-card">
                  <div className="gemini-header-row">
                    <div className="gemini-title-wrap">
                      <SparklesIcon size={16} className="text-indigo-400" />
                      <strong>Gemini AI Optimization Assistant</strong>
                    </div>
                    <div className="gemini-actions-wrap">
                      <button
                        type="button"
                        className="btn-gemini-action"
                        disabled={geminiLoading}
                        onClick={handleAskGemini}
                      >
                        <SparklesIcon size={13} />
                        {geminiLoading ? 'Analyzing…' : 'Suggest Weights with Gemini'}
                      </button>
                      <button
                        type="button"
                        className="btn-gemini-action-outline"
                        disabled={geminiLoading}
                        onClick={handleVerifyWithGemini}
                      >
                        Verify Formula
                      </button>
                    </div>
                  </div>

                  {geminiRecommendation && (
                    <div className="gemini-recommendation-box">
                      <div className="recommendation-header">
                        <span>Gemini Recommendation for "{editingUseCase.name || 'Workload'}":</span>
                        <button
                          type="button"
                          className="btn-apply-gemini"
                          onClick={applyGeminiRecommendation}
                        >
                          Apply Suggested Weights
                        </button>
                      </div>
                      <p className="gemini-rationale">{geminiRecommendation.rationale}</p>
                      <div className="gemini-suggested-pills">
                        <span className="pill">GPU: {Math.round(geminiRecommendation.gpuWeight * 100)}%</span>
                        <span className="pill">CPU: {Math.round(geminiRecommendation.cpuWeight * 100)}%</span>
                        <span className="pill">Balance: {Math.round(geminiRecommendation.balanceFactor * 100)}%</span>
                        <span className="pill">Savings: {Math.round(geminiRecommendation.budgetBonusWeight * 100)}%</span>
                      </div>
                    </div>
                  )}

                  {geminiReview && (
                    <div className="gemini-review-box">
                      <div className="review-status-line">
                        <span className={geminiReview.isBalanced ? 'status-ok' : 'status-warn'}>
                          {geminiReview.isBalanced ? 'Formula Status: Balanced' : 'Formula Status: Optimization Suggested'}
                        </span>
                      </div>
                      <p className="review-summary">{geminiReview.scoreSummary}</p>
                      {geminiReview.warnings.length > 0 && (
                        <div className="review-warnings">
                          {geminiReview.warnings.map((w, idx) => (
                            <div key={idx} className="warning-line">
                              <AlertTriangleIcon size={13} />
                              <span>{w}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* INTERACTIVE VARIABLE PERCENTAGE CONTROLS */}
                <div className="variables-section-card">
                  <div className="variables-section-header">
                    <div>
                      <h4 className="variables-title">Variable Priority Percentages</h4>
                      <span className="variables-subtitle">
                        Adjust numbers or drag sliders. The formula updates automatically.
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-auto-balance"
                      onClick={autoBalanceCpuGpu}
                      title="Adjusts CPU to make CPU + GPU equal 100%"
                    >
                      <BalanceIcon size={14} />
                      Auto-Balance CPU + GPU to 100%
                    </button>
                  </div>

                  <div className="variables-grid">
                    {/* 1. GPU WEIGHT */}
                    <div className="variable-card">
                      <div className="var-header">
                        <div className="var-label-group">
                          <GpuIcon size={16} className="icon-gpu" />
                          <strong>GPU Priority Weight</strong>
                        </div>
                        <div className="var-val-badge">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={5}
                            value={Math.round(editingUseCase.gpuWeight * 100)}
                            onChange={(e) => updateWeightField('gpuWeight', Number(e.target.value))}
                            className="var-num-input"
                          />
                          <span className="pct-sign">%</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round(editingUseCase.gpuWeight * 100)}
                        onChange={(e) => updateWeightField('gpuWeight', Number(e.target.value))}
                        className="var-slider gpu"
                      />
                      <div className="var-presets-row">
                        {[30, 50, 65, 80].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            className={`var-preset-pill ${Math.round(editingUseCase.gpuWeight * 100) === pct ? 'active' : ''}`}
                            onClick={() => updateWeightField('gpuWeight', pct)}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <p className="var-desc">Favors graphics cards for 3D rasterization, ray tracing, and video memory.</p>
                    </div>

                    {/* 2. CPU WEIGHT */}
                    <div className="variable-card">
                      <div className="var-header">
                        <div className="var-label-group">
                          <CpuIcon size={16} className="icon-cpu" />
                          <strong>CPU Priority Weight</strong>
                        </div>
                        <div className="var-val-badge">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={5}
                            value={Math.round(editingUseCase.cpuWeight * 100)}
                            onChange={(e) => updateWeightField('cpuWeight', Number(e.target.value))}
                            className="var-num-input"
                          />
                          <span className="pct-sign">%</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round(editingUseCase.cpuWeight * 100)}
                        onChange={(e) => updateWeightField('cpuWeight', Number(e.target.value))}
                        className="var-slider cpu"
                      />
                      <div className="var-presets-row">
                        {[35, 50, 60, 70].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            className={`var-preset-pill ${Math.round(editingUseCase.cpuWeight * 100) === pct ? 'active' : ''}`}
                            onClick={() => updateWeightField('cpuWeight', pct)}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <p className="var-desc">Favors processors for video encoding, compiling, and multithreaded workflows.</p>
                    </div>

                    {/* 3. BOTTLENECK PROTECTION (GEOMETRIC MEAN) */}
                    <div className="variable-card">
                      <div className="var-header">
                        <div className="var-label-group">
                          <BalanceIcon size={16} className="icon-balance" />
                          <strong>Bottleneck Protection (Geometric Mean)</strong>
                        </div>
                        <div className="var-val-badge">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={5}
                            value={Math.round(editingUseCase.balanceFactor * 100)}
                            onChange={(e) => updateWeightField('balanceFactor', Number(e.target.value))}
                            className="var-num-input"
                          />
                          <span className="pct-sign">%</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round(editingUseCase.balanceFactor * 100)}
                        onChange={(e) => updateWeightField('balanceFactor', Number(e.target.value))}
                        className="var-slider balance"
                      />
                      <div className="var-presets-row">
                        {[0, 15, 30, 50].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            className={`var-preset-pill ${Math.round(editingUseCase.balanceFactor * 100) === pct ? 'active' : ''}`}
                            onClick={() => updateWeightField('balanceFactor', pct)}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <p className="var-desc">Multiplies by sqrt(CPU * GPU) to penalize severe hardware performance mismatches.</p>
                    </div>

                    {/* 4. BUDGET SAVINGS REWARD */}
                    <div className="variable-card">
                      <div className="var-header">
                        <div className="var-label-group">
                          <WalletIcon size={16} className="icon-savings" />
                          <strong>Budget Savings Reward</strong>
                        </div>
                        <div className="var-val-badge">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={5}
                            value={Math.round(editingUseCase.budgetBonusWeight * 100)}
                            onChange={(e) => updateWeightField('budgetBonusWeight', Number(e.target.value))}
                            className="var-num-input"
                          />
                          <span className="pct-sign">%</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round(editingUseCase.budgetBonusWeight * 100)}
                        onChange={(e) => updateWeightField('budgetBonusWeight', Number(e.target.value))}
                        className="var-slider savings"
                      />
                      <div className="var-presets-row">
                        {[0, 25, 50, 100].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            className={`var-preset-pill ${Math.round(editingUseCase.budgetBonusWeight * 100) === pct ? 'active' : ''}`}
                            onClick={() => updateWeightField('budgetBonusWeight', pct)}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <p className="var-desc">Awards bonus score for selecting value parts under budget (ideal for Office profiles).</p>
                    </div>
                  </div>
                </div>

                {/* EQUATION PREVIEW & OPTIONAL RAW FORMULA TOGGLE */}
                <div className="equation-editor-box">
                  <div className="equation-editor-header">
                    <div>
                      <label className="equation-field-title">Mathematical Optimization Equation</label>
                      <span className="equation-sub">
                        {useCustomFormula
                          ? 'Manual formula mode active. Edit raw expression directly below.'
                          : 'Auto-generated from your variable percentages above.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-toggle-raw"
                      onClick={() => setUseCustomFormula(!useCustomFormula)}
                    >
                      {useCustomFormula ? '← Use Percentage Sliders' : 'Switch to Raw Formula Editor'}
                    </button>
                  </div>

                  {useCustomFormula ? (
                    <>
                      <div className="equation-tokens-bar">
                        <span className="tokens-label">Insert Token:</span>
                        <button type="button" className="token-btn" onClick={() => insertEquationToken('cpu')}>+ cpu</button>
                        <button type="button" className="token-btn" onClick={() => insertEquationToken('gpu')}>+ gpu</button>
                        <button type="button" className="token-btn" onClick={() => insertEquationToken('savings')}>+ savings</button>
                        <button type="button" className="token-btn" onClick={() => insertEquationToken('sqrt(cpu * gpu)')}>+ sqrt</button>
                        <button type="button" className="token-btn" onClick={() => insertEquationToken('min(1, sqrt(cpu * gpu) / 40)')}>+ min</button>
                      </div>
                      <textarea
                        rows={2}
                        className="equation-textarea"
                        value={editingUseCase.equation}
                        onChange={(e) => handleManualEquationChange(e.target.value)}
                      />
                    </>
                  ) : (
                    <div className="equation-preview-strip">
                      <code>{editingUseCase.equation}</code>
                    </div>
                  )}

                  {/* Real-time Equation Test Sandbox */}
                  <div className={`equation-test-status ${equationTestResult.error ? 'error' : 'success'}`}>
                    <div className="test-status-left">
                      <strong>Formula Sandbox:</strong>
                      {equationTestResult.error ? (
                        <span className="test-error-msg">{equationTestResult.error}</span>
                      ) : (
                        <span className="test-success-msg">Math Verified Valid</span>
                      )}
                    </div>
                    {!equationTestResult.error && equationTestResult.score !== null && (
                      <div className="test-status-right">
                        <span>Sample Score (CPU: 75, GPU: 80, ₱48k / ₱50k):</span>
                        <strong className="test-score-val">{equationTestResult.score} pts</strong>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-cancel" onClick={() => setIsUseCaseModalOpen(false)}>
                  Cancel
                </button>
                <button type="button" className="btn-save-primary" onClick={saveUseCaseModal}>
                  Save Button & Equation
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: ADD / EDIT BRAND NAME */}
        {isBrandModalOpen && editingBrand && (
          <div className="modal-backdrop" onClick={() => setIsBrandModalOpen(false)}>
            <div className="modal-container" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <h3 className="modal-title">
                    {config.brandNames.some((b) => b.id === editingBrand.id) ? 'Edit Brand Filter' : 'Add Brand Filter'}
                  </h3>
                  <span className="modal-subtitle">Configure filter chip appearance and keyword matching</span>
                </div>
                <button type="button" className="close-btn" onClick={() => setIsBrandModalOpen(false)}>
                  <CloseIcon size={16} />
                </button>
              </div>

              <div className="modal-body">
                <div className="modal-field">
                  <label>Brand Display Name</label>
                  <input
                    type="text"
                    value={editingBrand.name}
                    placeholder="e.g. NVIDIA, Corsair, ASUS"
                    onChange={(e) => setEditingBrand({ ...editingBrand, name: e.target.value })}
                  />
                  <span className="field-hint">Visible button text on the customer filter chip.</span>
                </div>

                <div className="modal-field">
                  <label>Primary Keyword</label>
                  <input
                    type="text"
                    value={editingBrand.value}
                    placeholder="e.g. nvidia"
                    onChange={(e) => setEditingBrand({ ...editingBrand, value: e.target.value.toLowerCase() })}
                  />
                  <span className="field-hint">Primary term searched in the catalog.</span>
                </div>

                <div className="modal-field">
                  <label>Aliases (Comma-separated)</label>
                  <input
                    type="text"
                    value={editingBrand.aliases.join(', ')}
                    placeholder="e.g. rtx, gtx, geforce"
                    onChange={(e) =>
                      setEditingBrand({
                        ...editingBrand,
                        aliases: e.target.value
                          .split(',')
                          .map((s) => s.trim().toLowerCase())
                          .filter(Boolean),
                      })
                    }
                  />
                  <span className="field-hint">Alternate terms that also activate this brand filter.</span>
                </div>

                <div className="modal-field">
                  <label>Chip Badge Color</label>
                  <div className="color-picker-row">
                    {BRAND_COLOR_PRESETS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        className={`color-dot-btn ${editingBrand.color === color ? 'selected' : ''}`}
                        style={{ backgroundColor: color }}
                        onClick={() => setEditingBrand({ ...editingBrand, color })}
                      />
                    ))}
                  </div>
                </div>

                <div className="checkbox-row">
                  <label>
                    <input
                      type="checkbox"
                      checked={editingBrand.enabled}
                      onChange={(e) => setEditingBrand({ ...editingBrand, enabled: e.target.checked })}
                    />
                    <span>Active and visible in PC Builder</span>
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-cancel" onClick={() => setIsBrandModalOpen(false)}>
                  Cancel
                </button>
                <button type="button" className="btn-save-primary" onClick={saveBrandModal}>
                  Save Brand Filter
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <style>{adminBuilderStyles}</style>
    </AdminLayout>
  );
};

/* ---------------------------------------------------------------------------
   Clean NorthBridge Admin Design Styles (Dark Slate / Purple Glassmorphism)
--------------------------------------------------------------------------- */

const adminBuilderStyles = `
  .admin-builder-container {
    display: flex;
    flex-direction: column;
    gap: 20px;
    width: 100%;
  }

  /* Top Action Bar */
  .top-action-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 14px;
    padding: 12px 20px;
    gap: 16px;
    flex-wrap: wrap;
  }

  .sync-status-indicator {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .status-dot.active {
    background: #10B981;
    box-shadow: 0 0 10px #10B981;
  }

  .status-dot.syncing {
    background: #3B82F6;
    animation: pulseSync 1.5s infinite;
  }

  .status-dot.local {
    background: #F59E0B;
  }

  @keyframes pulseSync {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.4; transform: scale(1.3); }
  }

  .status-text {
    font-size: 13px;
    color: rgba(255, 255, 255, 0.75);
    font-weight: 500;
  }

  .btn-sync-refresh {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.8);
    width: 26px;
    height: 26px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .btn-sync-refresh:hover {
    background: rgba(255, 255, 255, 0.15);
    color: #FFFFFF;
  }

  .header-buttons-cluster {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .unsaved-badge {
    font-size: 11px;
    font-weight: 600;
    color: #F59E0B;
    background: rgba(245, 158, 11, 0.12);
    border: 1px solid rgba(245, 158, 11, 0.3);
    padding: 4px 10px;
    border-radius: 999px;
  }

  .btn-admin-primary {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: linear-gradient(135deg, #1A00B8, #5E2B4F);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 10px;
    padding: 9px 18px;
    font-size: 13px;
    font-weight: 600;
    color: #FFFFFF;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .btn-admin-primary:hover:not(:disabled) {
    border-color: rgba(255, 255, 255, 0.4);
    box-shadow: 0 4px 14px rgba(26, 0, 184, 0.4);
  }

  .btn-admin-primary:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .btn-admin-secondary {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 10px;
    padding: 9px 16px;
    font-size: 13px;
    font-weight: 500;
    color: rgba(255, 255, 255, 0.8);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .btn-admin-secondary:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #FFFFFF;
  }

  /* Status Toast */
  .status-banner {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 16px;
    border-radius: 10px;
    font-size: 13px;
    font-weight: 500;
  }

  .status-banner.success {
    background: rgba(16, 185, 129, 0.12);
    border: 1px solid rgba(16, 185, 129, 0.3);
    color: #10B981;
  }

  .status-banner.info {
    background: rgba(59, 130, 246, 0.12);
    border: 1px solid rgba(59, 130, 246, 0.3);
    color: #60A5FA;
  }

  .status-banner.error {
    background: rgba(239, 68, 68, 0.12);
    border: 1px solid rgba(239, 68, 68, 0.3);
    color: #EF4444;
  }

  /* Tab Navigation */
  .editor-nav-tabs {
    display: flex;
    gap: 10px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    padding-bottom: 12px;
  }

  .tab-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 10px;
    padding: 10px 18px;
    font-size: 13px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.7);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .tab-btn:hover {
    color: #FFFFFF;
    background: rgba(255, 255, 255, 0.08);
  }

  .tab-btn.active {
    background: linear-gradient(135deg, rgba(18, 0, 183, 0.4), rgba(94, 43, 79, 0.4));
    border-color: rgba(255, 255, 255, 0.25);
    color: #FFFFFF;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3);
  }

  /* 2-Column Layout */
  .filter-editor-layout {
    display: grid;
    grid-template-columns: 1fr 340px;
    gap: 24px;
    align-items: start;
  }

  @media (max-width: 1100px) {
    .filter-editor-layout {
      grid-template-columns: 1fr;
    }
  }

  .editor-section-card {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 16px;
    padding: 24px;
  }

  .card-header-flex {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    margin-bottom: 20px;
  }

  .section-title {
    font-size: 18px;
    font-weight: 700;
    margin: 0 0 4px;
    color: #FFFFFF;
  }

  .section-desc {
    font-size: 13px;
    color: rgba(255, 255, 255, 0.6);
    margin: 0;
    max-width: 600px;
    line-height: 1.4;
  }

  .btn-add-primary {
    background: linear-gradient(135deg, #1A00B8, #5E2B4F);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 8px;
    padding: 8px 16px;
    font-size: 12px;
    font-weight: 600;
    color: #FFFFFF;
    cursor: pointer;
    white-space: nowrap;
    transition: all 0.15s ease;
  }

  .btn-add-primary:hover {
    border-color: rgba(255, 255, 255, 0.4);
  }

  /* Use Case Cards List */
  .usecase-cards-list {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .usecase-card {
    background: rgba(255, 255, 255, 0.02);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    padding: 16px 20px;
    transition: border-color 0.15s ease;
  }

  .usecase-card:hover {
    border-color: rgba(255, 255, 255, 0.18);
  }

  .usecase-card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .usecase-badge-title {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .usecase-pill {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 8px;
    padding: 4px 12px;
    font-size: 13px;
    font-weight: 700;
    color: #FFFFFF;
  }

  .usecase-desc {
    font-size: 13px;
    color: rgba(255, 255, 255, 0.6);
  }

  .usecase-card-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .btn-edit-action {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 8px;
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 600;
    color: #FFFFFF;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .btn-edit-action:hover {
    background: rgba(255, 255, 255, 0.12);
  }

  .btn-delete-action {
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid rgba(239, 68, 68, 0.2);
    border-radius: 8px;
    width: 30px;
    height: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #EF4444;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .btn-delete-action:hover {
    background: rgba(239, 68, 68, 0.25);
  }

  .percentages-summary-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 10px;
  }

  .summary-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: 6px;
    font-size: 11px;
    border: 1px solid;
  }

  .summary-pill.gpu {
    background: rgba(0, 229, 255, 0.08);
    border-color: rgba(0, 229, 255, 0.25);
    color: #38BDF8;
  }

  .summary-pill.cpu {
    background: rgba(16, 185, 129, 0.08);
    border-color: rgba(16, 185, 129, 0.25);
    color: #34D399;
  }

  .summary-pill.balance {
    background: rgba(245, 158, 11, 0.08);
    border-color: rgba(245, 158, 11, 0.25);
    color: #FBBF24;
  }

  .summary-pill.savings {
    background: rgba(129, 140, 248, 0.08);
    border-color: rgba(129, 140, 248, 0.25);
    color: #A78BFA;
  }

  .equation-display-box {
    display: flex;
    align-items: baseline;
    gap: 8px;
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 6px;
    padding: 6px 12px;
  }

  .equation-label {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.45);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    font-weight: 600;
  }

  .equation-code {
    font-family: 'JetBrains Mono', monospace, Consolas;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.85);
  }

  /* Budget Form */
  .budget-form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 16px;
    margin-bottom: 20px;
  }

  .form-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .form-field label {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: rgba(255, 255, 255, 0.6);
  }

  .form-field input[type="number"],
  .form-field input[type="text"],
  .modal-field input[type="text"] {
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    padding: 10px 14px;
    color: #FFFFFF;
    font-size: 14px;
    outline: none;
    transition: border-color 0.15s ease;
  }

  .form-field input:focus,
  .modal-field input:focus {
    border-color: rgba(255, 255, 255, 0.35);
  }

  .field-hint {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.4);
  }

  .budget-presets-preview-box {
    background: rgba(255, 255, 255, 0.02);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    padding: 16px;
  }

  .presets-box-title {
    display: block;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: rgba(255, 255, 255, 0.5);
    margin-bottom: 8px;
  }

  .budget-chips-preview {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .budget-preview-pill {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    padding: 6px 12px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    color: #FFFFFF;
  }

  /* Brands Grid */
  .brand-cards-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 14px;
  }

  .brand-card {
    background: rgba(255, 255, 255, 0.02);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .brand-card.disabled {
    opacity: 0.5;
  }

  .brand-card-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .brand-chip-preview {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 10px;
    border: 1px solid;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.04);
  }

  .color-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .brand-name-text {
    font-size: 13px;
    font-weight: 600;
    color: #FFFFFF;
  }

  .switch-toggle {
    position: relative;
    display: inline-block;
    width: 36px;
    height: 20px;
  }

  .switch-toggle input {
    opacity: 0;
    width: 0;
    height: 0;
  }

  .slider-round {
    position: absolute;
    cursor: pointer;
    top: 0; left: 0; right: 0; bottom: 0;
    background-color: rgba(255, 255, 255, 0.2);
    border-radius: 34px;
    transition: 0.2s;
  }

  .slider-round:before {
    position: absolute;
    content: "";
    height: 14px;
    width: 14px;
    left: 3px;
    bottom: 3px;
    background-color: #FFFFFF;
    border-radius: 50%;
    transition: 0.2s;
  }

  .switch-toggle input:checked + .slider-round {
    background-color: #10B981;
  }

  .switch-toggle input:checked + .slider-round:before {
    transform: translateX(16px);
  }

  .brand-meta-info {
    font-size: 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .meta-line {
    display: flex;
    gap: 6px;
    align-items: baseline;
  }

  .meta-label {
    color: rgba(255, 255, 255, 0.45);
    font-size: 11px;
  }

  .meta-code {
    color: #FFFFFF;
    font-weight: 600;
  }

  .meta-aliases {
    color: rgba(255, 255, 255, 0.7);
  }

  .brand-card-actions {
    display: flex;
    gap: 8px;
    margin-top: auto;
    border-top: 1px solid rgba(255, 255, 255, 0.06);
    padding-top: 10px;
  }

  .btn-brand-edit {
    flex: 1;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 6px;
    padding: 5px;
    font-size: 12px;
    font-weight: 600;
    color: #FFFFFF;
    cursor: pointer;
  }

  .btn-brand-edit:hover {
    background: rgba(255, 255, 255, 0.1);
  }

  .btn-brand-delete {
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid rgba(239, 68, 68, 0.2);
    border-radius: 6px;
    width: 28px;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #EF4444;
    cursor: pointer;
  }

  .btn-brand-delete:hover {
    background: rgba(239, 68, 68, 0.25);
  }

  /* Right Sticky Preview */
  .sticky-preview-wrapper {
    position: sticky;
    top: 24px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 16px;
    overflow: hidden;
  }

  .preview-header-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: rgba(255, 255, 255, 0.04);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    padding: 12px 16px;
    font-size: 13px;
  }

  .preview-title-group {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .pulse-indicator {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #10B981;
    box-shadow: 0 0 8px #10B981;
  }

  .live-label {
    font-size: 11px;
    font-weight: 700;
    color: #10B981;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .preview-content-box {
    padding: 16px;
  }

  .builder-sidebar-mock {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .mock-sidebar-title {
    font-size: 16px;
    font-weight: 700;
    margin: 0;
    color: #FFFFFF;
  }

  .mock-label {
    font-size: 11px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.5);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .mock-budget-display {
    font-size: 22px;
    font-weight: 700;
    color: #FFFFFF;
  }

  .mock-range-slider {
    width: 100%;
    accent-color: #3B82F6;
  }

  .mock-budget-bounds {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: rgba(255, 255, 255, 0.4);
  }

  .mock-usecase-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px;
  }

  .mock-usecase-btn {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    padding: 8px;
    font-size: 12px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.8);
    cursor: pointer;
    text-align: center;
  }

  .mock-usecase-btn.active {
    background: #00E5FF;
    border-color: #00E5FF;
    color: #000000;
    font-weight: 700;
  }

  .mock-brand-chips-wrap {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .mock-brand-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 8px;
    border: 1px solid;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }

  .mock-brand-chip .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  .mock-input-wrap {
    position: relative;
  }

  .mock-brand-input {
    width: 100%;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    padding: 8px 12px;
    color: #FFFFFF;
    font-size: 13px;
    box-sizing: border-box;
  }

  .mock-clear-btn {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    background: none;
    border: none;
    color: rgba(255, 255, 255, 0.6);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .mock-match-box {
    display: flex;
    justify-content: space-between;
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 12px;
  }

  .mock-match-box span {
    color: rgba(255, 255, 255, 0.6);
  }

  .mock-match-box strong {
    color: #10B981;
  }

  .mock-generate-btn {
    background: linear-gradient(135deg, #1A00B8, #5E2B4F);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 8px;
    padding: 10px;
    font-size: 13px;
    font-weight: 700;
    color: #FFFFFF;
    cursor: pointer;
  }

  /* Modals */
  .modal-backdrop {
    position: fixed;
    top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0, 0, 0, 0.75);
    backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
    padding: 20px;
    box-sizing: border-box;
  }

  .modal-container {
    background: #0E0719;
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 20px;
    width: 100%;
    max-width: 520px;
    max-height: 90vh;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.8);
  }

  .modal-container.large {
    max-width: 780px;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 20px 24px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  }

  .modal-title {
    font-size: 18px;
    font-weight: 700;
    color: #FFFFFF;
    margin: 0 0 2px;
  }

  .modal-subtitle {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.5);
  }

  .close-btn {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: rgba(255, 255, 255, 0.7);
    cursor: pointer;
  }

  .close-btn:hover {
    background: rgba(255, 255, 255, 0.15);
    color: #FFFFFF;
  }

  .modal-body {
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .modal-grid-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }

  .modal-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .modal-field label {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: rgba(255, 255, 255, 0.6);
  }

  /* Gemini AI Assistant Box */
  .gemini-assistant-card {
    background: linear-gradient(135deg, rgba(99, 102, 241, 0.12), rgba(168, 85, 247, 0.12));
    border: 1px solid rgba(129, 140, 248, 0.3);
    border-radius: 12px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .gemini-header-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }

  .gemini-title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: #FFFFFF;
  }

  .gemini-badge {
    background: rgba(129, 140, 248, 0.2);
    border: 1px solid rgba(129, 140, 248, 0.4);
    color: #C7D2FE;
    font-size: 10px;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: 4px;
    text-transform: uppercase;
  }

  .gemini-actions-wrap {
    display: flex;
    gap: 8px;
  }

  .btn-gemini-action {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: linear-gradient(135deg, #4F46E5, #7C3AED);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 6px;
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 600;
    color: #FFFFFF;
    cursor: pointer;
  }

  .btn-gemini-action:hover:not(:disabled) {
    box-shadow: 0 0 12px rgba(99, 102, 241, 0.5);
  }

  .btn-gemini-action-outline {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 6px;
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.85);
    cursor: pointer;
  }

  .gemini-recommendation-box {
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(129, 140, 248, 0.25);
    border-radius: 8px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .recommendation-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
    color: #C7D2FE;
    font-weight: 600;
  }

  .btn-apply-gemini {
    background: #10B981;
    border: none;
    border-radius: 6px;
    padding: 4px 10px;
    font-size: 11px;
    font-weight: 700;
    color: #000000;
    cursor: pointer;
  }

  .gemini-rationale {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.8);
    margin: 0;
    line-height: 1.4;
  }

  .gemini-suggested-pills {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .gemini-suggested-pills .pill {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 4px;
    padding: 2px 8px;
    font-size: 11px;
    font-weight: 600;
  }

  .gemini-review-box {
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    padding: 12px;
    font-size: 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .review-status-line .status-ok {
    color: #10B981;
    font-weight: 700;
  }

  .review-status-line .status-warn {
    color: #F59E0B;
    font-weight: 700;
  }

  .review-summary {
    color: rgba(255, 255, 255, 0.85);
    margin: 0;
  }

  .review-warnings {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .warning-line {
    display: flex;
    align-items: center;
    gap: 6px;
    color: #FBBF24;
    font-size: 11px;
  }

  /* Variables Section */
  .variables-section-card {
    background: rgba(255, 255, 255, 0.02);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    padding: 18px;
  }

  .variables-section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
  }

  .variables-title {
    font-size: 14px;
    font-weight: 700;
    margin: 0 0 2px;
    color: #FFFFFF;
  }

  .variables-subtitle {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.5);
  }

  .btn-auto-balance {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 6px;
    padding: 5px 10px;
    font-size: 11px;
    font-weight: 600;
    color: #FFFFFF;
    cursor: pointer;
  }

  .btn-auto-balance:hover {
    background: rgba(255, 255, 255, 0.12);
  }

  .variables-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }

  @media (max-width: 700px) {
    .variables-grid {
      grid-template-columns: 1fr;
    }
  }

  .variable-card {
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 10px;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .var-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .var-label-group {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: #FFFFFF;
  }

  .icon-gpu { color: #00E5FF; }
  .icon-cpu { color: #10B981; }
  .icon-balance { color: #F59E0B; }
  .icon-savings { color: #818CF8; }

  .var-val-badge {
    display: flex;
    align-items: center;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 6px;
    padding: 2px 6px;
  }

  .var-num-input {
    width: 44px;
    background: transparent;
    border: none;
    color: #FFFFFF;
    font-weight: 700;
    font-size: 13px;
    text-align: right;
    outline: none;
  }

  .pct-sign {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.6);
  }

  .var-slider {
    width: 100%;
  }

  .var-slider.gpu { accent-color: #00E5FF; }
  .var-slider.cpu { accent-color: #10B981; }
  .var-slider.balance { accent-color: #F59E0B; }
  .var-slider.savings { accent-color: #818CF8; }

  .var-presets-row {
    display: flex;
    gap: 6px;
  }

  .var-preset-pill {
    flex: 1;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 4px;
    padding: 3px;
    font-size: 10px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.7);
    cursor: pointer;
  }

  .var-preset-pill.active {
    background: rgba(255, 255, 255, 0.18);
    color: #FFFFFF;
    border-color: rgba(255, 255, 255, 0.3);
  }

  .var-desc {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.5);
    margin: 0;
    line-height: 1.3;
  }

  /* Equation Editor */
  .equation-editor-box {
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .equation-editor-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
  }

  .equation-field-title {
    font-size: 12px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #FFFFFF;
  }

  .equation-sub {
    display: block;
    font-size: 11px;
    color: rgba(255, 255, 255, 0.5);
  }

  .btn-toggle-raw {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 6px;
    padding: 5px 10px;
    font-size: 11px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.85);
    cursor: pointer;
  }

  .equation-preview-strip {
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 6px;
    padding: 10px 14px;
  }

  .equation-preview-strip code {
    font-family: 'JetBrains Mono', Consolas, monospace;
    font-size: 13px;
    color: #00E5FF;
  }

  .equation-tokens-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .tokens-label {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.5);
    font-weight: 600;
  }

  .token-btn {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 4px;
    padding: 3px 8px;
    font-size: 11px;
    font-family: monospace;
    color: #38BDF8;
    cursor: pointer;
  }

  .equation-textarea {
    width: 100%;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 6px;
    padding: 8px 12px;
    color: #00E5FF;
    font-family: monospace;
    font-size: 13px;
    box-sizing: border-box;
  }

  .equation-test-status {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 14px;
    border-radius: 8px;
    font-size: 12px;
  }

  .equation-test-status.success {
    background: rgba(16, 185, 129, 0.08);
    border: 1px solid rgba(16, 185, 129, 0.25);
  }

  .equation-test-status.error {
    background: rgba(239, 68, 68, 0.08);
    border: 1px solid rgba(239, 68, 68, 0.25);
  }

  .test-status-left {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .test-success-msg {
    color: #10B981;
    font-weight: 600;
  }

  .test-error-msg {
    color: #EF4444;
    font-weight: 600;
  }

  .test-status-right {
    display: flex;
    gap: 6px;
    align-items: center;
    color: rgba(255, 255, 255, 0.7);
  }

  .test-score-val {
    color: #FFFFFF;
  }

  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    padding: 18px 24px;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
  }

  .btn-cancel {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    padding: 8px 18px;
    font-size: 13px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.75);
    cursor: pointer;
  }

  .btn-save-primary {
    background: linear-gradient(135deg, #1A00B8, #5E2B4F);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 8px;
    padding: 8px 20px;
    font-size: 13px;
    font-weight: 600;
    color: #FFFFFF;
    cursor: pointer;
  }

  .color-picker-row {
    display: flex;
    gap: 8px;
  }

  .color-dot-btn {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 2px solid transparent;
    cursor: pointer;
  }

  .color-dot-btn.selected {
    border-color: #FFFFFF;
    box-shadow: 0 0 10px rgba(255, 255, 255, 0.5);
  }

  .checkbox-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.85);
  }

  .checkbox-row label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }
`;

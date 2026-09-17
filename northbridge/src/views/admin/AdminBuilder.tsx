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
  saveBuilderFilterConfig,
  resetBuilderFilterConfig,
  testEquation,
  generateEquationFromWeights,
  matchesProductWithFilterConfig,
} from '../../shared/builderFilterConfig';
import { AdminLayout } from './AdminShared';

interface AdminBuilderProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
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

export const AdminBuilder: React.FC<AdminBuilderProps> = ({ navigateTo, authVM }) => {
  const [config, setConfig] = useState<BuilderSidebarConfig>(() => getBuilderFilterConfig());
  const [activeTab, setActiveTab] = useState<EditorTab>('usecases');
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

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

  // Brand Modal State
  const [editingBrand, setEditingBrand] = useState<BrandFilterItem | null>(null);
  const [isBrandModalOpen, setIsBrandModalOpen] = useState(false);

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
    }, 3500);
  };

  const handleSave = () => {
    saveBuilderFilterConfig(config);
    setHasUnsavedChanges(false);
    showToast('Builder filter settings saved successfully!', 'success');
  };

  const handleReset = () => {
    if (window.confirm('Reset all builder buttons, equations, budget slider, and brand names back to defaults?')) {
      const def = resetBuilderFilterConfig();
      setConfig(def);
      setPreviewBudget(def.budgetConfig.defaultBudget);
      setPreviewUseCase(def.useCases[0]?.name || 'Gaming');
      setPreviewBrandFilter('');
      setHasUnsavedChanges(false);
      showToast('Restored settings to default values.', 'info');
    }
  };

  /* USE CASE MODAL & PERCENTAGE VARIABLE ACTIONS */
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
    setEquationTestResult(testEquation(newUc.equation, 75, 80, 48000, 50000));
    setIsUseCaseModalOpen(true);
  };

  const openEditUseCaseModal = (uc: UseCaseConfig) => {
    setEditingUseCase({ ...uc });
    setUseCustomFormula(false);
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
  };

  const insertEquationToken = (token: string) => {
    if (!editingUseCase) return;
    const nextEq = `${editingUseCase.equation} ${token}`.trim();
    handleManualEquationChange(nextEq);
  };

  const saveUseCaseModal = () => {
    if (!editingUseCase || !editingUseCase.name.trim()) {
      alert('Please provide a name for this use case button.');
      return;
    }
    if (equationTestResult.error) {
      alert(`Please fix the equation error before saving: ${equationTestResult.error}`);
      return;
    }

    setConfig((prev) => {
      const exists = prev.useCases.some((u) => u.id === editingUseCase.id);
      const nextList = exists
        ? prev.useCases.map((u) => (u.id === editingUseCase.id ? editingUseCase : u))
        : [...prev.useCases, editingUseCase];
      const next = { ...prev, useCases: nextList };
      saveBuilderFilterConfig(next);
      return next;
    });

    setIsUseCaseModalOpen(false);
    setEditingUseCase(null);
    showToast(`Use Case button "${editingUseCase.name}" saved!`, 'success');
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
        saveBuilderFilterConfig(next);
        return next;
      });
      showToast('Use Case button deleted.', 'info');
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
      saveBuilderFilterConfig(next);
      return next;
    });
    showToast('Updated brand filter status.', 'info');
  };

  const deleteBrandItem = (id: string) => {
    if (window.confirm('Delete this brand filter name?')) {
      setConfig((prev) => {
        const next = {
          ...prev,
          brandNames: prev.brandNames.filter((b) => b.id !== id),
        };
        saveBuilderFilterConfig(next);
        return next;
      });
      showToast('Brand name deleted.', 'info');
    }
  };

  const saveBrandModal = () => {
    if (!editingBrand || !editingBrand.name.trim() || !editingBrand.value.trim()) {
      alert('Please provide both a brand name and a search keyword.');
      return;
    }
    setConfig((prev) => {
      const exists = prev.brandNames.some((b) => b.id === editingBrand.id);
      const nextList = exists
        ? prev.brandNames.map((b) => (b.id === editingBrand.id ? editingBrand : b))
        : [...prev.brandNames, editingBrand];
      const next = { ...prev, brandNames: nextList };
      saveBuilderFilterConfig(next);
      return next;
    });
    setIsBrandModalOpen(false);
    setEditingBrand(null);
    showToast(`Brand "${editingBrand.name}" saved!`, 'success');
  };

  // Preview match counter
  const previewMatchedCount = previewBrandFilter
    ? catalog.filter((p) => matchesProductWithFilterConfig(p, previewBrandFilter, config)).length
    : catalog.length;

  return (
    <AdminLayout
      title="Builder Filter & Sidebar Editor"
      subtitle="Edit use case buttons with custom variable percentages & equations, customize the budget slider, and manage brand filter tags."
      currentPage="admin-builder"
      navigateTo={navigateTo}
      authVM={authVM}
    >
      <div className="admin-builder-container">
        {/* Navigation Bar */}
        <div className="filter-editor-topbar">
          <nav className="filter-nav-tabs">
            <button
              type="button"
              className={`tab-btn ${activeTab === 'usecases' ? 'active' : ''}`}
              onClick={() => setActiveTab('usecases')}
            >
              <span>⚡ Use Case Buttons & Percentages</span>
              <span className="tab-count">{config.useCases.length}</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'budget' ? 'active' : ''}`}
              onClick={() => setActiveTab('budget')}
            >
              <span>💰 Budget Slider</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'brands' ? 'active' : ''}`}
              onClick={() => setActiveTab('brands')}
            >
              <span>🏷️ Brand Names</span>
              <span className="tab-count">{config.brandNames.length}</span>
            </button>
          </nav>

          <div className="topbar-actions">
            {hasUnsavedChanges && (
              <button type="button" className="btn-save-changes" onClick={handleSave}>
                Save Changes
              </button>
            )}
            <button type="button" className="btn-reset-defaults" onClick={handleReset}>
              Reset Defaults
            </button>
            {activeTab === 'usecases' && (
              <button type="button" className="btn-add-primary" onClick={openAddUseCaseModal}>
                + Add Use Case Button
              </button>
            )}
            {activeTab === 'brands' && (
              <button type="button" className="btn-add-primary" onClick={openAddBrandModal}>
                + Add Brand Name
              </button>
            )}
          </div>
        </div>

        {/* Status Toast */}
        {statusMessage && (
          <div className={`status-banner ${statusMessage.type}`}>
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* 2-Column Layout: Left = Editor, Right = Live Preview */}
        <div className="filter-editor-layout">
          {/* LEFT: EDITING TABS */}
          <div className="editor-left-column">
            {/* TAB 1: USE CASES WITH PERCENTAGES & EQUATIONS */}
            {activeTab === 'usecases' && (
              <div className="editor-section-card">
                <div className="card-header-flex">
                  <div>
                    <h3 className="section-title">Use Case Buttons & Weight Percentages</h3>
                    <p className="section-desc">
                      Each button on the builder sidebar prioritizes components based on customized percentage weights
                      for GPU, CPU, bottleneck protection, and budget savings.
                    </p>
                  </div>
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
                            ✕
                          </button>
                        </div>
                      </div>

                      <div className="percentages-summary-row">
                        <div className="summary-pill gpu">
                          <span>GPU:</span>
                          <strong>{Math.round(uc.gpuWeight * 100)}%</strong>
                        </div>
                        <div className="summary-pill cpu">
                          <span>CPU:</span>
                          <strong>{Math.round(uc.cpuWeight * 100)}%</strong>
                        </div>
                        <div className="summary-pill balance">
                          <span>Balance Factor:</span>
                          <strong>{Math.round(uc.balanceFactor * 100)}%</strong>
                        </div>
                        <div className="summary-pill savings">
                          <span>Savings Reward:</span>
                          <strong>{Math.round(uc.budgetBonusWeight * 100)}%</strong>
                        </div>
                      </div>

                      <div className="equation-display-box">
                        <span className="equation-label">Generated Equation:</span>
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
                      Configure the minimum, maximum, step size, and initial default starting value for the PC Builder budget slider.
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
                    <span className="field-hint">Minimum price limit on the slider</span>
                  </div>

                  <div className="form-field">
                    <label>Maximum Budget (₱)</label>
                    <input
                      type="number"
                      step={5000}
                      value={config.budgetConfig.max}
                      onChange={(e) => updateBudgetField('max', Number(e.target.value))}
                    />
                    <span className="field-hint">Upper price limit on the slider</span>
                  </div>

                  <div className="form-field">
                    <label>Default Starting Budget (₱)</label>
                    <input
                      type="number"
                      step={1000}
                      value={config.budgetConfig.defaultBudget}
                      onChange={(e) => updateBudgetField('defaultBudget', Number(e.target.value))}
                    />
                    <span className="field-hint">Initial budget when a user visits the builder</span>
                  </div>

                  <div className="form-field">
                    <label>Step Increment (₱)</label>
                    <input
                      type="number"
                      step={500}
                      value={config.budgetConfig.step}
                      onChange={(e) => updateBudgetField('step', Number(e.target.value))}
                    />
                    <span className="field-hint">Slider drag interval (e.g. ₱1,000)</span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: BRAND NAMES */}
            {activeTab === 'brands' && (
              <div className="editor-section-card">
                <div className="card-header-flex">
                  <div>
                    <h3 className="section-title">Brand Names in Filter</h3>
                    <p className="section-desc">
                      Add and edit brand names that appear as filter chips in the PC Builder. Each brand can have
                      aliases so users find matching parts even if they type sub-brands or acronyms.
                    </p>
                  </div>
                </div>

                <div className="brand-cards-grid">
                  {config.brandNames.map((brand) => (
                    <div key={brand.id} className={`brand-item-card ${brand.enabled ? '' : 'disabled'}`}>
                      <div className="brand-header-row">
                        <div className="brand-chip-preview" style={{ borderColor: brand.color, color: brand.color }}>
                          <span className="chip-dot" style={{ backgroundColor: brand.color }} />
                          <strong>{brand.name}</strong>
                        </div>
                        <div className="brand-actions-row">
                          <button
                            type="button"
                            className={`toggle-pill ${brand.enabled ? 'active' : ''}`}
                            onClick={() => toggleBrandItem(brand.id)}
                          >
                            {brand.enabled ? 'Active' : 'Off'}
                          </button>
                          <button
                            type="button"
                            className="icon-btn edit"
                            onClick={() => openEditBrandModal(brand)}
                            title="Edit"
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            className="icon-btn delete"
                            onClick={() => deleteBrandItem(brand.id)}
                            title="Delete"
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      <div className="brand-meta-info">
                        <div className="meta-line">
                          <span>Keyword:</span>
                          <code>{brand.value}</code>
                        </div>
                        <div className="meta-aliases">
                          <span>Aliases:</span>
                          <div className="alias-pills-wrap">
                            {brand.aliases.length > 0 ? (
                              brand.aliases.map((a) => (
                                <span key={a} className="alias-tag">{a}</span>
                              ))
                            ) : (
                              <span className="none-text">None</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: LIVE BUILDER SIDEBAR PREVIEW */}
          <div className="editor-right-column">
            <div className="preview-sticky-card">
              <div className="preview-header-bar">
                <div className="live-indicator">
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
                        ✕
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
                <h3>{config.useCases.some((u) => u.id === editingUseCase.id) ? 'Edit Use Case Button & Equation' : 'Add Use Case Button'}</h3>
                <button type="button" className="close-btn" onClick={() => setIsUseCaseModalOpen(false)}>✕</button>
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
                      placeholder="e.g. Heavy GPU graphics compute with balanced CPU"
                      onChange={(e) => setEditingUseCase({ ...editingUseCase, description: e.target.value })}
                    />
                  </div>
                </div>

                {/* INTERACTIVE VARIABLE PERCENTAGE CONTROLS */}
                <div className="variables-section-card">
                  <div className="variables-section-header">
                    <div>
                      <h4 className="variables-title">Variable Priority Percentages</h4>
                      <span className="variables-subtitle">
                        Adjust the number or percentage for each variable. The equation updates automatically.
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-auto-balance"
                      onClick={autoBalanceCpuGpu}
                      title="Adjusts CPU to make CPU + GPU equal 100%"
                    >
                      ⚖️ Auto-Balance CPU + GPU to 100%
                    </button>
                  </div>

                  <div className="variables-grid">
                    {/* 1. GPU WEIGHT */}
                    <div className="variable-card">
                      <div className="var-header">
                        <div className="var-label-group">
                          <span className="var-icon">🎮</span>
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
                      <p className="var-desc">Higher weight favors graphics cards for gaming, 3D graphics, and VRAM.</p>
                    </div>

                    {/* 2. CPU WEIGHT */}
                    <div className="variable-card">
                      <div className="var-header">
                        <div className="var-label-group">
                          <span className="var-icon">⚡</span>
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
                      <p className="var-desc">Higher weight favors processors for video editing, compiling, and multitasking.</p>
                    </div>

                    {/* 3. BOTTLENECK PROTECTION (GEOMETRIC MEAN) */}
                    <div className="variable-card">
                      <div className="var-header">
                        <div className="var-label-group">
                          <span className="var-icon">⚖️</span>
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
                      <p className="var-desc">Penalizes pairing an overpowered GPU with a weak CPU via √(CPU × GPU).</p>
                    </div>

                    {/* 4. BUDGET SAVINGS REWARD */}
                    <div className="variable-card">
                      <div className="var-header">
                        <div className="var-label-group">
                          <span className="var-icon">💰</span>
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
                      <p className="var-desc">Awards bonus points for selecting cost-effective parts under budget (ideal for Office).</p>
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
                      {useCustomFormula ? '← Use Percentage Sliders' : '✏️ Switch to Raw Formula Editor'}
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
                      <strong>Sandbox Verification:</strong>
                      {equationTestResult.error ? (
                        <span className="test-error-msg">{equationTestResult.error}</span>
                      ) : (
                        <span className="test-success-msg">Math Verified ✓</span>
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
                <h3>{config.brandNames.some((b) => b.id === editingBrand.id) ? 'Edit Brand Name' : 'Add Brand Name'}</h3>
                <button type="button" className="close-btn" onClick={() => setIsBrandModalOpen(false)}>✕</button>
              </div>

              <div className="modal-body">
                <div className="modal-field">
                  <label>Brand Display Name</label>
                  <input
                    type="text"
                    value={editingBrand.name}
                    placeholder="e.g. NVIDIA or Corsair"
                    onChange={(e) => setEditingBrand({ ...editingBrand, name: e.target.value })}
                  />
                  <span className="field-hint">Visible button text on the filter chip.</span>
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
                  <label>Chip Color</label>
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
                    <span>Active and visible in Builder</span>
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-cancel" onClick={() => setIsBrandModalOpen(false)}>
                  Cancel
                </button>
                <button type="button" className="btn-save-primary" onClick={saveBrandModal}>
                  Save Brand Name
                </button>
              </div>
            </div>
          </div>
        )}

        <style>{adminBuilderStyles}</style>
      </div>
    </AdminLayout>
  );
};

/* Scoped Styles */
const adminBuilderStyles = `
  .admin-builder-container {
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .filter-editor-topbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 16px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 16px;
    padding: 12px 18px;
  }

  .filter-nav-tabs {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .tab-btn {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 16px;
    border-radius: 10px;
    border: 1px solid transparent;
    background: transparent;
    color: rgba(255, 255, 255, 0.7);
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .tab-btn:hover {
    color: #FFFFFF;
    background: rgba(255, 255, 255, 0.06);
  }

  .tab-btn.active {
    background: rgba(255, 255, 255, 0.12);
    border-color: rgba(255, 255, 255, 0.2);
    color: #FFFFFF;
    font-weight: 600;
  }

  .tab-count {
    background: rgba(255, 255, 255, 0.15);
    font-size: 11px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 999px;
  }

  .topbar-actions {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .btn-save-changes {
    background: linear-gradient(135deg, #10B981, #059669);
    border: none;
    color: #FFFFFF;
    font-weight: 600;
    font-size: 13px;
    padding: 8px 16px;
    border-radius: 10px;
    cursor: pointer;
    box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);
  }

  .btn-reset-defaults {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.8);
    font-size: 13px;
    padding: 8px 14px;
    border-radius: 10px;
    cursor: pointer;
  }

  .btn-add-primary {
    background: linear-gradient(135deg, #2563EB, #7C3AED);
    border: none;
    color: #FFFFFF;
    font-weight: 600;
    font-size: 13px;
    padding: 8px 16px;
    border-radius: 10px;
    cursor: pointer;
    box-shadow: 0 4px 14px rgba(37, 99, 235, 0.35);
  }

  .status-banner {
    padding: 12px 18px;
    border-radius: 12px;
    font-size: 13px;
    font-weight: 500;
  }

  .status-banner.success {
    background: rgba(16, 185, 129, 0.15);
    border: 1px solid rgba(16, 185, 129, 0.3);
    color: #34D399;
  }

  .status-banner.info {
    background: rgba(59, 130, 246, 0.15);
    border: 1px solid rgba(59, 130, 246, 0.3);
    color: #60A5FA;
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
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 18px;
    padding: 24px;
  }

  .card-header-flex {
    margin-bottom: 20px;
  }

  .section-title {
    font-size: 18px;
    font-weight: 700;
    margin: 0 0 6px;
    color: #FFFFFF;
  }

  .section-desc {
    font-size: 13px;
    color: rgba(255, 255, 255, 0.6);
    margin: 0;
    line-height: 1.5;
  }

  /* Use Cases Cards */
  .usecase-cards-list {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .usecase-card {
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.09);
    border-radius: 14px;
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .usecase-card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .usecase-badge-title {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .usecase-pill {
    background: linear-gradient(135deg, #1200B7, #5E2B4F);
    color: #FFFFFF;
    font-weight: 700;
    font-size: 13px;
    padding: 5px 12px;
    border-radius: 8px;
  }

  .usecase-desc {
    font-size: 13px;
    color: rgba(255, 255, 255, 0.65);
  }

  .usecase-card-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .btn-edit-action {
    background: rgba(59, 130, 246, 0.15);
    border: 1px solid rgba(59, 130, 246, 0.3);
    color: #60A5FA;
    font-size: 12px;
    font-weight: 600;
    padding: 6px 12px;
    border-radius: 8px;
    cursor: pointer;
  }

  .btn-delete-action {
    background: rgba(239, 68, 68, 0.15);
    border: 1px solid rgba(239, 68, 68, 0.3);
    color: #F87171;
    font-size: 12px;
    padding: 6px 10px;
    border-radius: 8px;
    cursor: pointer;
  }

  .percentages-summary-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .summary-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 11px;
    border: 1px solid;
  }

  .summary-pill.gpu {
    border-color: rgba(16, 185, 129, 0.3);
    background: rgba(16, 185, 129, 0.1);
    color: #34D399;
  }

  .summary-pill.cpu {
    border-color: rgba(59, 130, 246, 0.3);
    background: rgba(59, 130, 246, 0.1);
    color: #60A5FA;
  }

  .summary-pill.balance {
    border-color: rgba(139, 92, 246, 0.3);
    background: rgba(139, 92, 246, 0.1);
    color: #A78BFA;
  }

  .summary-pill.savings {
    border-color: rgba(245, 158, 11, 0.3);
    background: rgba(245, 158, 11, 0.1);
    color: #FBBF24;
  }

  .equation-display-box {
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 8px;
    padding: 8px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .equation-label {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.45);
    text-transform: uppercase;
    font-weight: 700;
  }

  .equation-code {
    font-family: monospace;
    color: #34D399;
    font-size: 12px;
  }

  /* Budget Form */
  .budget-form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 20px;
  }

  .form-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .form-field label {
    font-size: 13px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.85);
  }

  .form-field input {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    padding: 10px 12px;
    color: #FFFFFF;
    font-size: 14px;
  }

  .field-hint {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.45);
  }

  /* Brand Cards */
  .brand-cards-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 14px;
  }

  .brand-item-card {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.09);
    border-radius: 12px;
    padding: 14px;
  }

  .brand-item-card.disabled {
    opacity: 0.55;
  }

  .brand-header-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
  }

  .brand-chip-preview {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid;
    padding: 4px 10px;
    border-radius: 8px;
    font-size: 13px;
    background: rgba(255, 255, 255, 0.04);
  }

  .brand-actions-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .toggle-pill {
    border: none;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 600;
    padding: 3px 8px;
    cursor: pointer;
    background: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.6);
  }

  .toggle-pill.active {
    background: rgba(16, 185, 129, 0.2);
    color: #34D399;
  }

  .icon-btn {
    background: transparent;
    border: none;
    color: rgba(255, 255, 255, 0.5);
    padding: 4px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 12px;
  }

  .icon-btn:hover.edit {
    color: #60A5FA;
  }

  .icon-btn:hover.delete {
    color: #F87171;
  }

  .brand-meta-info {
    display: flex;
    flex-direction: column;
    gap: 5px;
    font-size: 12px;
  }

  .meta-line {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .meta-line span,
  .meta-aliases span {
    color: rgba(255, 255, 255, 0.45);
  }

  .meta-line code {
    background: rgba(255, 255, 255, 0.08);
    padding: 2px 6px;
    border-radius: 4px;
    color: #E2E8F0;
  }

  .alias-pills-wrap {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 4px;
  }

  .alias-tag {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.75);
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 10px;
  }

  .none-text {
    color: rgba(255, 255, 255, 0.3);
    font-style: italic;
  }

  /* Live Preview Sidebar Mock */
  .preview-sticky-card {
    position: sticky;
    top: 24px;
    background: #0d081a;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 18px;
    overflow: hidden;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
  }

  .preview-header-bar {
    background: rgba(255, 255, 255, 0.04);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    padding: 12px 16px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .live-indicator {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
  }

  .pulse-indicator {
    width: 8px;
    height: 8px;
    background: #10B981;
    border-radius: 50%;
    box-shadow: 0 0 8px #10B981;
  }

  .live-label {
    background: rgba(255, 255, 255, 0.1);
    font-size: 10px;
    text-transform: uppercase;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: 4px;
    color: rgba(255, 255, 255, 0.7);
  }

  .preview-content-box {
    padding: 18px;
  }

  .builder-sidebar-mock {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .mock-sidebar-title {
    font-size: 15px;
    font-weight: 700;
    margin: 0 0 4px;
  }

  .mock-label {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: rgba(255, 255, 255, 0.5);
    font-weight: 700;
  }

  .mock-budget-display {
    font-size: 20px;
    font-weight: 800;
    color: #FFFFFF;
    margin: -4px 0 2px;
  }

  .mock-range-slider {
    width: 100%;
    accent-color: #2563EB;
    cursor: pointer;
  }

  .mock-budget-bounds {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    color: rgba(255, 255, 255, 0.4);
    margin-top: -4px;
  }

  .mock-usecase-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }

  .mock-usecase-btn {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.7);
    padding: 6px;
    border-radius: 8px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .mock-usecase-btn.active {
    background: linear-gradient(135deg, #1200B7, #5E2B4F);
    border-color: rgba(255, 255, 255, 0.3);
    color: #FFFFFF;
  }

  .mock-brand-chips-wrap {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .mock-brand-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 8px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 600;
    border: 1px solid;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .dot, .chip-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  .mock-input-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }

  .mock-brand-input {
    width: 100%;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 8px;
    padding: 8px 10px;
    color: #FFFFFF;
    font-size: 12px;
    box-sizing: border-box;
  }

  .mock-clear-btn {
    position: absolute;
    right: 8px;
    background: transparent;
    border: none;
    color: rgba(255, 255, 255, 0.5);
    cursor: pointer;
    font-size: 10px;
  }

  .mock-match-box {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: rgba(255, 255, 255, 0.03);
    padding: 6px 10px;
    border-radius: 6px;
    font-size: 11px;
  }

  .mock-match-box span {
    color: rgba(255, 255, 255, 0.5);
  }

  .mock-match-box strong {
    color: #34D399;
  }

  .mock-generate-btn {
    background: linear-gradient(135deg, #1200B7, #5E2B4F);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 8px;
    color: #FFFFFF;
    font-weight: 700;
    font-size: 12px;
    padding: 9px;
    cursor: pointer;
    margin-top: 4px;
  }

  /* Modals */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.75);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 20px;
  }

  .modal-container {
    background: #120A21;
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 18px;
    width: 100%;
    max-width: 480px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
  }

  .modal-container.large {
    max-width: 720px;
    max-height: 90vh;
    overflow-y: auto;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 18px 24px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }

  .modal-header h3 {
    font-size: 17px;
    font-weight: 700;
    margin: 0;
  }

  .close-btn {
    background: transparent;
    border: none;
    color: rgba(255, 255, 255, 0.5);
    cursor: pointer;
    font-size: 16px;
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
    font-size: 12px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.85);
  }

  .modal-field input {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    padding: 9px 12px;
    color: #FFFFFF;
    font-size: 13px;
  }

  /* VARIABLES PERCENTAGE SECTION */
  .variables-section-card {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 14px;
    padding: 18px;
  }

  .variables-section-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    margin-bottom: 16px;
    flex-wrap: wrap;
  }

  .variables-title {
    font-size: 15px;
    font-weight: 700;
    margin: 0 0 4px;
    color: #FFFFFF;
  }

  .variables-subtitle {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.55);
  }

  .btn-auto-balance {
    background: rgba(59, 130, 246, 0.15);
    border: 1px solid rgba(59, 130, 246, 0.35);
    color: #93C5FD;
    font-size: 11px;
    font-weight: 600;
    padding: 5px 10px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .btn-auto-balance:hover {
    background: rgba(59, 130, 246, 0.25);
    color: #FFFFFF;
  }

  .variables-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 16px;
  }

  .variable-card {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .var-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .var-label-group {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }

  .var-icon {
    font-size: 14px;
  }

  .var-val-badge {
    display: flex;
    align-items: center;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 6px;
    padding: 2px 6px;
  }

  .var-num-input {
    width: 36px;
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
    margin-left: 2px;
  }

  .var-slider {
    width: 100%;
    cursor: pointer;
  }

  .var-slider.gpu { accent-color: #10B981; }
  .var-slider.cpu { accent-color: #3B82F6; }
  .var-slider.balance { accent-color: #8B5CF6; }
  .var-slider.savings { accent-color: #F59E0B; }

  .var-presets-row {
    display: flex;
    gap: 6px;
  }

  .var-preset-pill {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.65);
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
  }

  .var-preset-pill:hover,
  .var-preset-pill.active {
    background: rgba(255, 255, 255, 0.15);
    color: #FFFFFF;
  }

  .var-desc {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.45);
    margin: 2px 0 0;
    line-height: 1.4;
  }

  /* Equation Section */
  .equation-editor-box {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .equation-editor-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .equation-field-title {
    font-size: 13px;
    font-weight: 700;
    color: #FFFFFF;
    display: block;
  }

  .equation-sub {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.5);
  }

  .btn-toggle-raw {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.15);
    color: #E2E8F0;
    font-size: 11px;
    padding: 4px 10px;
    border-radius: 6px;
    cursor: pointer;
  }

  .equation-preview-strip {
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 8px;
    padding: 10px 14px;
    font-family: monospace;
    color: #34D399;
    font-size: 13px;
    word-break: break-all;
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
  }

  .token-btn {
    background: rgba(37, 99, 235, 0.18);
    border: 1px solid rgba(37, 99, 235, 0.35);
    color: #93C5FD;
    padding: 3px 8px;
    border-radius: 6px;
    font-size: 11px;
    font-family: monospace;
    font-weight: 600;
    cursor: pointer;
  }

  .equation-textarea {
    width: 100%;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 8px;
    padding: 10px 12px;
    color: #34D399;
    font-family: monospace;
    font-size: 13px;
    box-sizing: border-box;
    resize: vertical;
  }

  .equation-test-status {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 14px;
    border-radius: 8px;
    font-size: 12px;
    flex-wrap: wrap;
    gap: 8px;
  }

  .equation-test-status.success {
    background: rgba(16, 185, 129, 0.12);
    border: 1px solid rgba(16, 185, 129, 0.25);
    color: #34D399;
  }

  .equation-test-status.error {
    background: rgba(239, 68, 68, 0.12);
    border: 1px solid rgba(239, 68, 68, 0.25);
    color: #F87171;
  }

  .test-status-left {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .test-status-right {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .test-score-val {
    color: #FFFFFF;
    font-size: 13px;
  }

  .color-picker-row {
    display: flex;
    flex-wrap: wrap;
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
    box-shadow: 0 0 10px rgba(255, 255, 255, 0.6);
  }

  .checkbox-row label {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.85);
    cursor: pointer;
  }

  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    padding: 16px 24px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }

  .btn-cancel {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: #FFFFFF;
    padding: 8px 16px;
    border-radius: 8px;
    font-size: 13px;
    cursor: pointer;
  }

  .btn-save-primary {
    background: linear-gradient(135deg, #2563EB, #7C3AED);
    border: none;
    color: #FFFFFF;
    padding: 8px 18px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
`;

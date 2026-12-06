import React, { useState, useEffect, useMemo } from 'react';
import type { useBuilderViewModel } from '../viewmodels/useBuilderViewModel';
import type { Product, Category } from '../models/ProductModel';
import { PART_CATEGORIES } from '../models/ProductModel';
import { fetchCatalog } from '../shared/catalog';
import { backtrackSearch, fetchPortsForDomains, pairCompatible, pruneDomains, solveHybridBuild, getCompatibleAlternatives, type Assignment, type Domains } from '../shared/constraintSolver';
import { hasIntegratedGraphics, type PortsByPart } from '../shared/compatibility';
import { estimatePerformanceScore } from '../shared/performanceScore';
import { explainComponentChoice, explainAlternativeTradeoff, explainFullBuild, type BuilderExplanationResponse } from '../lib/geminiService';
import { getAiActionButtonState } from '../lib/aiCacheStorage';
import {
  getBuilderFilterConfig,
  fetchBuilderFilterConfigFromSupabase,
  subscribeToBuilderFilterConfig,
  matchesProductWithFilterConfig,
  evaluateUseCaseEquation,
  type BuilderSidebarConfig,
} from '../shared/builderFilterConfig';
import bgImage from '../assets/main bg.png';
import type { useAuthViewModel } from '../viewmodels/useAuthViewModel';
import type { PageId } from '../models/NavigationModel';
import { ReceiptCompletionModal } from './components/ReceiptCompletionModal';
import { UploadBuildCompletionModal } from './components/UploadBuildCompletionModal';
import type { useSavedItemsViewModel } from '../viewmodels/useSavedItemsViewModel';
import { SaveBuildConfirmationModal } from './components/SaveBuildConfirmationModal';
import { BuilderWattageCard } from './components/BuilderWattageCard';
import { formatPeso } from '../lib/formatters';

interface BuilderViewProps {
  builderVM: ReturnType<typeof useBuilderViewModel>;
  authVM?: ReturnType<typeof useAuthViewModel>;
  navigateTo?: (page: PageId) => void;
  savedItemsVM?: ReturnType<typeof useSavedItemsViewModel>;
}

const CATEGORIES: Category[] = [...PART_CATEGORIES];

// Real pcpart_specs has no single pre-formatted display line (unlike the old
// mock data's "spec" string) - synthesize one from the first couple of real
// spec entries, e.g. "Cores: 6 · Socket: AM5". Only feeds this card's
// subtitle text, doesn't affect any compatibility logic.
// comment ng malupet
function specLineFrom(specs: Record<string, string>): string {
  return Object.entries(specs).slice(0, 2).map(([label, value]) => `${label}: ${value}`).join(' · ');
}

// Small image box shown beside the chosen part's name and on alternative
// cards. Uses product.imageUrl (same field ProductsView uses). Falls back to
// a placeholder icon when there's no image or it fails to load.
const PartThumb: React.FC<{ product: Product; className?: string }> = ({ product, className }) => {
  const url = product.imageUrl || null;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  return (
    <div className={`part-thumb ${className ?? ''}`.trim()}>
      {url && !failed ? (
        <img
          src={url}
          alt={product.name}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </svg>
      )}
    </div>
  );
};

interface SlotState {
  chosen: Product | null;
  alternatives: Product[];
  source: 'ai' | 'manual' | null;
}

const emptySlots = () =>
  Object.fromEntries(CATEGORIES.map((c) => [c, { chosen: null, alternatives: [], source: null }])) as unknown as Record<Category, SlotState>;

const emptyText = () =>
  Object.fromEntries(CATEGORIES.map((c) => [c, ''])) as Record<Category, string>;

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

export function matchesBrandOrName(p: Product, filterTerm: string): boolean {
  return matchesProductWithFilterConfig(p, filterTerm);
}

const productLabel = (p: Product) => cleanPartName(p.name, p.brand);

const textFromSlots = (s: Record<Category, SlotState>): Record<Category, string> =>
  Object.fromEntries(CATEGORIES.map((c) => [c, s[c].chosen ? productLabel(s[c].chosen as Product) : ''])) as Record<Category, string>;

export const BuilderView: React.FC<BuilderViewProps> = ({ builderVM, authVM, navigateTo, savedItemsVM }) => {
  const [filterConfig, setFilterConfig] = useState<BuilderSidebarConfig>(() => getBuilderFilterConfig());
  const [budget, setBudget] = useState(filterConfig.budgetConfig.defaultBudget);
  const [useCase, setUseCase] = useState<string>(() => filterConfig.useCases[0]?.name || 'Gaming');
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [brandFilter, setBrandFilter] = useState('');

  useEffect(() => {
    fetchBuilderFilterConfigFromSupabase().catch(() => {});
    return subscribeToBuilderFilterConfig((newConfig) => {
      setFilterConfig(newConfig);
    });
  }, []);
  const [slots, setSlots] = useState<Record<Category, SlotState>>(emptySlots());
  const [isCompletionModalOpen, setIsCompletionModalOpen] = useState(false);
  const [completionModalTab, setCompletionModalTab] = useState<'receipt' | 'upload'>('receipt');
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [partInputText, setPartInputText] = useState<Record<Category, string>>(emptyText());
  const [openSuggestFor, setOpenSuggestFor] = useState<Category | null>(null);
  const [openExplain, setOpenExplain] = useState<Record<string, boolean>>({});
  const [openAlts, setOpenAlts] = useState<Record<string, boolean>>({});
  const [openAltExplain, setOpenAltExplain] = useState<Record<string, boolean>>({});
  const [explanations, setExplanations] = useState<Record<string, string>>({});
  const [explaining, setExplaining] = useState<Record<string, boolean>>({});
  const [altExplanations, setAltExplanations] = useState<Record<string, string>>({});
  const [altExplaining, setAltExplaining] = useState<Record<string, boolean>>({});
  const [fullBuildAi, setFullBuildAi] = useState<BuilderExplanationResponse | null>(null);
  const [fullBuildAiLoading, setFullBuildAiLoading] = useState(false);
  const [showBuildAiAuth, setShowBuildAiAuth] = useState(false);
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [portsByPart, setPortsByPart] = useState<PortsByPart | null>(null);
  const [fixSuggestions, setFixSuggestions] = useState<Partial<Record<Category, Product>>>({});

  useEffect(() => {
    let cancelled = false;
    setCatalogLoading(true);
    fetchCatalog({ categories: CATEGORIES }).then(async ({ data, error }) => {
      if (cancelled) return;
      if (error) {
        console.error('[BuilderView] failed to load catalog:', error);
        setCatalogLoading(false);
        return;
      }
      const products = data ?? [];
      setCatalog(products);
      const domains: Domains = Object.fromEntries(
        CATEGORIES.map((cat) => [cat, products.filter((p) => p.category === cat)])
      );
      const ports = await fetchPortsForDomains(domains);
      if (cancelled) return;
      setPortsByPart(ports);
      setCatalogLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedUseCase = filterConfig.useCases.find(
    (u) => u.name.toLowerCase() === useCase.toLowerCase()
  ) || filterConfig.useCases[0];

  const isOfficeOrGpuLess = Boolean(
    selectedUseCase && (
      selectedUseCase.id === 'uc-office' ||
      selectedUseCase.name.toLowerCase() === 'office' ||
      selectedUseCase.gpuWeight === 0
    )
  );

  const productsOf = (cat: Category) => catalog.filter((p) => p.category === cat);

  // Everything currently chosen in another category, for live forward-
  // checking - "which candidates in `cat` are still consistent with what's
  // already picked everywhere else."
  const chosenOthers = (excludeCat: Category): Product[] =>
    CATEGORIES.filter((c) => c !== excludeCat)
      .map((c) => slots[c].chosen)
      .filter((p): p is Product => p !== null);

  const availableProductsOf = (cat: Category): Product[] => {
    let base = productsOf(cat);
    if (cat === 'CPU' && (!slots.GPU.chosen || isOfficeOrGpuLess)) {
      const igpuPool = base.filter(hasIntegratedGraphics);
      if (igpuPool.length > 0) base = igpuPool;
    }
    if (!portsByPart) return base;
    const others = chosenOthers(cat);
    if (others.length === 0) return base;
    return base.filter((candidate) => others.every((other) => pairCompatible(portsByPart, candidate, other)));
  };

  // CBS Alternative Recommendations:
  // Dynamically computes 100% compatible alternatives across all slots whenever
  // components are selected, swapped, or adjusted.
  const computedAlternatives = useMemo<Record<Category, Product[]>>(() => {
    const currentBuild = Object.fromEntries(
      CATEGORIES.map((c) => [c, slots[c].chosen])
    ) as Record<Category, Product | null>;

    const res: Partial<Record<Category, Product[]>> = {};
    for (const cat of CATEGORIES) {
      const chosen = slots[cat].chosen;
      if (!chosen) {
        res[cat] = [];
      } else {
        res[cat] = getCompatibleAlternatives(
          cat,
          chosen,
          currentBuild,
          catalog,
          portsByPart,
          {
            brandFilter,
            isOfficeOrGpuLess,
            limit: 3,
            matchesBrand: matchesBrandOrName,
          }
        );
      }
    }
    return res as Record<Category, Product[]>;
  }, [slots, catalog, portsByPart, brandFilter, isOfficeOrGpuLess]);

  const slotsWithAlternatives = useMemo<Record<Category, SlotState>>(() => {
    return Object.fromEntries(
      CATEGORIES.map((cat) => [
        cat,
        {
          ...slots[cat],
          alternatives: computedAlternatives[cat] ?? [],
        },
      ])
    ) as Record<Category, SlotState>;
  }, [slots, computedAlternatives]);

  // Single place that pushes a local pick into useBuilderViewModel's
  // selectedParts, so the consolidated compatibility checker there always
  // sees whatever is actually shown in this view - regardless of whether it
  // got there via manual entry, Generate Build, or swapping to an
  // alternative (previously only manual entry synced at all). Now a
  // straight passthrough since catalog entries already are CatalogProduct.
  const syncToBuilder = (cat: Category, product: Product | null) => {
    if (!product) {
      builderVM.removePart(cat);
      return;
    }
    builderVM.selectPart(cat, product);
  };

  // Sync in any parts that were loaded into builderVM (e.g. from Community Builds or Profile)
  useEffect(() => {
    if (catalogLoading) return;
    const hasIncomingParts = CATEGORIES.some((c) => Boolean(builderVM.selectedParts[c]));
    if (!hasIncomingParts) return;

    // Only populate if current slots are empty to avoid overwriting live user selections
    const hasExistingPicks = CATEGORIES.some((c) => Boolean(slots[c].chosen));
    if (hasExistingPicks) return;

    const nextSlots = emptySlots();
    for (const cat of CATEGORIES) {
      const part = builderVM.selectedParts[cat];
      if (part) {
        const catalogMatch = catalog.find(
          (p) => p.id === part.id || p.name.toLowerCase() === part.name.toLowerCase()
        );
        const chosen = catalogMatch || part;
        nextSlots[cat] = {
          chosen,
          alternatives: [],
          source: 'manual',
        };
      }
    }
    setSlots(nextSlots);
    setPartInputText(textFromSlots(nextSlots));
  }, [catalogLoading, builderVM.selectedParts]);

  // Real auto-build: CSP search over every category at once, rather than
  // the old per-category price-proximity-to-target-share heuristic (which
  // had no idea whether the parts it picked were even compatible). Domains
  // are arc-consistency-pruned first (dropping candidates with zero
  // compatible partner elsewhere), then backtrackSearch maximizes the
  // use-case-weighted performance score.
  const handleGenerate = () => {
    if (!portsByPart) return;

    // Seamless automatic anchoring:
    // Any component already chosen is seamlessly anchored so the CBS solver
    // completes the build around it and other chosen parts.
    // If all 8 slots are already filled and were AI-generated (no manual user picks),
    // allow a fresh re-roll across all slots.
    const allFilled = CATEGORIES.every((c) => slots[c].chosen !== null);
    const hasManualPicks = CATEGORIES.some((c) => slots[c].chosen && slots[c].source === 'manual');

    const anchors: Partial<Record<Category, Product>> = {};
    for (const cat of CATEGORIES) {
      if (!slots[cat].chosen) continue;
      if (allFilled && !hasManualPicks) continue;
      if (!allFilled || slots[cat].source === 'manual') {
        anchors[cat] = slots[cat].chosen as Product;
      }
    }
    const lockedCount = Object.keys(anchors).length;

    const domains: Domains = Object.fromEntries(
      CATEGORIES.map((cat) => {
        let pool = productsOf(cat);
        if (brandFilter.trim()) {
          const filtered = pool.filter((p) => matchesBrandOrName(p, brandFilter));
          // Apply brand filter if this category contains matching candidates;
          // otherwise keep normal pool so peripheral slots (Case, RAM, Storage, etc.) aren't emptied out
          if (filtered.length > 0) pool = filtered;
        }
        return [cat, pool];
      })
    );

    const selectedUseCase = filterConfig.useCases.find(
      (u) => u.name.toLowerCase() === useCase.toLowerCase()
    ) || filterConfig.useCases[0];

    const isOfficeOrGpuLess =
      selectedUseCase.id === 'uc-office' ||
      selectedUseCase.name.toLowerCase() === 'office' ||
      selectedUseCase.gpuWeight === 0;

    // For Office / 0% GPU builds:
    // 1. Require CPU to have integrated graphics (iGPU) so system can display video without discrete GPU
    // 2. Bypass discrete GPU search (0% budget to GPU) unless the user explicitly locked a GPU
    if (isOfficeOrGpuLess) {
      const igpuCpus = (domains['CPU'] ?? []).filter(hasIntegratedGraphics);
      if (igpuCpus.length > 0) {
        domains['CPU'] = igpuCpus;
      }
      if (!anchors['GPU']) {
        domains['GPU'] = [];
      }
    }

    const objective = (assignment: Assignment) => {
      if (selectedUseCase) {
        return evaluateUseCaseEquation(selectedUseCase, assignment, budget);
      }
      const cpuScore = assignment.CPU?.benchmarkScore ?? 25;
      const gpuScore = assignment.GPU?.benchmarkScore ?? (isOfficeOrGpuLess ? 0 : 20);
      return estimatePerformanceScore(cpuScore, gpuScore);
    };

    let result;
    let pruned: Domains;

    if (lockedCount > 0) {
      // [CSP Stage 1: AC-3 Arc Consistency with Anchors]
      // Propagates constraints from user-pinned components to prune all open category domains
      pruned = pruneDomains(domains, portsByPart, anchors);

      // [CSP Stage 2 & 3: MRV Heuristic + Backtracking Search]
      // Searches over unanchored variables ordered by MRV (smallest domain first)
      result = solveHybridBuild(domains, portsByPart, anchors, { budget, objective, variety: true });
    } else {
      // [CSP Stage 1: AC-3 Arc-Consistency Domain Pruning]
      // Shrinks global search space by removing candidates with zero compatible partners
      pruned = pruneDomains(domains, portsByPart);

      // [CSP Stage 2 & 3: MRV Variable Ordering + Backtracking Search with Branch-and-Bound]
      result = backtrackSearch(pruned, portsByPart, { budget, objective, variety: true });
      if (!result.assignment) {
        // Fallback: relax budget constraint so a compatible baseline is found to alert the user
        result = backtrackSearch(pruned, portsByPart, { objective, variety: true });
      }
    }

    const next = { ...slots };
    CATEGORIES.forEach((cat) => {
      // Keep anchored component completely untouched
      if (anchors[cat]) {
        return;
      }
      if (cat === 'GPU' && isOfficeOrGpuLess && !anchors['GPU']) {
        next['GPU'] = { chosen: null, alternatives: [], source: 'ai' };
        syncToBuilder('GPU', null);
        return;
      }
      const chosen = result.assignment?.[cat] ?? null;
      next[cat] = { chosen, alternatives: [], source: 'ai' };
      syncToBuilder(cat, chosen);
    });
    setSlots(next);
    setPartInputText(textFromSlots(next));

    // Preserve explanations for anchored parts, clear for new AI suggestions
    setExplanations((prev) => {
      const kept: Record<string, string> = {};
      for (const cat of Object.keys(anchors)) {
        if (prev[cat]) kept[cat] = prev[cat];
      }
      return kept;
    });
    setOpenExplain({});
    setAltExplanations({});
    setOpenAltExplain({});
    setFullBuildAi(null);
  };

  const handleClear = () => {
    setSlots(emptySlots());
    setPartInputText(emptyText());
    setOpenAltExplain({});
    setOpenExplain({});
    setExplanations({});
    setAltExplanations({});
    setOpenSuggestFor(null);
    setFullBuildAi(null);
    setShowBuildAiAuth(false);
    builderVM.clearBuild();
  };

  const requireAuth = (action: () => void) => {
  if (!authVM?.isLoggedIn) {
    setShowLoginPrompt(true);
    return;
  }
  setShowLoginPrompt(false);
  action();
  };

  const handleManualPick = (cat: Category, productId: string) => {
    setExplanations((prev) => {
      const next = { ...prev };
      delete next[cat];
      return next;
    });
    setOpenExplain((prev) => ({ ...prev, [cat]: false }));
    setFullBuildAi(null);
    if (!productId) {
      setSlots((prev) => ({ ...prev, [cat]: { chosen: null, alternatives: [], source: null } }));
      setPartInputText((prev) => ({ ...prev, [cat]: '' }));
      syncToBuilder(cat, null);
      return;
    }
    const product = catalog.find((p) => p.id === productId);
    if (!product) return;
    setSlots((prev) => ({ ...prev, [cat]: { chosen: product, alternatives: [], source: 'manual' } }));
    setPartInputText((prev) => ({ ...prev, [cat]: productLabel(product) }));
    syncToBuilder(cat, product);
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
    const available = availableProductsOf(cat);
    if (!value) return available;
    return available.filter((p) => productLabel(p).toLowerCase().includes(value));
  };

  const handleSuggestionPick = (cat: Category, product: Product) => {
    handleManualPick(cat, product.id);
    setOpenSuggestFor(null);
  };

  const handleUseAlternative = (cat: Category, alt: Product) => {
    setExplanations((prev) => {
      const next = { ...prev };
      delete next[cat];
      return next;
    });
    setOpenExplain((prev) => ({ ...prev, [cat]: false }));
    setFullBuildAi(null);
    const newSlots = { ...slots, [cat]: { chosen: alt, alternatives: [], source: 'manual' as const } };
    setSlots(newSlots);
    setPartInputText((prev) => ({ ...prev, [cat]: productLabel(alt) }));
    syncToBuilder(cat, alt);
  };

  const filledSlots = CATEGORIES.filter((c) => slots[c].chosen);
  const selectedPartsForWattage = useMemo(
    () =>
      Object.fromEntries(
        CATEGORIES.map((c) => [c, slots[c].chosen])
      ) as Record<Category, Product | null>,
    [slots]
  );
  const totalPrice = filledSlots.reduce((sum, c) => sum + (slots[c].chosen?.price ?? 0), 0);
  const overBudget = totalPrice > budget;

  const compatibilityIssues = builderVM.compatibilities;

  // When something's incompatible, ask the CSP solver (scoped to one
  // category at a time, others held fixed) whether a same-slot swap would
  // resolve it. Only categories whose current pick actually falls outside
  // its own live-pruned domain get a suggestion.
  useEffect(() => {
    if (compatibilityIssues.length === 0 || !portsByPart) {
      setFixSuggestions({});
      return;
    }
    let cancelled = false;
    (async () => {
      const next: Partial<Record<Category, Product>> = {};
      for (const cat of CATEGORIES) {
        const chosen = slots[cat].chosen;
        if (!chosen) continue;
        const stillValid = availableProductsOf(cat).some((p) => p.id === chosen.id);
        if (stillValid) continue;
        const fix = await builderVM.suggestFix(cat, productsOf(cat));
        if (cancelled) return;
        if (fix && fix.id !== chosen.id) next[cat] = fix;
      }
      if (!cancelled) setFixSuggestions(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [compatibilityIssues, slots, portsByPart]);

  const handleApplyFix = (cat: Category) => {
    const fix = fixSuggestions[cat];
    if (fix) handleManualPick(cat, fix.id);
  };

  const confidenceScore = filledSlots.length
    ? Math.max(8, Math.min(100, 100 - compatibilityIssues.length * 18 - (overBudget ? 20 : 0)))
    : null;
  const confidenceLabel =
    confidenceScore === null ? '' : confidenceScore >= 90 ? 'Excellent match' : confidenceScore >= 75 ? 'Good balance' : confidenceScore >= 55 ? 'Workable, with caveats' : 'Needs attention';

  const allFilled = CATEGORIES.every((c) => slots[c].chosen !== null);
  const hasManualPicks = CATEGORIES.some((c) => slots[c].chosen && slots[c].source === 'manual');
  const activeAnchoredCats = CATEGORIES.filter((c) => {
    if (!slots[c].chosen) return false;
    if (allFilled && !hasManualPicks) return false;
    return !allFilled || slots[c].source === 'manual';
  });
  const lockedCount = activeAnchoredCats.length;


  const toggleExplain = async (cat: Category) => {
    const isOpening = !openExplain[cat];
    setOpenExplain((p) => ({ ...p, [cat]: isOpening }));

    if (!authVM?.isLoggedIn) {
      return;
    }

    const chosen = slots[cat].chosen;
    if (isOpening && chosen) {
      const existing = explanations[cat] || (!fullBuildAi?.isFallback ? fullBuildAi?.componentExplanations?.[cat] : undefined);
      if (existing) {
        if (!explanations[cat]) {
          setExplanations((p) => ({ ...p, [cat]: existing }));
        }
        return;
      }

      setExplaining((p) => ({ ...p, [cat]: true }));
      try {
        const text = await explainComponentChoice({
          category: cat,
          part: chosen,
          useCase,
          budget,
          tier: overBudget ? 'Over-budget' : undefined,
        });
        setExplanations((p) => ({ ...p, [cat]: text }));
      } catch (err) {
        console.error('[BuilderView] Component explanation error:', err);
      } finally {
        setExplaining((p) => ({ ...p, [cat]: false }));
      }
    }
  };

  const toggleAlts = (cat: string) => setOpenAlts((p) => ({ ...p, [cat]: !p[cat] }));

  const toggleAltExplain = async (key: string, cat: Category, alt: Product) => {
    const isOpening = !openAltExplain[key];
    setOpenAltExplain((p) => ({ ...p, [key]: isOpening }));

    if (!authVM?.isLoggedIn) {
      return;
    }

    const chosen = slots[cat].chosen;
    if (isOpening && chosen && !altExplanations[key]) {
      setAltExplaining((p) => ({ ...p, [key]: true }));
      try {
        const text = await explainAlternativeTradeoff({
          category: cat,
          chosenPart: chosen,
          altPart: alt,
          useCase,
        });
        setAltExplanations((p) => ({ ...p, [key]: text }));
      } catch (err) {
        console.error('[BuilderView] Alternative explanation error:', err);
      } finally {
        setAltExplaining((p) => ({ ...p, [key]: false }));
      }
    }
  };

  const handleExplainFullBuild = async () => {
    if (!authVM?.isLoggedIn) {
      setShowBuildAiAuth(true);
      return;
    }
    setShowBuildAiAuth(false);
    const activeComponents: Record<string, Product | null> = {};
    for (const cat of CATEGORIES) {
      if (slots[cat].chosen) {
        activeComponents[cat] = slots[cat].chosen;
      }
    }
    if (Object.keys(activeComponents).length === 0) return;

    setFullBuildAiLoading(true);
    try {
      const activeUseCaseConfig = filterConfig.useCases.find(
        (u) => u.name.toLowerCase() === useCase.toLowerCase()
      );
      const response = await explainFullBuild({
        useCase,
        budget,
        tier: overBudget ? 'Over-budget' : undefined,
        components: activeComponents,
        issues: compatibilityIssues.length > 0 ? compatibilityIssues : undefined,
        useCaseConfig: activeUseCaseConfig,
      });
      setFullBuildAi(response);
      if (!response.isFallback && response.componentExplanations) {
        setExplanations((prev) => ({
          ...prev,
          ...response.componentExplanations,
        }));
      }
    } catch (err) {
      console.error('[BuilderView] Full build review error:', err);
    } finally {
      setFullBuildAiLoading(false);
    }
  };

  const buildAiBtn = getAiActionButtonState({
    loading: fullBuildAiLoading,
    data: fullBuildAi,
    idleLabel: 'Review Build with Gemini',
    loadingLabel: 'Reviewing Build…',
    loadedLabel: 'Review Loaded',
    retryLabel: 'Retry Review with Gemini',
  });

  return (
    <div className="builder-view">
      <div className="page-head">
        <h1 className="page-title">Build your PC.</h1>
        <p className="page-subtitle">Set your preference to build with confidence.</p>
      </div>

      <div className="builder-layout">
        <div className="builder-sidebar-col">
          {filledSlots.length > 0 && (
            <div className="build-ready-card">
              <h3 className="build-ready-title">Your build is ready!</h3>
              <p className="build-ready-subtitle">Save it, share it, or redeem it in-store.</p>

              <div className="build-ready-actions">
                <button
                  type="button"
                  className="ready-action-btn"
                  onClick={() =>
                    requireAuth(() => {
                      setIsSaveModalOpen(true);
                    })
                  }
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                  </svg>
                  <span>Save Build</span>
                </button>

                <button
                type="button"
                className="ready-action-btn ready-action-btn-highlight"
                onClick={() =>
                  requireAuth(() => {
                    setCompletionModalTab('upload');
                    setIsCompletionModalOpen(true);
                  })
                }
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <span>Share Build to Community</span>
              </button>

              <button
                type="button"
                className="ready-action-btn"
                title="Generates an authentic in-store QR receipt valid exclusively for 3 hours"
                onClick={() =>
                  requireAuth(() => {
                    setCompletionModalTab('receipt');
                    setIsCompletionModalOpen(true);
                  })
                }
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="7" height="7" />
                  <rect x="14" y="3" width="7" height="7" />
                  <rect x="14" y="14" width="7" height="7" />
                  <rect x="3" y="14" width="7" height="7" />
                </svg>
                <span>Generate QR Receipt</span>
                <span className="btn-valid-pill">Valid (3h)</span>
              </button>
              </div>

              {showLoginPrompt && (
                <div className="auth-gate-banner">
                  <span>Log in to save, share, or generate a receipt for your build.</span>
                  <button
                    type="button"
                    className="auth-gate-link"
                    onClick={() => navigateTo?.('login')}
                  >
                    Log in / Sign up
                  </button>
                </div>
              )}
            </div>
          )}

          <aside className="builder-sidebar">
            <h3 className="sidebar-title">Generate your build</h3>

            <span className="field-label">Budget</span>
            <div className="budget-value">{formatPeso(budget)}</div>
            <input
              type="range"
              min={filterConfig.budgetConfig.min}
              max={filterConfig.budgetConfig.max}
              step={filterConfig.budgetConfig.step}
              value={budget}
              onChange={(e) => {
                setBudget(Number(e.target.value));
                setFullBuildAi(null);
                setExplanations({});
                setOpenExplain({});
              }}
            />
            <div className="budget-range">
              <span>{formatPeso(filterConfig.budgetConfig.min)}</span>
              <span>{formatPeso(filterConfig.budgetConfig.max)}</span>
            </div>

            <span className="field-label">Use case</span>
            <div className="usecase-grid">
              {filterConfig.useCases.map((uc) => (
                <button
                  key={uc.id}
                  type="button"
                  className={`usecase-btn ${useCase.toLowerCase() === uc.name.toLowerCase() ? 'active' : ''}`}
                  onClick={() => {
                    setUseCase(uc.name);
                    setFullBuildAi(null);
                    setExplanations({});
                    setAltExplanations({});
                    setOpenExplain({});
                    setOpenAltExplain({});
                  }}
                  title={uc.description}
                >
                  {uc.name}
                </button>
              ))}
            </div>

            <span className="field-label">Filters</span>

            {filterConfig.brandNames.length > 0 && (
              <div className="builder-chips-wrap">
                {filterConfig.brandNames
                  .filter((b) => b.enabled)
                  .map((b) => {
                    const isSelected = brandFilter.toLowerCase() === b.value.toLowerCase();
                    return (
                      <button
                        key={b.id}
                        type="button"
                        className={`builder-chip-pill ${isSelected ? 'selected' : ''}`}
                        style={{
                          borderColor: isSelected ? b.color : 'rgba(255, 255, 255, 0.15)',
                          backgroundColor: isSelected ? `${b.color}25` : 'rgba(255, 255, 255, 0.04)',
                          color: isSelected ? '#FFFFFF' : 'rgba(255, 255, 255, 0.8)',
                        }}
                        onClick={() =>
                          setBrandFilter(
                            brandFilter.toLowerCase() === b.value.toLowerCase() ? '' : b.value
                          )
                        }
                      >
                        <span className="chip-dot" style={{ backgroundColor: b.color }} />
                        {b.name}
                      </button>
                    );
                  })}
              </div>
            )}

            <input
              className="brand-input"
              placeholder="Specific Brand (Optional)"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
            />

            {catalogLoading && <p className="field-label">Loading parts…</p>}

            <button
              className="btn-generate"
              onClick={handleGenerate}
              disabled={catalogLoading}
            >
              {lockedCount > 0 && lockedCount < 8
                ? 'Complete Build'
                : 'Generate Build'}
            </button>
            <button className="btn-clear" onClick={handleClear}>Clear Selection</button>
          </aside>

          <BuilderWattageCard
            selectedParts={selectedPartsForWattage}
            portsByPart={portsByPart}
          />
        </div>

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
                <span className="price">{formatPeso(totalPrice)}</span>
                {overBudget && <span className="over-budget">▼ {formatPeso(totalPrice - budget)} over the budget</span>}
                <span className="usecase-tag">{useCase.toUpperCase()}</span>
              </div>
            )}
          </div>

          {builderVM.performanceScore !== null && (
            <div className="ai-explanation">
              <strong>Estimated Performance</strong> This build scores {builderVM.performanceScore} (geometric mean of CPU and GPU benchmark scores).
            </div>
          )}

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

          {filledSlots.length > 0 && (
            <div className="build-ai-card">
              <div className="build-ai-header">
                <div>
                  <h3 className="build-ai-title">AI Build Review</h3>
                  <p className="build-ai-subtitle">
                    Powered by Gemini — comprehensive evaluation of workload synergy, budget fit, and upgrade potential.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-build-ai"
                  onClick={handleExplainFullBuild}
                  disabled={buildAiBtn.disabled}
                >
                  {buildAiBtn.label}
                </button>
              </div>

              {showBuildAiAuth && !authVM?.isLoggedIn && (
                <div className="auth-gate-banner" style={{ marginTop: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8ca0ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                    <span>Please log in or create an account to access Gemini AI build reviews, platform synergy, and upgrade paths.</span>
                  </div>
                  <button
                    type="button"
                    className="auth-gate-link"
                    onClick={() => navigateTo?.('login')}
                  >
                    Log in / Sign up
                  </button>
                </div>
              )}

              {fullBuildAiLoading && (
                <div className="ai-explanation">
                  <span className="ai-loading">Analyzing complete build synergy, platform balance, and upgrade paths…</span>
                </div>
              )}

              {!fullBuildAiLoading && fullBuildAi && (
                <div className="ai-explanation ai-explanation-full">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#38bdf8', background: 'rgba(56, 189, 248, 0.12)', border: '1px solid rgba(56, 189, 248, 0.25)', padding: '3px 9px', borderRadius: '4px' }}>
                      {useCase} Performance &amp; Capability Verdict
                    </span>
                  </div>
                  <p style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 500, lineHeight: 1.65, color: '#f8fafc' }}>
                    {fullBuildAi.overallSummary}
                  </p>
                  {(fullBuildAi.synergyNotes || fullBuildAi.upgradePathAdvice) && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '10px', borderTop: '1px solid rgba(255, 255, 255, 0.1)' }}>
                      {fullBuildAi.synergyNotes && (
                        <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.5, color: 'rgba(255, 255, 255, 0.85)' }}>
                          <strong style={{ color: '#818cf8', fontWeight: 700 }}>Hardware Synergy: </strong>
                          {fullBuildAi.synergyNotes}
                        </p>
                      )}
                      {fullBuildAi.upgradePathAdvice && (
                        <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.5, color: 'rgba(255, 255, 255, 0.85)' }}>
                          <strong style={{ color: '#34d399', fontWeight: 700 }}>Upgrade Path: </strong>
                          {fullBuildAi.upgradePathAdvice}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {CATEGORIES.map((cat) => {
            const { chosen, alternatives } = slotsWithAlternatives[cat];
            const explainKey = cat;
            const altKey = cat;
            const suggestions = suggestionsFor(cat);

            return (
              <div className="part-card" key={cat}>
                <div className="part-header">
                  <span className="part-category">{cat}</span>
                </div>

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
                  {openSuggestFor === cat && (suggestions.length > 0 || cat === 'GPU') && (
                    <div className="part-suggestions">
                      {cat === 'GPU' && (
                        <div
                          className="suggestion-item suggestion-item-none"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleManualPick('GPU', '');
                            setOpenSuggestFor(null);
                          }}
                        >
                          <span className="suggestion-name">
                            {slots.CPU.chosen && hasIntegratedGraphics(slots.CPU.chosen)
                              ? 'None (Use CPU Integrated Graphics)'
                              : 'None (No Discrete GPU)'}
                          </span>
                          <span className="suggestion-price">{formatPeso(0)}</span>
                        </div>
                      )}
                      {suggestions.map((p) => (
                        <div
                          key={p.id}
                          className="suggestion-item"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSuggestionPick(cat, p);
                          }}
                        >
                          <span className="suggestion-name">{productLabel(p)}</span>
                          <span className="suggestion-price">{formatPeso(p.price)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {chosen && (
                  <>
                    <div className="part-row">
                      <div className="part-main">
                        <PartThumb product={chosen} />
                        <div className="part-info">
                          <span className="part-name">{cleanPartName(chosen.name, chosen.brand)}</span>
                          <span className="part-spec">{specLineFrom(chosen.specs)}</span>
                        </div>
                      </div>
                      <span className="part-price">{formatPeso(chosen.price)}</span>
                      <button className={`info-btn ${openExplain[explainKey] ? 'active' : ''}`} onClick={() => toggleExplain(cat)}>i</button>
                      {savedItemsVM && (
                        <button
                          type="button"
                          className={`bookmark-btn ${savedItemsVM.savedProductIds.has(chosen.id) ? 'active' : ''}`}
                          onClick={() => {
                            requireAuth(() => {
                              savedItemsVM.toggleSavedProduct(chosen.id);
                            });
                          }}
                          title={savedItemsVM.savedProductIds.has(chosen.id) ? 'Saved to profile (click to unsave)' : 'Save part to profile'}
                          aria-label={savedItemsVM.savedProductIds.has(chosen.id) ? `Unsave ${chosen.name}` : `Save ${chosen.name}`}
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill={savedItemsVM.savedProductIds.has(chosen.id) ? '#8ca0ff' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                          </svg>
                        </button>
                      )}
                      <button
                        type="button"
                        className="clear-part-btn"
                        onClick={() => handleManualPick(cat, '')}
                        title={`Remove ${cat}`}
                        aria-label={`Remove ${cat}`}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="18" y1="6" x2="6" y2="18"></line>
                          <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                      </button>
                    </div>

                    {openExplain[explainKey] && (
                      <div className="ai-explanation">
                        {!authVM?.isLoggedIn ? (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                            <span style={{ fontSize: '13px', color: 'rgba(255, 255, 255, 0.85)' }}>
                              Please log in to access Gemini AI hardware explanations.
                            </span>
                            <button
                              type="button"
                              className="auth-gate-link"
                              style={{ padding: '5px 12px', fontSize: '12px' }}
                              onClick={() => navigateTo?.('login')}
                            >
                              Log in / Sign up
                            </button>
                          </div>
                        ) : explaining[explainKey] ? (
                          <span className="ai-loading">Generating hardware explanation…</span>
                        ) : (
                          explanations[explainKey] || (!fullBuildAi?.isFallback ? fullBuildAi?.componentExplanations?.[cat] : undefined) || 'No explanation available.'
                        )}
                      </div>
                    )}

                    {fixSuggestions[cat] && (
                      <div className="issues-banner">
                        <span className="issues-icon">!</span>
                        <div>
                          <strong>Suggested fix</strong>
                          <p className="alt-desc">
                            Swap to {fixSuggestions[cat]!.name} ({formatPeso(fixSuggestions[cat]!.price)}) to resolve a compatibility issue with this build.
                          </p>
                          <button className="update-btn" onClick={() => handleApplyFix(cat)}>Apply fix</button>
                        </div>
                      </div>
                    )}

                    {alternatives.length > 0 && (
                      <>
                        <button className="alt-toggle" onClick={() => toggleAlts(altKey)}>
                          <span className={`chev ${openAlts[altKey] ? 'open' : ''}`}>›</span> Alternative recommendations
                        </button>
                        {openAlts[altKey] && (
                          <div className="alt-list">
                            {alternatives.map((alt) => {
                              const altExplainKey = `${cat}-${alt.id}`;
                              return (
                                <div className="alt-card" key={alt.id}>
                                  <div className="alt-top">
                                    <div className="alt-main">
                                      <PartThumb product={alt} className="part-thumb-alt" />
                                      <span className="alt-name">{cleanPartName(alt.name, alt.brand)}</span>
                                    </div>
                                    <button
                                      className={`info-btn info-btn-sm ${openAltExplain[altExplainKey] ? 'active' : ''}`}
                                      onClick={() => toggleAltExplain(altExplainKey, cat, alt)}
                                    >
                                      i
                                    </button>
                                  </div>
                                  <span className="alt-price">{formatPeso(alt.price)}</span>

                                  {openAltExplain[altExplainKey] && (
                                    <div className="alt-desc">
                                      {!authVM?.isLoggedIn ? (
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                                          <span>Please log in to access Gemini AI tradeoff analysis.</span>
                                          <button
                                            type="button"
                                            className="auth-gate-link"
                                            style={{ padding: '4px 10px', fontSize: '11px' }}
                                            onClick={() => navigateTo?.('login')}
                                          >
                                            Log in
                                          </button>
                                        </div>
                                      ) : altExplaining[altExplainKey] ? (
                                        <span className="ai-loading">Analyzing trade-off…</span>
                                      ) : (
                                        altExplanations[altExplainKey] || (
                                          <>
                                            {alt.price < chosen.price ? 'More budget-friendly' : 'Higher tier'} than the main pick, {Math.abs(Math.round(((alt.price - chosen.price) / chosen.price) * 100))}% {alt.price < chosen.price ? 'less' : 'more'} expensive.
                                          </>
                                        )
                                      )}
                                    </div>
                                  )}

                                  <button className="update-btn" onClick={() => handleUseAlternative(cat, alt)}>Update</button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}

                {!chosen && cat === 'GPU' && slots.CPU.chosen && (
                  <div className={`igpu-status-banner ${hasIntegratedGraphics(slots.CPU.chosen) ? 'active' : 'warning'}`}>
                    <div className="igpu-status-icon">
                      {hasIntegratedGraphics(slots.CPU.chosen) ? (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="10"></circle>
                          <line x1="12" y1="8" x2="12" y2="12"></line>
                          <line x1="12" y1="16" x2="12.01" y2="16"></line>
                        </svg>
                      )}
                    </div>
                    <div className="igpu-status-text">
                      <strong>
                        {hasIntegratedGraphics(slots.CPU.chosen)
                          ? 'Integrated Graphics Active'
                          : 'Discrete GPU Required'}
                      </strong>
                      <span>
                        {hasIntegratedGraphics(slots.CPU.chosen)
                          ? `Using integrated display output from ${cleanPartName(slots.CPU.chosen.name, slots.CPU.chosen.brand)}. Discrete GPU not needed for this build.`
                          : `${cleanPartName(slots.CPU.chosen.name, slots.CPU.chosen.brand)} does not have integrated graphics. A discrete GPU is required for video output.`}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </main>
      </div>

      {/* QR Receipt Modal */}
      <ReceiptCompletionModal
        isOpen={isCompletionModalOpen && completionModalTab === 'receipt'}
        onClose={() => setIsCompletionModalOpen(false)}
        slots={slotsWithAlternatives}
        totalPrice={totalPrice}
        useCase={useCase}
        authVM={authVM}
      />

      {/* TODO: swap in UploadBuildCompletionModal once built */}
      <UploadBuildCompletionModal
        isOpen={isCompletionModalOpen && completionModalTab === 'upload'}
        onClose={() => setIsCompletionModalOpen(false)}
        slots={slotsWithAlternatives}
        totalPrice={totalPrice}
        useCase={useCase}
        authVM={authVM}
        onPublished={() => {
          if (navigateTo) {
            navigateTo('builds');
          }
        }}
      />

      {/* Save Build to Profile Confirmation Modal */}
      <SaveBuildConfirmationModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        slots={slotsWithAlternatives}
        totalPrice={totalPrice}
        initialBuildName={builderVM.buildName}
        onConfirmSave={async (savedName) => {
          builderVM.setBuildName(savedName);
          const partsRecord: Record<string, Product | null> = {};
          for (const cat of CATEGORIES) {
            partsRecord[cat] = slots[cat].chosen;
          }
          await builderVM.saveBuild(savedName, authVM?.user?.id, false, partsRecord);
        }}
        onNavigateToProfile={() => {
          setIsSaveModalOpen(false);
          if (navigateTo) {
            navigateTo('profile');
          }
        }}
        onStartNewBuild={() => {
          builderVM.clearBuild();
          setSlots(emptySlots());
          setPartInputText(emptyText());
          setIsSaveModalOpen(false);
        }}
      />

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

        .builder-budget-presets {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 10px;
        }

        .budget-preset-btn {
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: rgba(255, 255, 255, 0.75);
          padding: 4px 8px;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .budget-preset-btn:hover {
          background: rgba(255, 255, 255, 0.12);
          color: #FFFFFF;
        }

        .budget-preset-btn.active {
          background: rgba(37, 99, 235, 0.35);
          border-color: #3B82F6;
          color: #FFFFFF;
        }

        .builder-chips-wrap {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-bottom: 8px;
        }

        .builder-chip-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 9px;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 600;
          border: 1px solid;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .builder-chip-pill:hover {
          transform: translateY(-1px);
        }

        .builder-chip-pill.selected {
          box-shadow: 0 0 10px rgba(255, 255, 255, 0.15);
        }

        .chip-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          flex-shrink: 0;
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

        .builder-sidebar-col {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .build-ready-card {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.15), rgba(94, 43, 79, 0.15));
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 20px;
          padding: 22px;
          animation: panelSlideDown 0.25s ease;
        }

        .build-ready-title {
          font-size: 20px;
          font-weight: 700;
          color: #ffffff;
          margin: 0 0 4px;
        }

        .build-ready-subtitle {
          font-size: 13px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.6);
          margin: 0 0 18px;
        }

        .build-ready-actions {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .ready-action-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          width: 100%;
          padding: 14px 16px;
          border-radius: 999px;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          color: #ffffff;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.14);
          transition: all 0.2s ease;
        }

        .ready-action-btn:hover {
          background: rgba(255, 255, 255, 0.1);
          border-color: rgba(255, 255, 255, 0.3);
          transform: translateY(-1px);
        }

        .btn-valid-pill {
          font-size: 10px;
          font-weight: 700;
          color: #fbbf24;
          background: rgba(245, 158, 11, 0.15);
          border: 1px solid rgba(245, 158, 11, 0.35);
          padding: 2px 7px;
          border-radius: 999px;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          margin-left: 4px;
        }

        .ready-action-btn-highlight {
          background: linear-gradient(135deg, #4f46e5, #7c3aed);
          border-color: transparent;
        }

        .ready-action-btn-highlight:hover {
          background: linear-gradient(135deg, #4338ca, #6d28d9);
        }

        .auth-gate-banner {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-top: 14px;
          padding: 12px 14px;
          background: rgba(140, 160, 255, 0.08);
          border: 1px solid rgba(140, 160, 255, 0.3);
          border-radius: 10px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.85);
          animation: panelSlideDown 0.2s ease;
        }

        .auth-gate-link {
          align-self: flex-start;
          background: linear-gradient(135deg, #4f46e5, #7c3aed);
          border: none;
          color: #ffffff;
          padding: 7px 14px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }

        .auth-gate-link:hover {
          background: linear-gradient(135deg, #4338ca, #6d28d9);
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

        .part-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 10px;
        }

        .part-header .part-category {
          margin-bottom: 0;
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
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .suggestion-item:hover {
          background: rgba(255, 255, 255, 0.06);
        }

        .suggestion-name {
          flex: 1;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .suggestion-price {
          font-size: 14px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.6);
          flex-shrink: 0;
        }

        .part-row {
          display: flex;
          align-items: center;
          gap: 16px;
          margin-top: 16px;
        }

        .part-main {
          flex: 1;
          display: flex;
          align-items: center;
          gap: 14px;
          min-width: 0;
        }

        .part-thumb {
          width: 112px;
          aspect-ratio: 16 / 9;
          flex-shrink: 0;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: #0B0714;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
          color: rgba(255, 255, 255, 0.35);
        }

        .part-thumb img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          display: block;
        }

        /* Full-width 16:9 image on top of each alternative card.
           Double class keeps it winning over the mobile .part-thumb width. */
        /* Small 16:9 image beside the alternative's name */
        .alt-main {
          flex: 1;
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }

        .part-thumb.part-thumb-alt {
          width: 72px;
          margin-bottom: 0;
        }

        .part-info {
          flex: 1;
          display: flex;
          flex-direction: column;
          min-width: 0;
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

        .bookmark-btn {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.05);
          color: rgba(255, 255, 255, 0.7);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: all 0.15s ease;
        }

        .bookmark-btn:hover {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(140, 160, 255, 0.4);
          color: #8ca0ff;
        }

        .bookmark-btn.active {
          background: rgba(140, 160, 255, 0.18);
          border-color: #8ca0ff;
          color: #8ca0ff;
          box-shadow: 0 0 10px rgba(140, 160, 255, 0.3);
        }

        .clear-part-btn {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.05);
          color: rgba(255, 255, 255, 0.6);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: all 0.15s ease;
        }

        .clear-part-btn:hover {
          background: rgba(239, 68, 68, 0.18);
          border-color: rgba(239, 68, 68, 0.45);
          color: #f87171;
        }

        .suggestion-item-none {
          background: rgba(255, 255, 255, 0.03);
          border-bottom: 1px dashed rgba(255, 255, 255, 0.15);
          color: #93c5fd;
        }

        .suggestion-item-none:hover {
          background: rgba(147, 197, 253, 0.1);
        }

        .igpu-status-banner {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          margin-top: 14px;
          padding: 12px 16px;
          border-radius: 10px;
        }

        .igpu-status-banner.active {
          background: rgba(16, 185, 129, 0.08);
          border: 1px solid rgba(16, 185, 129, 0.28);
          color: #a7f3d0;
        }

        .igpu-status-banner.warning {
          background: rgba(239, 68, 68, 0.08);
          border: 1px solid rgba(239, 68, 68, 0.28);
          color: #fca5a5;
        }

        .igpu-status-icon {
          flex-shrink: 0;
          margin-top: 2px;
        }

        .igpu-status-text {
          display: flex;
          flex-direction: column;
          gap: 2px;
          font-size: 13px;
          line-height: 1.4;
        }

        .igpu-status-text strong {
          font-size: 13px;
          font-weight: 600;
        }

        .igpu-status-text span {
          opacity: 0.88;
        }

        .anchor-warning {
          margin-top: 10px;
          margin-bottom: 4px;
          font-size: 12px;
          font-weight: 500;
          color: #f87171;
          background: rgba(248, 113, 113, 0.1);
          border: 1px solid rgba(248, 113, 113, 0.25);
          border-radius: 10px;
          padding: 8px 12px;
          text-align: center;
          line-height: 1.4;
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

        .ai-explanation-full {
          line-height: 1.6;
          color: rgba(255, 255, 255, 0.88);
        }

        .ai-explanation-full p {
          color: rgba(255, 255, 255, 0.88);
          font-size: 16px;
        }

        .build-ai-card {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.12), rgba(94, 43, 79, 0.12));
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 16px;
          padding: 22px 24px;
        }

        .build-ai-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 16px;
        }

        .build-ai-title {
          font-size: 20px;
          font-weight: 700;
          margin: 0;
          color: #ffffff;
        }

        .build-ai-subtitle {
          font-size: 14px;
          color: rgba(255, 255, 255, 0.6);
          margin: 4px 0 0;
        }

        .btn-build-ai {
          padding: 10px 22px;
          border-radius: 999px;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #ffffff;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: opacity 0.15s ease, transform 0.15s ease;
        }

        .btn-build-ai:hover:not(:disabled) {
          opacity: 0.92;
          transform: translateY(-1px);
        }

        .btn-build-ai:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .ai-loading {
          color: rgba(255, 255, 255, 0.5);
          font-style: italic;
          display: inline-block;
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
          gap: 8px;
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

        /* ---------- Tablet ---------- */
        @media (max-width: 960px) {
          .builder-view {
            padding: 0 32px 72px;
          }

          .page-head {
            padding: 24px 0 24px;
            text-align: center;
          }

          .page-title {
            font-size: 48px;
          }

          .builder-layout {
            grid-template-columns: minmax(0, 1fr);   /* stops content overflowing to the right */
            gap: 20px;
          }

          .builder-sidebar-col,
          .builder-results {
            min-width: 0;
            width: 100%;
          }

          .alt-list {
            grid-template-columns: minmax(0, 1fr);
          }
        }

        /* ---------- Mobile: font sizes 12 / 15 / 18 / 24 / 32 ---------- */
        @media (max-width: 600px) {
          .builder-view {
            padding: 0 20px 56px;                    /* was 64px, which pushed everything off-center */
          }

          .page-head {
            padding: 20px 0 20px;
          }

          .page-title {
            font-size: 32px;
            margin-bottom: 8px;
          }

          .page-subtitle {
            font-size: 15px;
          }

          /* --- Build ready card --- */
          .build-ready-card {
            padding: 18px;
          }

          .build-ready-title {
            font-size: 18px;
          }

          .build-ready-subtitle {
            font-size: 12px;
            margin-bottom: 14px;
          }

          .ready-action-btn {
            font-size: 15px;
            padding: 12px 14px;
          }

          .btn-valid-pill {
            font-size: 12px;
          }

          .auth-gate-banner,
          .auth-gate-link {
            font-size: 12px;
          }

          /* --- Sidebar (Generate your build) --- */
          .builder-sidebar {
            padding: 20px;
          }

          .sidebar-title {
            font-size: 24px;
            margin-bottom: 12px;
          }

          .field-label,
          .budget-range {
            font-size: 12px;
          }

          .budget-value {
            font-size: 24px;
          }

          .usecase-btn {
            font-size: 15px;
            padding: 10px;
          }

          .brand-input {
            font-size: 15px;
            padding: 10px 12px;
          }

          .btn-generate,
          .btn-clear {
            font-size: 15px;
            padding: 12px;
          }

          .anchor-warning {
            font-size: 12px;
          }

          /* --- Summary card (one line) --- */
          .summary-card {
            flex-direction: row;
            flex-wrap: nowrap;
            align-items: center;
            text-align: left;
            gap: 12px;
            padding: 14px;
          }

          .ring {
            width: 48px;
            height: 48px;
          }

          .ring::before {
            inset: 5px;
          }

          .ring span {
            font-size: 12px;
          }

          .summary-text {
            flex: 1;
            min-width: 0;
          }

          .summary-label,
          .over-budget,
          .usecase-tag {
            font-size: 12px;
          }

          .summary-empty {
            font-size: 12px;
          }

          .summary-status {
            font-size: 15px;
            margin-top: 2px;
          }

          .summary-price {
            flex-shrink: 0;
            text-align: right;
          }

          .summary-price .price {
            font-size: 15px;
          }

          /* --- Notices / AI review --- */
          .issues-banner {
            padding: 14px;
          }

          .issues-banner strong,
          .issues-banner li {
            font-size: 15px;
          }

          .build-ai-card {
            padding: 18px;
          }

          .build-ai-header {
            flex-direction: column;
            align-items: stretch;
            gap: 12px;
          }

          .build-ai-title {
            font-size: 18px;
          }

          .build-ai-subtitle {
            font-size: 12px;
          }

          .btn-build-ai {
            width: 100%;
            font-size: 15px;
            padding: 12px;
          }

          .ai-explanation,
          .ai-explanation-full p {
            font-size: 15px;
          }

          /* --- Part cards --- */
          .part-card {
            padding: 16px;
          }

          .part-category {
            font-size: 12px;
          }

          .part-select {
            font-size: 15px;
            padding: 10px 12px;
          }

          .suggestion-item {
            font-size: 15px;
          }

          .suggestion-price {
            font-size: 12px;
          }

          /* Order: name -> price -> buttons */
          .part-row {
            flex-wrap: wrap;
            align-items: center;
            gap: 10px;
            margin-top: 14px;
          }

          .part-main {
            flex: 1 1 100%;       /* thumbnail + name take their own line */
            min-width: 0;
            gap: 12px;
          }

          .part-thumb {
            width: 77px;
          }

          .part-info {
            min-width: 0;
          }

          .part-name {
            font-size: 18px;
            line-height: 1.3;
          }

          .part-spec {
            font-size: 12px;
          }

          .part-price {
            flex: 1 1 auto;       /* was 1 1 100%; the price now shares a row with the buttons */
            font-size: 15px;
          }

          .info-btn,
          .bookmark-btn,
          .clear-part-btn {
            width: 32px;
            height: 32px;
          }

          .alt-toggle {
            font-size: 15px;
            margin-top: 14px;
          }

          .alt-name {
            font-size: 15px;
          }

          .alt-price,
          .alt-desc,
          .update-btn,
          .igpu-status-text,
          .igpu-status-text strong {
            font-size: 12px;
          }
        }
      `}</style>
    </div>
  );
};
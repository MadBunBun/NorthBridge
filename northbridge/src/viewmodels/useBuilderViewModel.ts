import { useState, useEffect, useRef } from 'react';
import type { Category, Product } from '../models/ProductModel';
import { PART_CATEGORIES } from '../models/ProductModel';
import type { SavedBuild } from '../models/BuildModel';
import { saveUserPrivateBuild } from '../models/BuildModel';
import { supabase } from '../lib/supabaseClient';
import { estimatePerformanceScore } from '../shared/performanceScore';
import { applicableConstraints, buildPortsByPart, checkConstraint, hasIntegratedGraphics, type PortRow } from '../shared/compatibility';
import { backtrackSearch, fetchPortsForDomains, type Domains } from '../shared/constraintSolver';

const INITIAL_PARTS: Record<string, Product | null> = Object.fromEntries(
  PART_CATEGORIES.map((category) => [category, null])
);

export function useBuilderViewModel(onBuildSaved?: () => void) {
  const [buildName, setBuildName] = useState('My Custom Build');
  const [selectedParts, setSelectedParts] = useState<Record<string, Product | null>>(() => {
    const saved = localStorage.getItem('northbridge_current_build');
    return saved ? JSON.parse(saved) : INITIAL_PARTS;
  });
  const [compatibilities, setCompatibilities] = useState<string[]>([]);
  const [performanceScore, setPerformanceScore] = useState<number | null>(null);
  const compatibilityRequestRef = useRef(0);

  useEffect(() => {
    localStorage.setItem('northbridge_current_build', JSON.stringify(selectedParts));
    void checkCompatibility();
  }, [selectedParts]);

  const [lockedSlots, setLockedSlots] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('northbridge_locked_slots');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const toggleLock = (category: string) => {
    setLockedSlots((prev) => {
      const next = { ...prev, [category]: !prev[category] };
      localStorage.setItem('northbridge_locked_slots', JSON.stringify(next));
      return next;
    });
  };

  const setSlotLock = (category: string, locked: boolean) => {
    setLockedSlots((prev) => {
      const next = { ...prev, [category]: locked };
      localStorage.setItem('northbridge_locked_slots', JSON.stringify(next));
      return next;
    });
  };

  const selectPart = (category: string, product: Product) => {
    setSelectedParts(prev => ({
      ...prev,
      [category]: product
    }));
  };

  const removePart = (category: string) => {
    setSelectedParts(prev => ({
      ...prev,
      [category]: null
    }));
    setSlotLock(category, false);
  };

  const clearBuild = () => {
    setSelectedParts(INITIAL_PARTS);
    setBuildName('My Custom Build');
    setLockedSlots({});
    localStorage.removeItem('northbridge_locked_slots');
  };

  // Used by the Profile page's "Load into Builder" action on a saved build -
  // sets state directly rather than going through localStorage, since this
  // view model only reads localStorage once on mount (lazy useState
  // initializer) and doesn't listen for storage events.
  const loadParts = (parts: Record<string, Product | null>, name?: string) => {
    setSelectedParts(parts);
    if (name) setBuildName(name);
  };

  const totalPrice = Object.values(selectedParts).reduce((sum, product) => {
    return sum + (product ? product.price : 0);
  }, 0);

  const checkCompatibility = async () => {
    const requestId = ++compatibilityRequestRef.current;

    // Every currently-applicable constraint (Socket, Memory Type, Form
    // Factor, Wattage, GPU Clearance - see shared/compatibility.ts) is
    // checked off ONE batched nb_component_ports query, rather than one
    // hand-written query per rule.
    let issues: string[] = [];
    const applicable = applicableConstraints(selectedParts);
    if (applicable.length > 0) {
      const kindNames = Array.from(new Set(applicable.map((a) => a.def.kindName)));
      const partIds = Array.from(new Set(applicable.flatMap((a) => [a.partA.id, a.partB.id])));
      const { data } = await supabase
        .from('nb_component_ports')
        .select('pcpart_id, kind_name, port_value, port_numeric_value, role')
        .in('kind_name', kindNames)
        .in('pcpart_id', partIds);
      if (requestId !== compatibilityRequestRef.current) return; // a newer selection has since started

      const portsByPart = buildPortsByPart((data ?? []) as PortRow[]);
      issues = applicable
        .map(({ def, partA, partB }) => checkConstraint(def, portsByPart, partA, partB))
        .filter((issue): issue is string => issue !== null);
    }

    // Integrated graphics check: if CPU is selected and no discrete GPU is selected
    if (selectedParts.CPU && !selectedParts.GPU) {
      if (!hasIntegratedGraphics(selectedParts.CPU)) {
        issues.push(
          `Display Output Required: ${selectedParts.CPU.name} does not feature integrated graphics. A discrete graphics card (GPU) is required for display output.`
        );
      }
    }

    setCompatibilities(issues);

    // Estimated performance: geometric mean of CPU/GPU benchmark scores. Scores
    // come from real nb_pcparts.pcpart_benchmark_score (via BuilderView's catalog
    // fetch), populated by the weekly nanoreview benchmark scrape.
    const cpuScore = selectedParts.CPU?.benchmarkScore;
    const gpuScore = selectedParts.GPU?.benchmarkScore;
    if (cpuScore !== undefined && gpuScore !== undefined && cpuScore > 0 && gpuScore > 0) {
      setPerformanceScore(Math.round(estimatePerformanceScore(cpuScore, gpuScore)));
    } else if (cpuScore !== undefined && cpuScore > 0 && !selectedParts.GPU && hasIntegratedGraphics(selectedParts.CPU)) {
      // Entry-level productivity score for integrated graphics builds
      setPerformanceScore(Math.round(estimatePerformanceScore(cpuScore, 18)));
    } else {
      setPerformanceScore(null);
    }
  };

  // --------------------------------------------------------------------------
  // CSP SINGLE-VARIABLE REPAIR (TARGETED AUTO-FIX NUDGE)
  // Formulates a scoped CSP where all other 7 slots are held fixed (|D| = 1).
  // Runs backtrackSearch exclusively over the single conflicting category to find
  // a replacement that satisfies all binary constraints with current parts,
  // optimizing for minimum price delta from the user's current selection.
  // --------------------------------------------------------------------------
  const suggestFix = async (category: Category, domain: Product[]): Promise<Product | null> => {
    let candidateDomain = domain;
    if (category === 'CPU' && !selectedParts.GPU) {
      const igpuPool = domain.filter(hasIntegratedGraphics);
      if (igpuPool.length > 0) candidateDomain = igpuPool;
    }
    const domains: Domains = { [category]: candidateDomain };
    for (const [cat, part] of Object.entries(selectedParts)) {
      if (cat !== category && part) domains[cat as Category] = [part];
    }

    const portsByPart = await fetchPortsForDomains(domains);
    const current = selectedParts[category];
    const result = backtrackSearch(domains, portsByPart, {
      scope: [category],
      objective: (assignment) => {
        const candidate = assignment[category];
        if (!current || !candidate) return 0;
        return -Math.abs(candidate.price - current.price);
      },
    });
    return result.assignment?.[category] ?? null;
  };

  const saveBuild = async (
    customName?: string,
    userId?: string,
    shouldClear = false,
    partsOverride?: Record<string, Product | null>
  ) => {
    const partsToSave = partsOverride || { ...selectedParts };
    const calculatedPrice =
      Object.values(partsToSave).reduce((sum, p) => sum + (p ? p.price : 0), 0) || totalPrice;

    const newBuild: SavedBuild = {
      id: `build-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name: (customName || buildName).trim() || 'Unnamed Build',
      parts: partsToSave,
      totalPrice: calculatedPrice,
      createdAt: new Date().toISOString(),
      userId: userId || undefined,
    };

    await saveUserPrivateBuild(newBuild, userId);

    if (shouldClear) {
      clearBuild();
    }
    if (onBuildSaved) onBuildSaved();
    return newBuild;
  };

  return {
    buildName,
    setBuildName,
    selectedParts,
    selectPart,
    removePart,
    clearBuild,
    loadParts,
    totalPrice,
    compatibilities,
    performanceScore,
    suggestFix,
    saveBuild,
    lockedSlots,
    toggleLock,
    setSlotLock,
  };
}

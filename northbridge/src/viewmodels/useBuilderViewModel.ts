import { useState, useEffect, useRef } from 'react';
import type { Product } from '../models/ProductModel';
import type { SavedBuild } from '../models/BuildModel';
import { supabase } from '../lib/supabaseClient';

const INITIAL_PARTS: Record<string, Product | null> = {
  CPU: null,
  GPU: null,
  Motherboard: null,
  RAM: null,
  Storage: null,
  PSU: null,
  Case: null,
  Cooler: null
};

export function useBuilderViewModel(onBuildSaved?: () => void) {
  const [buildName, setBuildName] = useState('My Custom Build');
  const [selectedParts, setSelectedParts] = useState<Record<string, Product | null>>(() => {
    const saved = localStorage.getItem('northbridge_current_build');
    return saved ? JSON.parse(saved) : INITIAL_PARTS;
  });
  const [compatibilities, setCompatibilities] = useState<string[]>([]);
  const [bottleneck, setBottleneck] = useState<{ pct: number; limitedBy: 'CPU' | 'GPU'; message: string } | null>(
    null
  );
  const compatibilityRequestRef = useRef(0);

  useEffect(() => {
    localStorage.setItem('northbridge_current_build', JSON.stringify(selectedParts));
    void checkCompatibility();
  }, [selectedParts]);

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
  };

  const clearBuild = () => {
    setSelectedParts(INITIAL_PARTS);
    setBuildName('My Custom Build');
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
    const issues: string[] = [];
    const cpu = selectedParts.CPU;
    const mobo = selectedParts.Motherboard;
    const gpu = selectedParts.GPU;
    const ram = selectedParts.RAM;
    const psu = selectedParts.PSU;

    // Socket matching - backed by the real nb_component_ports knowledge
    // graph (both CPU and Motherboard sockets are written there by
    // scripts/scrape/ontology.mjs) rather than comparing spec strings
    // directly. If either part has no graph data yet (e.g. hasn't been
    // reached by a scrape run), the check is skipped rather than guessing -
    // same precision-over-recall convention as the rest of this pipeline.
    if (cpu && mobo) {
      const { data } = await supabase
        .from('nb_component_ports')
        .select('pcpart_id, port_value')
        .eq('kind_name', 'Socket')
        .in('pcpart_id', [cpu.id, mobo.id]);
      if (requestId !== compatibilityRequestRef.current) return; // a newer selection has since started

      const socketByPart = new Map((data ?? []).map((row) => [row.pcpart_id, row.port_value]));
      const cpuSocket = socketByPart.get(cpu.id);
      const moboSocket = socketByPart.get(mobo.id);
      if (cpuSocket && moboSocket && cpuSocket !== moboSocket) {
        issues.push(`${cpu.name} uses socket ${cpuSocket}, but ${mobo.name} uses socket ${moboSocket}.`);
      }
    }

    // Memory-type matching
    if (mobo && ram && mobo.specs['Memory Type'] !== ram.specs['Memory Type']) {
      issues.push(
        `${mobo.name} takes ${mobo.specs['Memory Type']} memory, but ${ram.name} is ${ram.specs['Memory Type']}.`
      );
    }

    // Power supply estimation
    if (gpu && psu) {
      const psuWattageMatch = psu.specs.Wattage?.match(/\d+/);
      const recommendedPSUMatch = gpu.specs['Recommended PSU']?.match(/\d+/);
      if (psuWattageMatch && recommendedPSUMatch) {
        const psuW = parseInt(psuWattageMatch[0], 10);
        const reqW = parseInt(recommendedPSUMatch[0], 10);
        if (psuW < reqW) {
          issues.push(`${gpu.name} recommends a ${reqW}W power supply, but your selected PSU (${psu.name}) is only ${psuW}W.`);
        }
      }
    }

    setCompatibilities(issues);

    // Bottleneck: how much the weaker of CPU/GPU limits the stronger one,
    // expressed as a % gap relative to the stronger part's score. Scores come
    // from real nb_pcparts.pcpart_benchmark_score (via BuilderView's catalog
    // fetch), populated by the weekly nanoreview benchmark scrape.
    const cpuScore = cpu?.benchmarkScore;
    const gpuScore = gpu?.benchmarkScore;
    if (cpuScore !== undefined && gpuScore !== undefined && cpuScore > 0 && gpuScore > 0) {
      const stronger = Math.max(cpuScore, gpuScore);
      const weaker = Math.min(cpuScore, gpuScore);
      const pct = Math.round(((stronger - weaker) / stronger) * 100);
      const limitedBy: 'CPU' | 'GPU' = cpuScore < gpuScore ? 'CPU' : 'GPU';
      setBottleneck({
        pct,
        limitedBy,
        message:
          pct === 0
            ? 'CPU and GPU are well balanced.'
            : `${limitedBy} is limiting this build's potential by about ${pct}%.`,
      });
    } else {
      setBottleneck(null);
    }
  };

  const saveBuild = () => {
    const allBuildsRaw = localStorage.getItem('northbridge_saved_builds');
    const allBuilds: SavedBuild[] = allBuildsRaw ? JSON.parse(allBuildsRaw) : [];

    const newBuild: SavedBuild = {
      id: Math.random().toString(36).substring(2, 9),
      name: buildName.trim() || 'Unnamed Build',
      parts: { ...selectedParts },
      totalPrice,
      createdAt: new Date().toISOString()
    };

    allBuilds.push(newBuild);
    localStorage.setItem('northbridge_saved_builds', JSON.stringify(allBuilds));
    clearBuild();
    if (onBuildSaved) onBuildSaved();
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
    bottleneck,
    saveBuild
  };
}

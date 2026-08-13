import { useState, useEffect } from 'react';
import type { Product } from '../models/ProductModel';
import type { SavedBuild } from '../models/BuildModel';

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

  useEffect(() => {
    localStorage.setItem('northbridge_current_build', JSON.stringify(selectedParts));
    checkCompatibility();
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

  const checkCompatibility = () => {
    const issues: string[] = [];
    const cpu = selectedParts.CPU;
    const mobo = selectedParts.Motherboard;
    const gpu = selectedParts.GPU;
    const psu = selectedParts.PSU;

    // Socket matching
    if (cpu && mobo) {
      if (cpu.specs.Socket !== mobo.specs.Socket) {
        issues.push(`⚠️ Socket Mismatch: CPU has socket ${cpu.specs.Socket} but Motherboard has socket ${mobo.specs.Socket}.`);
      }
    }

    // Power supply estimation
    if (gpu && psu) {
      const psuWattageMatch = psu.specs.Wattage?.match(/\d+/);
      const recommendedPSUMatch = gpu.specs.RecommendedPSU?.match(/\d+/);
      if (psuWattageMatch && recommendedPSUMatch) {
        const psuW = parseInt(psuWattageMatch[0], 10);
        const reqW = parseInt(recommendedPSUMatch[0], 10);
        if (psuW < reqW) {
          issues.push(`⚠️ Power Warning: GPU recommends a ${reqW}W PSU, but your selected PSU is only ${psuW}W.`);
        }
      }
    }

    setCompatibilities(issues);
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
    saveBuild
  };
}

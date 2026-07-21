import { useState, useEffect } from 'react';
import type { SavedBuild } from '../models/BuildModel';

export function useBuildsViewModel() {
  const [builds, setBuilds] = useState<SavedBuild[]>([]);

  const loadBuilds = () => {
    const saved = localStorage.getItem('northbridge_saved_builds');
    if (saved) {
      try {
        setBuilds(JSON.parse(saved));
      } catch (e) {
        console.error(e);
      }
    } else {
      setBuilds([]);
    }
  };

  useEffect(() => {
    loadBuilds();
  }, []);

  const deleteBuild = (id: string) => {
    const saved = localStorage.getItem('northbridge_saved_builds');
    if (saved) {
      try {
        const parsed: SavedBuild[] = JSON.parse(saved);
        const filtered = parsed.filter(b => b.id !== id);
        localStorage.setItem('northbridge_saved_builds', JSON.stringify(filtered));
        setBuilds(filtered);
      } catch (e) {
        console.error(e);
      }
    }
  };

  const loadIntoBuilder = (build: SavedBuild) => {
    localStorage.setItem('northbridge_current_build', JSON.stringify(build.parts));
    // Trigger window storage event or similar if builder is active
    window.dispatchEvent(new Event('storage'));
  };

  return {
    builds,
    deleteBuild,
    loadIntoBuilder,
    refresh: loadBuilds
  };
}

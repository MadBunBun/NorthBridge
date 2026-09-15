import { useState, useEffect } from 'react';
import type { SavedBuild } from '../models/BuildModel';
import {
  getCachedUserBuilds,
  fetchUserSavedBuilds,
  deleteUserPrivateBuild,
} from '../models/BuildModel';

export function useBuildsViewModel(userId?: string | null) {
  const [builds, setBuilds] = useState<SavedBuild[]>(() => getCachedUserBuilds(userId));

  const loadBuilds = () => {
    setBuilds(getCachedUserBuilds(userId));
    if (userId) {
      fetchUserSavedBuilds(userId).then((data) => setBuilds(data));
    }
  };

  useEffect(() => {
    loadBuilds();
    const handleStorage = () => {
      setBuilds(getCachedUserBuilds(userId));
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [userId]);

  const deleteBuild = async (id: string) => {
    const updated = await deleteUserPrivateBuild(id, userId);
    setBuilds(updated);
  };

  const loadIntoBuilder = (build: SavedBuild) => {
    localStorage.setItem('northbridge_current_build', JSON.stringify(build.parts));
    window.dispatchEvent(new Event('storage'));
  };

  return {
    builds,
    deleteBuild,
    loadIntoBuilder,
    refresh: loadBuilds
  };
}

import { useState, useEffect, useCallback } from 'react';
import type { SavedBuild } from '../models/BuildModel';
import {
  getCachedUserBuilds,
  fetchUserSavedBuilds,
  deleteUserPrivateBuild,
} from '../models/BuildModel';

export function useBuildsViewModel(userId?: string | null) {
  const [builds, setBuilds] = useState<SavedBuild[]>(() => getCachedUserBuilds(userId));
  const [loading, setLoading] = useState(false);

  const loadBuilds = useCallback(async () => {
    setBuilds(getCachedUserBuilds(userId));
    if (userId) {
      setLoading(true);
      try {
        const data = await fetchUserSavedBuilds(userId);
        setBuilds(data);
      } finally {
        setLoading(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    loadBuilds();
    const handleStorage = () => {
      setBuilds(getCachedUserBuilds(userId));
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [loadBuilds, userId]);

  const deleteBuild = async (id: string) => {
    setLoading(true);
    try {
      const updated = await deleteUserPrivateBuild(id, userId);
      setBuilds(updated);
    } finally {
      setLoading(false);
    }
  };

  const loadIntoBuilder = (build: SavedBuild) => {
    localStorage.setItem('northbridge_current_build', JSON.stringify(build.parts));
    window.dispatchEvent(new Event('storage'));
  };

  return {
    builds,
    loading,
    deleteBuild,
    loadIntoBuilder,
    refresh: loadBuilds,
  };
}

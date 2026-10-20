import { useState, useEffect, useCallback } from 'react';
import type { Category } from '../models/ProductModel';
import {
  type SynergyAnalyticsSummary,
  type SearchAnalyticsSummary,
  type UserGrowthAnalyticsSummary,
  fetchSynergyAnalytics,
  fetchSearchAnalytics,
  fetchUserGrowthAnalytics,
} from '../lib/analyticsService';

export type AnalyticsTab = 'synergy' | 'search' | 'growth';
export type AnalyticsTimeframe = '7d' | '30d' | 'all';
export type GrowthChartMode = 'velocity' | 'cumulative';

export function useAdminAnalyticsViewModel() {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('synergy');
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('30d');
  const [selectedCategory, setSelectedCategory] = useState<Category>('CPU');
  const [tableFilter, setTableFilter] = useState('');
  const [userTableFilter, setUserTableFilter] = useState('');
  const [chartMode, setChartMode] = useState<GrowthChartMode>('velocity');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [synergyData, setSynergyData] = useState<SynergyAnalyticsSummary | null>(null);
  const [searchData, setSearchData] = useState<SearchAnalyticsSummary | null>(null);
  const [userGrowthData, setUserGrowthData] = useState<UserGrowthAnalyticsSummary | null>(null);

  const loadData = useCallback(async (tf: AnalyticsTimeframe) => {
    setLoading(true);
    setError(null);
    try {
      const [syn, src, grw] = await Promise.all([
        fetchSynergyAnalytics(tf),
        fetchSearchAnalytics(tf),
        fetchUserGrowthAnalytics(tf),
      ]);
      setSynergyData(syn);
      setSearchData(src);
      setUserGrowthData(grw);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load analytics data';
      console.error('[AdminAnalyticsVM] Error loading data:', err);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(timeframe);
  }, [timeframe, loadData]);

  const handleTimeframeChange = (tf: AnalyticsTimeframe) => {
    setTimeframe(tf);
  };

  const refreshData = async () => {
    await loadData(timeframe);
  };

  return {
    activeTab,
    setActiveTab,
    timeframe,
    handleTimeframeChange,
    selectedCategory,
    setSelectedCategory,
    tableFilter,
    setTableFilter,
    userTableFilter,
    setUserTableFilter,
    chartMode,
    setChartMode,
    loading,
    error,
    synergyData,
    searchData,
    userGrowthData,
    refreshData,
  };
}


'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getFeatureFlags, FEATURE_FLAG_KEYS, FeatureFlagKey } from '@/app/api/settings';

interface FeatureFlagsContextType {
  flags: Record<string, boolean>;
  isLoading: boolean;
  error: string | null;
  isEnabled: (key: FeatureFlagKey) => boolean;
  refresh: () => Promise<void>;
}

const FeatureFlagsContext = createContext<FeatureFlagsContextType | undefined>(undefined);

export function FeatureFlagsProvider({ children }: { children: React.ReactNode }) {
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFlags = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const fetchedFlags = await getFeatureFlags();
      const flagsMap: Record<string, boolean> = {};
      fetchedFlags.forEach((flag) => {
        flagsMap[flag.key] = flag.enabled;
      });
      setFlags(flagsMap);
    } catch (err) {
      console.error('Failed to load feature flags:', err);
      setError('Failed to load feature flags');
      // Set default values on error - homework enabled by default
      setFlags({
        [FEATURE_FLAG_KEYS.HOMEWORK]: true,
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFlags();
  }, [loadFlags]);

  const isEnabled = useCallback(
    (key: FeatureFlagKey): boolean => {
      return flags[key] ?? true; // Default to true if not found
    },
    [flags]
  );

  const refresh = useCallback(async () => {
    await loadFlags();
  }, [loadFlags]);

  return (
    <FeatureFlagsContext.Provider
      value={{
        flags,
        isLoading,
        error,
        isEnabled,
        refresh,
      }}
    >
      {children}
    </FeatureFlagsContext.Provider>
  );
}

export function useFeatureFlags() {
  const context = useContext(FeatureFlagsContext);
  if (context === undefined) {
    throw new Error('useFeatureFlags must be used within a FeatureFlagsProvider');
  }
  return context;
}

export function useFeatureFlag(key: FeatureFlagKey): boolean {
  const { isEnabled } = useFeatureFlags();
  return isEnabled(key);
}

export { FEATURE_FLAG_KEYS };
export type { FeatureFlagKey };

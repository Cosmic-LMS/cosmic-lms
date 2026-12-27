'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { getBrandingSettings, getMyBrandingSettings, BrandingSettings } from '@/app/api/settings';

interface SchoolSettingsContextType {
  branding: BrandingSettings;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  reset: () => void;
}

const DEFAULT_BRANDING: BrandingSettings = {
  slug: 'default',
  schoolName: 'CosmicLMS',
  schoolTagline: 'Education OS',
  schoolIcon: null,
  schoolLogo: null,
  publicRegistrationEnabled: true,
  googleOauthEnabled: false,
};

const SchoolSettingsContext = createContext<SchoolSettingsContextType | undefined>(undefined);

interface SchoolSettingsProviderProps {
  children: React.ReactNode;
  initialBranding?: BrandingSettings;
}

export function SchoolSettingsProvider({ children, initialBranding }: SchoolSettingsProviderProps) {
  // Use initial branding from server if available, otherwise use defaults
  const [branding, setBranding] = useState<BrandingSettings>(initialBranding || DEFAULT_BRANDING);
  // If we have initial branding from server, we're not in loading state
  const [isLoading, setIsLoading] = useState(!initialBranding);
  const [error, setError] = useState<string | null>(null);

  // Track request ID to prevent race conditions when multiple loadSettings calls overlap
  const requestIdRef = useRef(0);

  const loadSettings = useCallback(async (isRefresh = false) => {
    // Increment request ID to invalidate any in-flight requests
    const currentRequestId = ++requestIdRef.current;

    try {
      // Only show loading state on initial load, not on refresh
      // This prevents skeleton flash when refreshing already-loaded branding
      if (!isRefresh) {
        setIsLoading(true);
      }
      setError(null);

      // Try authenticated endpoint first to get correct tenant branding
      // If it fails (401 - not authenticated), fall back to public endpoint
      let fetchedBranding: BrandingSettings;
      try {
        fetchedBranding = await getMyBrandingSettings();
      } catch {
        // If auth fails, try public endpoint
        fetchedBranding = await getBrandingSettings();
      }

      // Only update state if this is still the latest request
      // This prevents older requests from overwriting newer ones
      if (currentRequestId === requestIdRef.current) {
        setBranding(fetchedBranding);
      }
    } catch (err) {
      // Only update state if this is still the latest request
      if (currentRequestId === requestIdRef.current) {
        console.error('Failed to load school settings:', err);
        setError('Failed to load school settings');
        // Keep default values on error
        setBranding(DEFAULT_BRANDING);
      }
    } finally {
      // Only update loading state if this is still the latest request
      if (currentRequestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    // If we have initial branding from server, treat first load as refresh
    // to avoid showing loading state while still fetching fresh data
    loadSettings(!!initialBranding);
  }, [loadSettings, initialBranding]);

  const refresh = useCallback(async () => {
    await loadSettings(true);
  }, [loadSettings]);

  const reset = useCallback(() => {
    setBranding(DEFAULT_BRANDING);
    setError(null);
  }, []);

  return (
    <SchoolSettingsContext.Provider
      value={{
        branding,
        isLoading,
        error,
        refresh,
        reset,
      }}
    >
      {children}
    </SchoolSettingsContext.Provider>
  );
}

export function useSchoolSettings() {
  const context = useContext(SchoolSettingsContext);
  if (context === undefined) {
    throw new Error('useSchoolSettings must be used within a SchoolSettingsProvider');
  }
  return context;
}

export { DEFAULT_BRANDING };

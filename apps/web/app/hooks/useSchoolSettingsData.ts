'use client'

import { useState, useEffect, useCallback } from 'react'
import { FeatureFlag } from '@/app/types'
import {
  getFeatureFlags,
  updateFeatureFlag,
  getMyBrandingSettings,
  updateBrandingSettings,
  BrandingSettings,
  mergeWithDefaultFlags
} from '@/app/api/settings'
import { useSchoolSettings } from '@/app/contexts/SchoolSettingsContext'
import { useFeatureFlags } from '@/app/contexts/FeatureFlagsContext'
import { DEFAULT_BRANDING, STATUS_TIMEOUT } from '@/app/constants/branding'

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

interface UseSchoolSettingsDataOptions {
  canRender: boolean
  isAdmin: boolean
}

interface UseSchoolSettingsDataReturn {
  // Feature flags
  flags: FeatureFlag[]
  isLoading: boolean
  isSaving: boolean
  saveStatus: SaveStatus
  handleToggleFlag: (key: string, enabled: boolean) => Promise<void>

  // Branding
  brandingForm: BrandingSettings
  setBrandingForm: React.Dispatch<React.SetStateAction<BrandingSettings>>
  isBrandingSaving: boolean
  brandingStatus: SaveStatus
  handleSaveBranding: () => Promise<void>
  handleResetBranding: () => Promise<void>
}

export function useSchoolSettingsData({ canRender, isAdmin }: UseSchoolSettingsDataOptions): UseSchoolSettingsDataReturn {
  // Feature flags state
  const [flags, setFlags] = useState<FeatureFlag[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')

  // Branding state
  const { refresh: refreshSchoolSettings } = useSchoolSettings()
  const { refresh: refreshFeatureFlags } = useFeatureFlags()
  const [brandingForm, setBrandingForm] = useState<BrandingSettings>({
    slug: '',
    schoolName: DEFAULT_BRANDING.SCHOOL_NAME,
    schoolTagline: DEFAULT_BRANDING.SCHOOL_TAGLINE,
    schoolIcon: null,
    schoolLogo: null,
    publicRegistrationEnabled: true
  })
  const [isBrandingSaving, setIsBrandingSaving] = useState(false)
  const [brandingStatus, setBrandingStatus] = useState<SaveStatus>('idle')

  useEffect(() => {
    async function loadData() {
      try {
        const [fetchedFlags, fetchedBranding] = await Promise.all([
          getFeatureFlags(),
          getMyBrandingSettings()
        ])
        // Merge with defaults to ensure all flags are present
        setFlags(mergeWithDefaultFlags(fetchedFlags))
        setBrandingForm(fetchedBranding)
      } catch (error) {
        console.error('Failed to load settings:', error)
        // Even on error, show default flags
        setFlags(mergeWithDefaultFlags([]))
      } finally {
        setIsLoading(false)
      }
    }

    if (canRender && isAdmin) {
      loadData()
    }
  }, [canRender, isAdmin])

  const handleToggleFlag = useCallback(async (key: string, enabled: boolean) => {
    setIsSaving(true)
    setSaveStatus('saving')
    try {
      const updatedFlag = await updateFeatureFlag(key, { enabled })
      setFlags((prev) =>
        prev.map((f) => (f.key === key ? { ...f, enabled: updatedFlag.enabled } : f))
      )
      // Refresh global feature flags context to update sidebar etc.
      await refreshFeatureFlags()
      setSaveStatus('saved')
      setTimeout(() => setSaveStatus('idle'), STATUS_TIMEOUT.SUCCESS)
    } catch (error) {
      console.error('Failed to update feature flag:', error)
      setSaveStatus('error')
      setTimeout(() => setSaveStatus('idle'), STATUS_TIMEOUT.ERROR)
    } finally {
      setIsSaving(false)
    }
  }, [refreshFeatureFlags])

  const handleSaveBranding = useCallback(async () => {
    setIsBrandingSaving(true)
    setBrandingStatus('saving')
    try {
      const updated = await updateBrandingSettings(brandingForm)
      setBrandingForm(updated)
      await refreshSchoolSettings()
      setBrandingStatus('saved')
      setTimeout(() => setBrandingStatus('idle'), STATUS_TIMEOUT.SUCCESS)
    } catch (error) {
      console.error('Failed to update branding:', error)
      setBrandingStatus('error')
      setTimeout(() => setBrandingStatus('idle'), STATUS_TIMEOUT.ERROR)
    } finally {
      setIsBrandingSaving(false)
    }
  }, [brandingForm, refreshSchoolSettings])

  const handleResetBranding = useCallback(async () => {
    const defaults: BrandingSettings = {
      slug: brandingForm.slug,
      schoolName: DEFAULT_BRANDING.SCHOOL_NAME,
      schoolTagline: DEFAULT_BRANDING.SCHOOL_TAGLINE,
      schoolIcon: null,
      schoolLogo: null,
      schoolLogoLight: null
    }
    setBrandingForm(defaults)
    setIsBrandingSaving(true)
    setBrandingStatus('saving')
    try {
      await updateBrandingSettings(defaults)
      await refreshSchoolSettings()
      setBrandingStatus('saved')
      setTimeout(() => setBrandingStatus('idle'), STATUS_TIMEOUT.SUCCESS)
    } catch (error) {
      console.error('Failed to reset branding:', error)
      setBrandingStatus('error')
      setTimeout(() => setBrandingStatus('idle'), STATUS_TIMEOUT.ERROR)
    } finally {
      setIsBrandingSaving(false)
    }
  }, [brandingForm.slug, refreshSchoolSettings])

  return {
    // Feature flags
    flags,
    isLoading,
    isSaving,
    saveStatus,
    handleToggleFlag,

    // Branding
    brandingForm,
    setBrandingForm,
    isBrandingSaving,
    brandingStatus,
    handleSaveBranding,
    handleResetBranding
  }
}

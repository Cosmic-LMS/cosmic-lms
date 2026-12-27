'use client'

import React, { useState, useEffect } from 'react'
import { Award, Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { FeatureFlag } from '@/app/types'
import { FEATURE_FLAG_KEYS } from '@/app/api/settings'
import { getCertificateSettings, updateCertificateSettings, CertificateSettings } from '@/app/api/certificates'
import { FeatureFlagToggle } from './FeatureFlagToggle'
import { ImageUploadInput } from '@/app/components/ui/ImageUploadInput'

interface CertificatesSectionProps {
  flags: FeatureFlag[]
  onToggle: (key: string, enabled: boolean) => Promise<void>
  isSaving: boolean
  tenantId: string
}

export function CertificatesSection({ flags, onToggle, isSaving, tenantId }: CertificatesSectionProps) {
  const tSettings = useTranslations('settings')
  const certificatesFlag = flags.find((f) => f.key === FEATURE_FLAG_KEYS.CERTIFICATES)

  const [settings, setSettings] = useState<CertificateSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Local state for text input to avoid losing focus on every keystroke
  const [localSignatureText, setLocalSignatureText] = useState('')

  useEffect(() => {
    loadSettings()
  }, [])

  // Sync local state when settings load
  useEffect(() => {
    if (settings?.signatureText !== undefined) {
      setLocalSignatureText(settings.signatureText || '')
    }
  }, [settings?.signatureText])

  const loadSettings = async () => {
    try {
      setLoading(true)
      const data = await getCertificateSettings()
      setSettings(data)
      setLocalSignatureText(data.signatureText || '')
    } catch (error) {
      console.error('Failed to load certificate settings:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleSettingChange = async <K extends keyof CertificateSettings>(
    key: K,
    value: CertificateSettings[K]
  ) => {
    if (!settings) return

    try {
      setSaving(true)
      const updated = await updateCertificateSettings({ [key]: value })
      setSettings(updated)
    } catch (error) {
      console.error('Failed to update certificate settings:', error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-6">
      <div className="mb-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <span className="text-amber-400"><Award className="w-5 h-5" /></span>
          {tSettings('school.modules.certificates.title')}
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          {tSettings('school.modules.certificates.description')}
        </p>
      </div>

      {/* Feature flag toggle */}
      {certificatesFlag && (
        <FeatureFlagToggle
          flag={certificatesFlag}
          icon={<Award className="w-5 h-5" />}
          title={tSettings('school.modules.certificates.toggle')}
          description={tSettings('school.modules.certificates.toggleDescription')}
          onToggle={onToggle}
          isSaving={isSaving}
        />
      )}

      {/* Additional settings */}
      {certificatesFlag?.enabled && (
        <div className="mt-6 pt-6 border-t border-slate-700/50 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
            </div>
          ) : settings ? (
            <>
              {/* Min progress slider */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  {tSettings('school.modules.certificates.minProgress')}
                </label>
                <div className="flex items-center gap-4">
                  <input
                    type="range"
                    min="50"
                    max="100"
                    step="5"
                    value={settings.minProgressPercent}
                    onChange={(e) => handleSettingChange('minProgressPercent', parseInt(e.target.value))}
                    disabled={saving}
                    className="flex-1 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                  />
                  <span className="text-white font-medium w-12 text-right">
                    {settings.minProgressPercent}%
                  </span>
                </div>
              </div>

              {/* Allow student generation toggle */}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-300">
                    {tSettings('school.modules.certificates.allowStudentGeneration')}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {tSettings('school.modules.certificates.allowStudentGenerationDescription')}
                  </p>
                </div>
                <button
                  onClick={() => handleSettingChange('allowStudentGeneration', !settings.allowStudentGeneration)}
                  disabled={saving}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    settings.allowStudentGeneration ? 'bg-indigo-600' : 'bg-slate-600'
                  } ${saving ? 'opacity-50' : ''}`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      settings.allowStudentGeneration ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Logo and Signature images in one row */}
              <div className="grid grid-cols-2 gap-4">
                {/* Custom logo upload */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    {tSettings('school.modules.certificates.customLogoLabel')}
                  </label>
                  <ImageUploadInput
                    value={settings.customLogoUrl || ''}
                    onChange={(url) => handleSettingChange('customLogoUrl', url || null)}
                    entityType="tenant"
                    entityId={tenantId}
                    field="certificateLogo"
                    showPreview={true}
                    compact={true}
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    {tSettings('school.modules.certificates.customLogoHint')}
                  </p>
                </div>

                {/* Signature image upload */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    {tSettings('school.modules.certificates.signatureImageLabel')}
                  </label>
                  <ImageUploadInput
                    value={settings.signatureImageUrl || ''}
                    onChange={(url) => handleSettingChange('signatureImageUrl', url || null)}
                    entityType="tenant"
                    entityId={tenantId}
                    field="signatureImage"
                    showPreview={true}
                    compact={true}
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    {tSettings('school.modules.certificates.signatureImageHint')}
                  </p>
                </div>
              </div>

              {/* Signature text input */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  {tSettings('school.modules.certificates.signatureTextLabel')}
                </label>
                <textarea
                  value={localSignatureText}
                  onChange={(e) => setLocalSignatureText(e.target.value)}
                  onBlur={() => {
                    if (localSignatureText !== settings.signatureText) {
                      handleSettingChange('signatureText', localSignatureText)
                    }
                  }}
                  disabled={saving}
                  placeholder={tSettings('school.modules.certificates.signatureTextPlaceholder')}
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none"
                />
                <p className="text-xs text-slate-500 mt-1">
                  {tSettings('school.modules.certificates.signatureTextHint')}
                </p>
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  )
}

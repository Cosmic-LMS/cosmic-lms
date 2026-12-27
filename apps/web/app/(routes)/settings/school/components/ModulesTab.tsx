'use client'

import React from 'react'
import { Loader2, ClipboardCheck, Flame } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { FeatureFlag } from '@/app/types'
import { FEATURE_FLAG_KEYS } from '@/app/api/settings'
import { ContentBlocksSection } from './ContentBlocksSection'
import { CertificatesSection } from './CertificatesSection'
import { FeatureFlagToggle } from './FeatureFlagToggle'

interface ModulesTabProps {
  flags: FeatureFlag[]
  isLoading: boolean
  isSaving: boolean
  onToggle: (key: string, enabled: boolean) => Promise<void>
  tenantId: string
}

export function ModulesTab({ flags, isLoading, isSaving, onToggle, tenantId }: ModulesTabProps) {
  const tSettings = useTranslations('settings')
  const getFlag = (key: string) => flags.find((f) => f.key === key)
  const homeworkFlag = getFlag(FEATURE_FLAG_KEYS.HOMEWORK)
  const gamificationFlag = getFlag(FEATURE_FLAG_KEYS.GAMIFICATION_DRIVE)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* Homework Module */}
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-6">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <span className="text-emerald-400"><ClipboardCheck className="w-5 h-5" /></span>
            {tSettings('school.modules.homework.title')}
          </h2>
          <p className="text-slate-400 text-sm mt-1">{tSettings('school.modules.homework.description')}</p>
        </div>

        {homeworkFlag && (
          <FeatureFlagToggle
            flag={homeworkFlag}
            icon={<ClipboardCheck className="w-5 h-5" />}
            title={tSettings('school.modules.homework.toggle')}
            description={tSettings('school.modules.homework.toggleDescription')}
            onToggle={onToggle}
            isSaving={isSaving}
          />
        )}
      </div>

      {/* Content Blocks Module */}
      <ContentBlocksSection
        flags={flags}
        onToggle={onToggle}
        isSaving={isSaving}
      />

      {/* Gamification Module */}
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-6">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <span className="text-orange-400"><Flame className="w-5 h-5" /></span>
            {tSettings('school.modules.gamification.title')}
          </h2>
          <p className="text-slate-400 text-sm mt-1">{tSettings('school.modules.gamification.description')}</p>
        </div>

        {gamificationFlag && (
          <FeatureFlagToggle
            flag={gamificationFlag}
            icon={<Flame className="w-5 h-5" />}
            title={tSettings('school.modules.gamification.toggle')}
            description={tSettings('school.modules.gamification.toggleDescription')}
            onToggle={onToggle}
            isSaving={isSaving}
          />
        )}
      </div>

      {/* Certificates Module */}
      <CertificatesSection
        flags={flags}
        onToggle={onToggle}
        isSaving={isSaving}
        tenantId={tenantId}
      />
    </div>
  )
}

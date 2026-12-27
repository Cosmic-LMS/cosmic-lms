'use client'

import React from 'react'
import { BrandingSettings } from '@/app/api/settings'
import { BrandingSection } from './BrandingSection'
import { AccessSection } from './AccessSection'
import { EmailSection } from './EmailSection'
import { BunnySection } from './BunnySection'
import { StorageSection } from './StorageSection'
import { AnalyticsSection } from './AnalyticsSection'
import { ChatWidgetSection } from './ChatWidgetSection'
import { TelegramSection } from './TelegramSection'
import { SupportBotSection } from './SupportBotSection'
import { AuthenticationSection } from './AuthenticationSection'
import { CollapsibleSection } from './CollapsibleSection'
import { KeyRound, Mail, Video, HardDrive, BarChart3, MessageSquareCode, Send, Bot } from 'lucide-react'
import { useTranslations } from 'next-intl'

interface GeneralTabProps {
  brandingForm: BrandingSettings
  setBrandingForm: React.Dispatch<React.SetStateAction<BrandingSettings>>
  onSaveBranding: () => Promise<void>
  onResetBranding: () => Promise<void>
  isBrandingSaving: boolean
  brandingStatus: 'idle' | 'saving' | 'saved' | 'error'
  isCloudEdition: boolean
  tenantId: string
}

export function GeneralTab({
  brandingForm,
  setBrandingForm,
  onSaveBranding,
  onResetBranding,
  isBrandingSaving,
  brandingStatus,
  isCloudEdition,
  tenantId
}: GeneralTabProps) {
  const t = useTranslations('settings')

  return (
    <div className="space-y-6">
      {/* Core settings — always visible */}
      <BrandingSection
        brandingForm={brandingForm}
        setBrandingForm={setBrandingForm}
        onSave={onSaveBranding}
        onReset={onResetBranding}
        isSaving={isBrandingSaving}
        status={brandingStatus}
        tenantId={tenantId}
        isCloudEdition={isCloudEdition}
      />

      <AccessSection
        brandingForm={brandingForm}
        setBrandingForm={setBrandingForm}
      />

      {/* Integrations — collapsible */}
      <div className="space-y-2">
      <CollapsibleSection
        title={t('school.oauth.title')}
        icon={<KeyRound className="w-4 h-4" />}
        description={t('school.oauth.description')}
      >
        <AuthenticationSection />
      </CollapsibleSection>

      <CollapsibleSection
        title={t('school.email.title')}
        icon={<Mail className="w-4 h-4" />}
      >
        <EmailSection isCloudEdition={isCloudEdition} />
      </CollapsibleSection>

      {/* Bunny is unreachable from Russia: RU region builds have no Bunny
          (VIDEO_DRIVER=s3, /cloud/video answers 503). Lesson videos there are
          uploaded to the region's S3 bucket from the lesson editor instead. */}
      {process.env.NEXT_PUBLIC_REGION !== 'ru' && (
        <CollapsibleSection
          title={t('school.bunny.title')}
          icon={<Video className="w-4 h-4" />}
        >
          <BunnySection isCloudEdition={isCloudEdition} />
        </CollapsibleSection>
      )}

      {!isCloudEdition && (
        <CollapsibleSection
          title={t('school.storage.title')}
          icon={<HardDrive className="w-4 h-4" />}
        >
          <StorageSection />
        </CollapsibleSection>
      )}

      <CollapsibleSection
        title={t('school.analytics.title')}
        icon={<BarChart3 className="w-4 h-4" />}
      >
        <AnalyticsSection />
      </CollapsibleSection>

      <CollapsibleSection
        title={t('school.chatWidget.title')}
        icon={<MessageSquareCode className="w-4 h-4" />}
      >
        <ChatWidgetSection />
      </CollapsibleSection>

      <CollapsibleSection
        title={t('school.telegram.title')}
        description={t('school.telegram.description')}
        icon={<Send className="w-4 h-4" />}
      >
        <TelegramSection />
      </CollapsibleSection>

      <CollapsibleSection
        title={t('school.supportBot.title')}
        description={t('school.supportBot.description')}
        icon={<Bot className="w-4 h-4" />}
      >
        <SupportBotSection />
      </CollapsibleSection>
      </div>
    </div>
  )
}

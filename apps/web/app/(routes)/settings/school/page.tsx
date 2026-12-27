'use client'

import React, { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { ViewState } from '@/app/types'
import { useRouter, useSearchParams } from 'next/navigation'
import { School, ArrowLeft, AlertCircle } from 'lucide-react'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { useSchoolSettingsData } from '@/app/hooks/useSchoolSettingsData'
import Loader from '@/app/components/Loader'
import { authFetch } from '@/lib/auth-fetch'
import { FEATURE_FLAG_KEYS } from '@/app/api/settings'
import { SchoolTabs, TabId, GeneralTab, ModulesTab, ProjectsTab, DatabasesTab, TeamTab, SaveStatus } from './components'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'
const isCloudEdition = process.env.NEXT_PUBLIC_CLOUD_EDITION === 'true'

/** Hook to dynamically load PaymentsTab from the payments plugin. */
function usePaymentsPlugin() {
  const [Tab, setTab] = useState<React.ComponentType<any> | null>(null)
  const [available, setAvailable] = useState<boolean | null>(null) // null = loading

  useEffect(() => {
    import(`@payments/web/components/PaymentsTab`)
      .then(mod => {
        if (mod.PaymentsTab) {
          setTab(() => mod.PaymentsTab)
          setAvailable(true)
        } else {
          setAvailable(false)
        }
      })
      .catch(() => setAvailable(false))
  }, [])

  return { Tab, available }
}

/** Hook to dynamically load AiTab from the AI module (absent in community builds). */
function useAiPlugin() {
  const [Tab, setTab] = useState<React.ComponentType<any> | null>(null)
  const [available, setAvailable] = useState<boolean | null>(null) // null = loading

  useEffect(() => {
    import(`@ai/web/components/AiTab`)
      .then(mod => {
        if (mod.AiTab) {
          setTab(() => mod.AiTab)
          setAvailable(true)
        } else {
          setAvailable(false)
        }
      })
      .catch(() => setAvailable(false))
  }, [])

  return { Tab, available }
}

export default function SchoolSettingsPage() {
  const tSettings = useTranslations('settings')
  const router = useRouter()
  const searchParams = useSearchParams()
  const view = ViewState.SCHOOL_SETTINGS
  const { userDetails, handleLogout, isLoading: authLoading, canRender } = useProtectedPage()
  const { navigate } = useViewNavigation()
  const tPayments = useTranslations('payments')
  const { Tab: PaymentsTabComponent, available: paymentsAvailable } = usePaymentsPlugin()
  const { Tab: AiTabComponent, available: aiAvailable } = useAiPlugin()

  // Tab state
  const initialTab = (searchParams.get('tab') as TabId) || 'general'
  const [activeTab, setActiveTab] = useState<TabId>(initialTab)

  const isAdmin = userDetails?.roles?.includes('admin') ?? false

  const {
    flags,
    isLoading,
    isSaving,
    saveStatus,
    handleToggleFlag,
    brandingForm,
    setBrandingForm,
    isBrandingSaving,
    brandingStatus,
    handleSaveBranding,
    handleResetBranding
  } = useSchoolSettingsData({ canRender, isAdmin })

  // Redirect from projects tab if homework is disabled
  const isHomeworkEnabled = flags.some(f => f.key === FEATURE_FLAG_KEYS.HOMEWORK && f.enabled)
  useEffect(() => {
    if (activeTab === 'projects' && !isHomeworkEnabled && flags.length > 0) {
      handleTabChange('modules')
    }
  }, [activeTab, isHomeworkEnabled, flags.length])

  // Update URL when tab changes
  const handleTabChange = (tab: TabId) => {
    setActiveTab(tab)
    const url = new URL(window.location.href)
    url.searchParams.set('tab', tab)
    router.replace(url.pathname + url.search, { scroll: false })
  }

  if (authLoading) {
    return <Loader />
  }

  if (!canRender || !userDetails) {
    return null
  }

  if (!isAdmin) {
    router.push('/dashboard')
    return null
  }

  return (
    <MainLayout
      currentView={view}
      onNavigate={navigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails.firstName || userDetails.email}
      userEmail={userDetails.email}
      userRoles={userDetails.roles || []}
      onLogout={handleLogout}
    >
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push('/dashboard')}
            className="p-2 rounded-lg bg-[var(--cosmic-bg-card)]/50 border border-slate-800 hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-slate-400" />
          </button>
          <div className="flex items-center gap-3">
            <School className="w-8 h-8 text-indigo-400" />
            <div>
              <h1 className="text-3xl font-bold text-white">{tSettings('school.title')}</h1>
              <p className="text-slate-400">{tSettings('school.description')}</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <SchoolTabs
          activeTab={activeTab}
          onTabChange={handleTabChange}
          showProjectsTab={isHomeworkEnabled}
          showDatabasesTab={flags.some(f => f.key === FEATURE_FLAG_KEYS.CONTENT_BLOCK_SQL_TASK && f.enabled)}
          showPaymentsTab={paymentsAvailable === true}
          showAiTab={aiAvailable === true}
        />

        {/* Save Status (for modules tab) */}
        {activeTab === 'modules' && <SaveStatus status={saveStatus} />}

        {/* Tab Content */}
        <div className="mt-6">
          {activeTab === 'general' && userDetails && (
            <GeneralTab
              brandingForm={brandingForm}
              setBrandingForm={setBrandingForm}
              onSaveBranding={handleSaveBranding}
              onResetBranding={handleResetBranding}
              isBrandingSaving={isBrandingSaving}
              brandingStatus={brandingStatus}
              isCloudEdition={isCloudEdition}
              tenantId={userDetails.tenantId}
            />
          )}

          {activeTab === 'modules' && (
            <ModulesTab
              flags={flags}
              isLoading={isLoading}
              isSaving={isSaving}
              onToggle={handleToggleFlag}
              tenantId={userDetails.tenantId}
            />
          )}

          {activeTab === 'projects' && <ProjectsTab />}

          {activeTab === 'databases' && <DatabasesTab />}

          {activeTab === 'team' && <TeamTab currentUserId={userDetails?.id} />}

          {activeTab === 'payments' && PaymentsTabComponent && (
            <PaymentsTabComponent
              apiUrl={API_URL}
              authFetch={authFetch}
              t={(key: string) => tPayments(key)}
              tSave={tPayments('save')}
            />
          )}

          {activeTab === 'ai' && AiTabComponent && (
            <AiTabComponent apiUrl={API_URL} authFetch={authFetch} />
          )}
        </div>

        {/* Info Card (only on modules tab) */}
        {activeTab === 'modules' && (
          <div className="bg-indigo-950/30 border border-indigo-500/20 rounded-2xl p-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-indigo-400 mt-0.5" />
              <div>
                <h3 className="font-medium text-indigo-300">{tSettings('school.infoTitle')}</h3>
                <p className="text-sm text-indigo-200/70 mt-1">
                  {tSettings('school.infoDescription')}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  )
}

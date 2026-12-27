'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations, useLocale } from 'next-intl'
import { ViewState, Course } from '@/app/types'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { Library } from '@/app/components/library/Library'
import { useDashboardData } from '@/app/hooks/useDashboardData'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import Loader from '@/app/components/Loader'
import { LibrarySkeleton, LoadErrorState } from '@/app/components/ui/LoadingState'
import CertificateAutoDownload from '@/app/components/certificates/CertificateAutoDownload'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

export default function LibraryPage() {
  const t = useTranslations('common')
  const locale = useLocale()
  const { data, actions, auth, retryLoad, certToDownload, setCertToDownload, setGeneratingCertificateFor } = useDashboardData()
  const { navigate } = useViewNavigation()

  const handleCertDownloadComplete = useCallback(() => {
    setCertToDownload(null)
    setGeneratingCertificateFor(null)
  }, [setCertToDownload, setGeneratingCertificateFor])

  // Purchase modal state — loaded from payments plugin
  const [modalCourse, setModalCourse] = useState<Course | null>(null)
  const buyHandlerRef = useRef<((courseId: number, provider: string) => Promise<void>) | null>(null)
  const PurchaseModalRef = useRef<React.ComponentType<any> | null>(null)
  const [providerOrder, setProviderOrder] = useState<string[]>([])
  const [providerLabels, setProviderLabels] = useState<Record<string, string>>({})

  useEffect(() => {
    Promise.all([
      import(`@payments/web/components/PurchaseModal`),
      import(`@payments/web/checkout`),
      import('@/lib/auth-fetch'),
    ]).then(([modalMod, checkoutMod, authMod]) => {
      PurchaseModalRef.current = modalMod.PurchaseModal
      buyHandlerRef.current = checkoutMod.createCheckoutHandler(authMod.authFetch, API_URL)
      authMod.authFetch(`${API_URL}/payments/providers`)
        .then((r: Response) => r.ok ? r.json() : null)
        .then((data: any) => {
          if (data?.providers) setProviderOrder(data.providers)
          if (data?.labels) setProviderLabels(data.labels)
        })
        .catch(() => {})
    }).catch(() => {})
  }, [])

  const handleLockedCourseClick = useCallback((course: Course) => {
    if (PurchaseModalRef.current && providerOrder.length > 0) {
      setModalCourse(course)
    }
  }, [providerOrder])

  const handleBuy = useCallback(async (courseId: number, provider: string) => {
    if (!buyHandlerRef.current) return
    await buyHandlerRef.current(courseId, provider)
  }, [])

  if (auth.isLoading) {
    return <Loader />
  }

  if (!auth.canRender || !auth.userDetails) {
    return null
  }

  const Modal = PurchaseModalRef.current

  return (
    <MainLayout
      currentView={ViewState.LIBRARY}
      onNavigate={navigate}
      userName={auth.userDetails.firstName || auth.userDetails.email}
      userEmail={auth.userDetails.email}
      userRoles={auth.userDetails.roles || []}
      avatarUrl={auth.userDetails?.avatarUrl}
      onLogout={auth.handleLogout}
    >
      {data.loading ? (
        <LibrarySkeleton />
      ) : data.loadError ? (
        <LoadErrorState
          errorType={data.errorType}
          title={t('loadError')}
          description={t('loadErrorDescription')}
          retryLabel={t('retry')}
          onRetry={retryLoad}
        />
      ) : (
        <div className="animate-fade-in">
          <Library
            courses={data.courses}
            professions={data.professions}
            onStartCourse={actions.handleStartCourse}
            onLockedCourseClick={providerOrder.length > 0 ? handleLockedCourseClick : undefined}
            certificateSettings={data.certificateSettings ? {
              enabled: data.certificateSettings.enabled && data.isCertificatesEnabled,
              minProgressPercent: data.certificateSettings.minProgressPercent,
              allowStudentGeneration: data.certificateSettings.allowStudentGeneration
            } : undefined}
            existingCertificates={data.existingCertificates}
            onGenerateCertificate={actions.handleGenerateCertificate}
            generatingCertificateFor={data.generatingCertificateFor}
          />
        </div>
      )}

      {/* Hidden certificate template for PDF generation */}
      <CertificateAutoDownload
        cert={certToDownload}
        fallbackSchoolName={data.branding.schoolName}
        locale={locale}
        onComplete={handleCertDownloadComplete}
      />

      {/* Purchase modal — rendered via portal, component from payments plugin */}
      {modalCourse && Modal && typeof document !== 'undefined' && createPortal(
        <Modal
          course={modalCourse}
          onClose={() => setModalCourse(null)}
          onBuy={handleBuy}
          providerOrder={providerOrder}
          providerLabels={providerLabels}
          t={(key: string) => t(key)}
        />,
        document.body,
      )}
    </MainLayout>
  )
}

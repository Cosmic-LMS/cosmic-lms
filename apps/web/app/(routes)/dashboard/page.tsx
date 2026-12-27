'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { Dashboard } from '@/app/components/dashboard/Dashboard'
import { ViewState, Course } from '@/app/types'
import { getCoursesWithProgress, getProfessions, getUserActivity, ActivityResponse } from '@/app/api/courses'
import { getOnboardingProgress, OnboardingProgressData } from '@/app/api/settings'
import { getCertificateSettings, getMyCertificates, generateCertificate, CertificateSettings, Certificate, CertificateData } from '@/app/api/certificates'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { useFeatureFlag, FEATURE_FLAG_KEYS } from '@/app/contexts/FeatureFlagsContext'
import { useSchoolSettings } from '@/app/contexts/SchoolSettingsContext'
import { useCertificateGenerator } from '@/app/hooks/useCertificateGenerator'
import CertificateTemplate from '@/app/components/certificates/CertificateTemplate'
import Loader from '@/app/components/Loader'
import { DashboardSkeleton, LoadErrorState } from '@/app/components/ui/LoadingState'
import { ApiError, type ApiErrorType } from '@/lib/auth-fetch'
import { withReturnUrl } from '@/app/lib/return-url'
import { AnnouncementBanner } from '@/app/components/AnnouncementBanner'

export default function DashboardPage() {
  const router = useRouter()
  const locale = useLocale()
  const t = useTranslations('dashboard')
  const tCommon = useTranslations('common')
  const { userDetails, handleLogout, isLoading, canRender } = useProtectedPage()
  const { navigate } = useViewNavigation()
  const isCertificatesEnabled = useFeatureFlag(FEATURE_FLAG_KEYS.CERTIFICATES)
  const { branding } = useSchoolSettings()
  const { certRef, generate: generatePdf } = useCertificateGenerator()

  const [view] = useState<ViewState>(ViewState.DASHBOARD)
  const [courses, setCourses] = useState<Course[]>([])
  const [professions, setProfessions] = useState<any[]>([])
  const [activityData, setActivityData] = useState<ActivityResponse>({ activity: [], startDate: null })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [errorType, setErrorType] = useState<ApiErrorType | null>(null)
  const [onboardingProgress, setOnboardingProgress] = useState<OnboardingProgressData | null>(null)

  // Certificate state
  const [certificateSettings, setCertificateSettings] = useState<CertificateSettings | null>(null)
  const [existingCertificates, setExistingCertificates] = useState<Set<number>>(new Set())
  const [generatingCertificateFor, setGeneratingCertificateFor] = useState<number | null>(null)
  const [certToDownload, setCertToDownload] = useState<{
    certificate: Certificate
    settings: CertificateData
  } | null>(null)

  const fetchedForUserRef = React.useRef<string | null>(null)

  useEffect(() => {
    if (userDetails && fetchedForUserRef.current !== userDetails.id) {
      fetchedForUserRef.current = userDetails.id
      loadCourses(userDetails.id)
      if (userDetails.roles?.includes('admin')) {
        loadOnboardingProgress()
      }
      loadCertificateData()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userDetails])

  const loadOnboardingProgress = async () => {
    try {
      const progress = await getOnboardingProgress()
      setOnboardingProgress(progress)
    } catch {
      // Silently fail - onboarding is optional
    }
  }

  const loadCertificateData = async () => {
    try {
      const [settings, myCerts] = await Promise.all([
        getCertificateSettings().catch(() => null),
        getMyCertificates().catch(() => [])
      ])
      if (settings) {
        setCertificateSettings(settings)
      }
      // Build set of courseIds that already have certificates
      const certCourseIds = new Set(myCerts.map(c => c.courseId))
      setExistingCertificates(certCourseIds)
    } catch (error) {
      console.error('Error loading certificate data:', error)
    }
  }

  const handleGenerateCertificate = async (courseId: number) => {
    if (generatingCertificateFor) return // Already generating

    setGeneratingCertificateFor(courseId)
    try {
      const result = await generateCertificate(courseId, locale)

      // Add to existing certificates set
      setExistingCertificates(prev => new Set([...prev, courseId]))

      // Set certificate data for PDF download
      setCertToDownload({
        certificate: result.certificate,
        settings: result.settings
      })
    } catch (error) {
      console.error('Error generating certificate:', error)
      alert(error instanceof Error ? error.message : 'Error generating certificate')
      setGeneratingCertificateFor(null)
    }
  }

  // Generate PDF after certificate is created
  useEffect(() => {
    if (!certToDownload) return

    let cancelled = false
    requestAnimationFrame(() => {
      if (cancelled) return

      setTimeout(async () => {
        if (cancelled) return

        if (!certRef.current) {
          console.error('[Dashboard] certRef.current is null!')
          setGeneratingCertificateFor(null)
          setCertToDownload(null)
          return
        }

        try {
          await generatePdf({
            filename: `certificate-${certToDownload.certificate.code}`
          })
        } catch (err) {
          console.error('[Dashboard] PDF generation failed:', err)
        }

        setCertToDownload(null)
        setGeneratingCertificateFor(null)
      }, 500)
    })

    return () => { cancelled = true }
  }, [certToDownload, generatePdf])

  const handleDismissOnboarding = () => {
    setOnboardingProgress(prev => prev ? { ...prev, isDismissed: true } : null)
  }

  const loadCourses = async (userId: string) => {
    try {
      setLoading(true)
      setLoadError(false)
      setErrorType(null)
      const [coursesData, professionsData, activityResponse] = await Promise.all([
        getCoursesWithProgress(userId),
        getProfessions(),
        getUserActivity(userId)
      ])

      // Override isEnrolled for Admins and Teachers so they can access content without enrollment
      const isStaff = userDetails?.roles.includes('admin') || userDetails?.roles.includes('teacher');

      const processedCourses = coursesData.map(course => {
        if (isStaff) {
          return { ...course, isEnrolled: true };
        }
        return course;
      });

      setCourses(processedCourses)
      setProfessions(professionsData)
      setActivityData(activityResponse)
    } catch (error) {
      console.error('Error loading courses:', error)
      if (error instanceof ApiError && error.type === 'auth') {
        router.push(withReturnUrl('/login?auth_error=1'))
        return
      }
      setLoadError(true)
      setErrorType(error instanceof ApiError ? error.type : 'network')
    } finally {
      setLoading(false)
    }
  }

  // Purchase modal — loaded from payments plugin
  const [modalCourse, setModalCourse] = useState<Course | null>(null)
  const buyHandlerRef = useRef<((courseId: number, provider: string) => Promise<void>) | null>(null)
  const PurchaseModalRef = useRef<React.ComponentType<any> | null>(null)
  const [providerOrder, setProviderOrder] = useState<string[]>([])
  const [providerLabels, setProviderLabels] = useState<Record<string, string>>({})

  useEffect(() => {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'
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
    if (PurchaseModalRef.current && providerOrder.length > 0) setModalCourse(course)
  }, [providerOrder])

  const handleBuy = useCallback(async (courseId: number, provider: string) => {
    if (buyHandlerRef.current) await buyHandlerRef.current(courseId, provider)
  }, [])

  const handleStartCourse = (courseId: number) => {
    console.log('Starting course:', courseId)
    const course = courses.find(c => c.id === courseId)

    if (course && course.resumeLessonId) {
      if (course.slug && course.resumeLessonSlug) {
        router.push(`/course/${course.slug}/lesson/${course.resumeLessonSlug}`)
      } else {
        router.push(`/lesson/${course.resumeLessonId}`)
      }
    } else {
      console.error('No resume lesson found for course:', courseId)
    }
  }

  const handleNavigateToLibrary = () => {
    router.push('/library')
  }

  const handleNavigateToEditor = () => {
    router.push('/editor')
  }

  const isStaff = userDetails?.roles?.includes('admin') || userDetails?.roles?.includes('teacher') || false

  if (isLoading) {
    return <Loader />
  }

  if (!canRender || !userDetails) {
    return null // Will redirect in useEffect
  }

  return (
    <MainLayout
      currentView={view}
      onNavigate={navigate}
      userName={userDetails.firstName || userDetails.email}
      userEmail={userDetails.email}
      userRoles={userDetails.roles || []}
      avatarUrl={userDetails?.avatarUrl}
      onLogout={handleLogout}
    >
      {loading ? (
        <DashboardSkeleton />
      ) : loadError ? (
        <LoadErrorState
          errorType={errorType}
          title={t('loadError')}
          description={t('loadErrorDescription')}
          retryLabel={t('retry')}
          onRetry={() => userDetails && loadCourses(userDetails.id)}
        />
      ) : (
        <div className="animate-fade-in">
          <AnnouncementBanner />
          <Dashboard
            courses={courses}
            professions={professions}
            onStartCourse={handleStartCourse}
            onLockedCourseClick={providerOrder.length > 0 ? handleLockedCourseClick : undefined}
            onNavigateToLibrary={handleNavigateToLibrary}
            onNavigateToEditor={handleNavigateToEditor}
            onboardingProgress={onboardingProgress}
            onDismissOnboarding={handleDismissOnboarding}
            isStaff={isStaff}
            certificateSettings={certificateSettings ? {
              enabled: certificateSettings.enabled && isCertificatesEnabled,
              minProgressPercent: certificateSettings.minProgressPercent,
              allowStudentGeneration: certificateSettings.allowStudentGeneration
            } : undefined}
            existingCertificates={existingCertificates}
            onGenerateCertificate={handleGenerateCertificate}
            generatingCertificateFor={generatingCertificateFor}
          />
        </div>
      )}

      {/* Hidden certificate template for PDF generation */}
      {certToDownload && (
        <div style={{
          position: 'fixed',
          left: '-9999px',
          top: 0,
          width: '842px',
          height: '1191px',
          overflow: 'hidden'
        }}>
          <CertificateTemplate
            ref={certRef}
            studentName={certToDownload.certificate.studentName}
            courseName={certToDownload.certificate.courseName}
            issueDate={new Date(certToDownload.certificate.issuedAt)}
            certificateCode={certToDownload.certificate.code}
            schoolName={certToDownload.settings.schoolName || branding.schoolName}
            schoolLogo={certToDownload.settings.schoolLogo}
            signatureType={certToDownload.settings.signatureType}
            signatureText={certToDownload.settings.signatureText || null}
            signatureImageUrl={certToDownload.settings.signatureImageUrl}
            illustration={certToDownload.settings.illustrationUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={certToDownload.settings.illustrationUrl} alt="" style={{ width: 240, height: 'auto', maxHeight: 360 }} />
            ) : undefined}
            locale={locale}
          />
        </div>
      )}
      {/* Purchase modal from payments plugin */}
      {modalCourse && PurchaseModalRef.current && typeof document !== 'undefined' && createPortal(
        React.createElement(PurchaseModalRef.current, {
          course: modalCourse,
          onClose: () => setModalCourse(null),
          onBuy: handleBuy,
          providerOrder,
          providerLabels,
          t: (key: string) => tCommon(key),
        }),
        document.body,
      )}
    </MainLayout>
  )
}

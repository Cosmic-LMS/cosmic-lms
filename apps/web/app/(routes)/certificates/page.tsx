'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { useFeatureFlag, FEATURE_FLAG_KEYS } from '@/app/contexts/FeatureFlagsContext'
import { useSchoolSettings } from '@/app/contexts/SchoolSettingsContext'
import Loader from '@/app/components/Loader'
import { ViewState } from '@/app/types'
import { getMyCertificates, getCertificateData, Certificate, CertificateData } from '@/app/api/certificates'
import { Award, Download, ExternalLink, AlertCircle } from 'lucide-react'
import { ListSkeleton } from '@/app/components/ui/LoadingState'
import CertificateTemplate from '@/app/components/certificates/CertificateTemplate'
import { useCertificateGenerator } from '@/app/hooks/useCertificateGenerator'

export default function CertificatesPage() {
  const router = useRouter()
  const t = useTranslations('certificates')
  const locale = useLocale()
  const { userDetails, handleLogout, isLoading, canRender } = useProtectedPage()
  const { navigate } = useViewNavigation()
  const isCertificatesEnabled = useFeatureFlag(FEATURE_FLAG_KEYS.CERTIFICATES)
  const { branding } = useSchoolSettings()

  const [certificates, setCertificates] = useState<Certificate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [downloadingCert, setDownloadingCert] = useState<{
    certificate: Certificate
    data: CertificateData
  } | null>(null)

  const { certRef, generate, isGenerating } = useCertificateGenerator()

  // Redirect if certificates module is disabled
  useEffect(() => {
    if (isCertificatesEnabled === false) {
      router.push('/dashboard')
    }
  }, [isCertificatesEnabled, router])

  useEffect(() => {
    if (userDetails && isCertificatesEnabled !== false) {
      loadCertificates()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userDetails, isCertificatesEnabled])

  const loadCertificates = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await getMyCertificates()
      setCertificates(data)
    } catch (err) {
      setError(t('errorLoading'))
      console.error('Error loading certificates:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleDownload = async (cert: Certificate) => {
    try {
      // Load full certificate data from API
      const { data } = await getCertificateData(cert.courseId)

      // Set data for rendering
      setDownloadingCert({ certificate: cert, data })
    } catch (err) {
      console.error('Error downloading certificate:', err)
    }
  }

  // Generate PDF after certificate template is rendered
  useEffect(() => {
    if (!downloadingCert) return

    let cancelled = false

    // Wait for render and images to load
    requestAnimationFrame(() => {
      if (cancelled) return

      setTimeout(async () => {
        if (cancelled || !certRef.current) {
          setDownloadingCert(null)
          return
        }

        try {
          const filename = `certificate-${downloadingCert.certificate.code}`
          await generate({ filename, format: 'pdf' })
        } catch (err) {
          console.error('Error generating PDF:', err)
        }

        setDownloadingCert(null)
      }, 500)
    })

    return () => { cancelled = true }
  }, [downloadingCert, generate, certRef])

  if (isLoading) {
    return <Loader />
  }

  if (!canRender || !userDetails || isCertificatesEnabled === false) {
    return null
  }

  return (
    <MainLayout
      currentView={ViewState.DASHBOARD}
      onNavigate={navigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails.firstName || userDetails.email}
      userEmail={userDetails.email}
      userRoles={userDetails.roles || []}
      onLogout={handleLogout}
    >
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-white mb-2 flex items-center gap-3">
            <Award className="w-7 h-7 text-amber-400" />
            {t('title')}
          </h1>
          <p className="text-slate-400">{t('subtitle')}</p>
        </div>

        {/* Content */}
        {loading ? (
          <div className="space-y-4">
            <ListSkeleton count={3} />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center min-h-[40vh] text-center">
            <AlertCircle className="w-12 h-12 text-red-400 mb-4" />
            <p className="text-red-400 mb-4">{error}</p>
            <button
              onClick={loadCertificates}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
            >
              {t('tryAgain')}
            </button>
          </div>
        ) : certificates.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[40vh] text-center">
            <Award className="w-16 h-16 text-slate-600 mb-4" />
            <h2 className="text-xl font-semibold text-white mb-2">{t('noCertificates')}</h2>
            <p className="text-slate-400 mb-6">{t('noCertificatesDescription')}</p>
            <button
              onClick={() => router.push('/dashboard')}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
            >
              {t('goToCourses')}
            </button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {certificates.map((cert) => (
              <div
                key={cert.id}
                className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6 hover:bg-slate-800/70 hover:border-slate-600/50 transition-all"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="p-2 bg-amber-500/10 rounded-lg">
                    <Award className="w-6 h-6 text-amber-400" />
                  </div>
                  <span className="text-xs text-slate-500 font-mono">{cert.code}</span>
                </div>

                <h3 className="text-lg font-semibold text-white mb-1 line-clamp-2">
                  {cert.courseName}
                </h3>
                <p className="text-slate-400 text-sm mb-4">{cert.studentName}</p>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500">
                    {new Date(cert.issuedAt).toLocaleDateString(locale, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => router.push(`/certificates/${cert.code}`)}
                      className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
                      title={t('view')}
                    >
                      <ExternalLink className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDownload(cert)}
                      disabled={downloadingCert?.certificate.id === cert.id || isGenerating}
                      className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-50"
                      title={t('download')}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Hidden certificate for PDF generation */}
        {downloadingCert && (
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
              studentName={downloadingCert.certificate.studentName}
              courseName={downloadingCert.certificate.courseName}
              issueDate={new Date(downloadingCert.certificate.issuedAt)}
              certificateCode={downloadingCert.certificate.code}
              schoolName={downloadingCert.data.schoolName || branding.schoolName}
              schoolLogo={downloadingCert.data.schoolLogo}
              signatureType={downloadingCert.data.signatureType}
              signatureText={downloadingCert.data.signatureText || null}
              signatureImageUrl={downloadingCert.data.signatureImageUrl}
              illustration={downloadingCert.data.illustrationUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={downloadingCert.data.illustrationUrl} alt="" style={{ width: 240, height: 'auto', maxHeight: 360 }} />
              ) : undefined}
              locale={downloadingCert.certificate.locale}
            />
          </div>
        )}
      </div>
    </MainLayout>
  )
}

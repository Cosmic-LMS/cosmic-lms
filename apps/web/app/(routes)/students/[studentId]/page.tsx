'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import { ArrowLeft, User, Award, ClipboardCheck } from 'lucide-react'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { useFeatureFlag, FEATURE_FLAG_KEYS } from '@/app/contexts/FeatureFlagsContext'
import { useSchoolSettings } from '@/app/contexts/SchoolSettingsContext'
import { StudentProfileSkeleton } from '@/app/components/ui/LoadingState'
import { ViewState } from '@/app/types'
import { batchUnenroll, getStudentById } from '@/app/api/students'
import CertificateTemplate from '@/app/components/certificates/CertificateTemplate'
import { useCertificateGenerator } from '@/app/hooks/useCertificateGenerator'

import { useStudentProfile, useCertificateOperations } from './hooks'
import {
  StudentProfileHeader,
  StudentStatsGrid,
  EnrollmentsTab,
  AssignmentsTab,
  ActivityTab,
  CertificatesTab,
} from './components'

type TabType = 'enrollments' | 'assignments' | 'activity' | 'certificates'

export default function StudentProfilePage() {
  const router = useRouter()
  const params = useParams()
  const studentId = params.studentId as string
  const t = useTranslations('students.profile')
  const tCommon = useTranslations('common')
  const locale = useLocale()

  const { userDetails, handleLogout, canRender } = useProtectedPage({
    allowedRoles: ['admin', 'teacher'],
    redirectTo: '/login',
    unauthorizedRedirect: '/',
  })
  const { navigate } = useViewNavigation()
  const isCertificatesEnabled = useFeatureFlag(FEATURE_FLAG_KEYS.CERTIFICATES)
  const { branding } = useSchoolSettings()
  const { certRef, generate: generatePdf } = useCertificateGenerator()

  const [activeTab, setActiveTab] = useState<TabType>('enrollments')

  // Load student data
  const { student, setStudent, activityData, isLoading } = useStudentProfile({
    studentId,
    canRender,
  })

  // Certificate operations
  const certOps = useCertificateOperations({
    studentId,
    student,
    branding,
    certRef,
    generatePdf,
    t,
  })

  // Load certificates when tab is activated
  useEffect(() => {
    if (activeTab === 'certificates' && certOps.certificates.length === 0 && !certOps.certificatesLoading) {
      certOps.loadCertificates()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  const handleUnenroll = async (enrollmentId: string, courseTitle: string) => {
    if (!student) return

    const confirmed = window.confirm(t('confirmUnenroll', { course: courseTitle }))
    if (!confirmed) return

    try {
      const enrollment = student.enrollments.find(e => e.id === enrollmentId)
      if (!enrollment) return

      await batchUnenroll([student.id], [enrollment.courseId])

      // Reload student data
      const response = await getStudentById(studentId)
      setStudent(response.student)
    } catch (error) {
      console.error('Error unenrolling:', error)
    }
  }

  if (!canRender) {
    return null
  }

  return (
    <MainLayout
      currentView={ViewState.DASHBOARD}
      onNavigate={navigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails?.firstName || userDetails?.email}
      userEmail={userDetails?.email}
      userRoles={userDetails?.roles || []}
      onLogout={handleLogout}
    >
      {isLoading ? (
        <StudentProfileSkeleton />
      ) : (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fade-in">
          {/* Back button */}
          <button
            onClick={() => router.push('/students')}
            className="flex items-center gap-2 text-slate-400 hover:text-white mb-6 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            {tCommon('back')}
          </button>

          {!student ? (
            <div className="text-center py-16">
              <User className="w-16 h-16 text-slate-600 mx-auto mb-4" />
              <p className="text-slate-400">Student not found</p>
            </div>
          ) : (
            <>
              <StudentProfileHeader student={student} t={t} />

              <StudentStatsGrid stats={student.stats} t={t} />

              {/* Tabs */}
              <div className="border-b border-slate-800 mb-6">
                <div className="flex gap-6 overflow-x-auto">
                  <button
                    onClick={() => setActiveTab('enrollments')}
                    className={`pb-3 text-sm font-medium transition-colors shrink-0 whitespace-nowrap ${
                      activeTab === 'enrollments'
                        ? 'text-indigo-400 border-b-2 border-indigo-400'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t('enrollments')}
                  </button>
                  <button
                    onClick={() => setActiveTab('assignments')}
                    className={`pb-3 text-sm font-medium transition-colors flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                      activeTab === 'assignments'
                        ? 'text-indigo-400 border-b-2 border-indigo-400'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    {t('assignments')}
                    {student.assignments.length > 0 && (
                      <span className="ml-1 px-1.5 py-0.5 rounded-full text-xs bg-slate-700 text-slate-300">
                        {student.assignments.length}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => setActiveTab('activity')}
                    className={`pb-3 text-sm font-medium transition-colors shrink-0 whitespace-nowrap ${
                      activeTab === 'activity'
                        ? 'text-indigo-400 border-b-2 border-indigo-400'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t('activity')}
                  </button>
                  {isCertificatesEnabled !== false && (
                    <button
                      onClick={() => setActiveTab('certificates')}
                      className={`pb-3 text-sm font-medium transition-colors flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                        activeTab === 'certificates'
                          ? 'text-indigo-400 border-b-2 border-indigo-400'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Award className="w-4 h-4" />
                      {t('certificates')}
                    </button>
                  )}
                </div>
              </div>

              {/* Tab content */}
              {activeTab === 'enrollments' && (
                <EnrollmentsTab
                  enrollments={student.enrollments}
                  onUnenroll={handleUnenroll}
                  t={t}
                />
              )}

              {activeTab === 'assignments' && (
                <AssignmentsTab
                  assignments={student.assignments}
                  locale={locale}
                  t={t}
                />
              )}

              {activeTab === 'activity' && (
                <ActivityTab
                  activityData={activityData}
                  recentActivity={student.recentActivity}
                  t={t}
                />
              )}

              {activeTab === 'certificates' && (
                <CertificatesTab
                  certificates={certOps.certificates}
                  certificatesLoading={certOps.certificatesLoading}
                  certSettings={certOps.certSettings}
                  issuingCert={certOps.issuingCert}
                  isSmtpConfigured={certOps.isSmtpConfigured}
                  downloadingCertIds={certOps.downloadingCertIds}
                  sendingEmailCertIds={certOps.sendingEmailCertIds}
                  availableCourses={certOps.getAvailableCoursesForCert()}
                  onIssueCertificate={certOps.handleIssueCertificate}
                  onDownloadCertificate={certOps.handleDownloadCertificate}
                  onSendCertificateEmail={certOps.handleSendCertificateEmail}
                  onDeleteCertificate={certOps.handleDeleteCertificate}
                  t={t}
                />
              )}
            </>
          )}
        </div>
      )}

      {/* Hidden certificate template for PDF generation (download or email) */}
      {certOps.currentRenderCert && (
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
            studentName={certOps.currentRenderCert.certificate.studentName}
            courseName={certOps.currentRenderCert.certificate.courseName}
            issueDate={new Date(certOps.currentRenderCert.certificate.issuedAt)}
            certificateCode={certOps.currentRenderCert.certificate.code}
            schoolName={certOps.currentRenderCert.settings.schoolName || branding.schoolName}
            schoolLogo={certOps.currentRenderCert.settings.schoolLogo}
            signatureType={certOps.currentRenderCert.settings.signatureType}
            signatureText={certOps.currentRenderCert.settings.signatureText || null}
            signatureImageUrl={certOps.currentRenderCert.settings.signatureImageUrl}
            illustration={certOps.currentRenderCert.settings.illustrationUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={certOps.currentRenderCert.settings.illustrationUrl} alt="" style={{ width: 240, height: 'auto', maxHeight: 360 }} />
            ) : undefined}
            locale={locale}
          />
        </div>
      )}
    </MainLayout>
  )
}

'use client'

import { useState } from 'react'
import { Award, Plus, Download, Mail, ExternalLink, Trash2, Loader2 } from 'lucide-react'
import { Certificate, CertificateSettings } from '@/app/api/certificates'
import { StudentDetails } from '@/app/api/students'

interface CertificatesTabProps {
  certificates: Certificate[]
  certificatesLoading: boolean
  certSettings: CertificateSettings | null
  issuingCert: boolean
  isSmtpConfigured: boolean
  downloadingCertIds: Set<string>
  sendingEmailCertIds: Set<string>
  availableCourses: StudentDetails['enrollments']
  onIssueCertificate: (courseId: number, bypassProgress: boolean) => Promise<boolean>
  onDownloadCertificate: (cert: Certificate) => void
  onSendCertificateEmail: (cert: Certificate) => void
  onDeleteCertificate: (cert: Certificate & { courseId: number }) => void
  t: (key: string, values?: Record<string, string | number>) => string
}

export function CertificatesTab({
  certificates,
  certificatesLoading,
  certSettings,
  issuingCert,
  isSmtpConfigured,
  downloadingCertIds,
  sendingEmailCertIds,
  availableCourses,
  onIssueCertificate,
  onDownloadCertificate,
  onSendCertificateEmail,
  onDeleteCertificate,
  t,
}: CertificatesTabProps) {
  const [showIssueForm, setShowIssueForm] = useState(false)
  const [selectedCourseForCert, setSelectedCourseForCert] = useState<number | null>(null)
  const [bypassProgress, setBypassProgress] = useState(false)

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-'
    return new Date(dateStr).toLocaleDateString()
  }

  const handleIssue = async () => {
    if (!selectedCourseForCert) return

    const success = await onIssueCertificate(selectedCourseForCert, bypassProgress)
    if (success) {
      setShowIssueForm(false)
      setSelectedCourseForCert(null)
      setBypassProgress(false)
    }
  }

  const selectedEnrollment = availableCourses.find(e => e.courseId === selectedCourseForCert)
  const minProgress = certSettings?.minProgressPercent || 80

  return (
    <div className="space-y-6">
      {/* Issue certificate form */}
      {showIssueForm ? (
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
          <h3 className="font-medium text-white mb-4">{t('issueCertificate')}</h3>

          <div className="space-y-4">
            {/* Course select */}
            <div>
              <label className="block text-sm text-slate-400 mb-2">
                {t('selectCourse')}
              </label>
              <select
                value={selectedCourseForCert || ''}
                onChange={(e) => setSelectedCourseForCert(e.target.value ? parseInt(e.target.value) : null)}
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">{t('selectCourse')}</option>
                {availableCourses.map((enrollment) => (
                  <option key={enrollment.courseId} value={enrollment.courseId}>
                    {enrollment.courseTitle} ({enrollment.progress}%)
                  </option>
                ))}
              </select>
            </div>

            {/* Show progress info */}
            {selectedCourseForCert && selectedEnrollment && (
              <div className="text-sm">
                {(() => {
                  const progress = selectedEnrollment.progress || 0
                  const isEligible = progress >= minProgress

                  return (
                    <div className={`p-3 rounded-lg ${isEligible ? 'bg-green-500/10 text-green-400' : 'bg-amber-500/10 text-amber-400'}`}>
                      <p>{t('currentProgress', { progress })}</p>
                      <p>{t('minProgressRequired', { min: minProgress })}</p>
                    </div>
                  )
                })()}
              </div>
            )}

            {/* Bypass progress checkbox */}
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={bypassProgress}
                onChange={(e) => setBypassProgress(e.target.checked)}
                className="rounded border-slate-600 text-indigo-600 focus:ring-indigo-500"
              />
              {t('bypassProgress')}
            </label>

            {/* Actions */}
            <div className="flex gap-3">
              <button
                onClick={handleIssue}
                disabled={!selectedCourseForCert || issuingCert}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {issuingCert && <Loader2 className="w-4 h-4 animate-spin" />}
                {issuingCert ? t('issuing') : t('issueCertificate')}
              </button>
              <button
                onClick={() => {
                  setShowIssueForm(false)
                  setSelectedCourseForCert(null)
                  setBypassProgress(false)
                }}
                className="px-4 py-2 text-slate-400 hover:text-white"
              >
                {t('cancel')}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setShowIssueForm(true)}
          disabled={availableCourses.length === 0}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus className="w-4 h-4" />
          {t('issueCertificate')}
        </button>
      )}

      {/* Certificates list */}
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg overflow-hidden">
        {certificatesLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
          </div>
        ) : certificates.length === 0 ? (
          <div className="text-center py-12 text-slate-400">
            <Award className="w-12 h-12 mx-auto mb-3 opacity-50" />
            {t('noCertificates')}
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {certificates.map((cert) => (
              <div key={cert.id} className="p-4 flex items-center justify-between hover:bg-slate-800/30">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-amber-500/20 rounded-lg flex items-center justify-center">
                    <Award className="w-5 h-5 text-amber-400" />
                  </div>
                  <div>
                    <h4 className="font-medium text-white">{cert.courseName}</h4>
                    <p className="text-sm text-slate-400">
                      {t('issuedOn', { date: formatDate(cert.issuedAt) })} · {cert.progressPercent}%
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 font-mono">{cert.code}</span>
                  <button
                    onClick={() => onDownloadCertificate(cert)}
                    disabled={downloadingCertIds.has(cert.id)}
                    className="p-2 text-slate-400 hover:text-indigo-400 transition-colors disabled:opacity-50"
                    title={t('downloadCertificate')}
                  >
                    {downloadingCertIds.has(cert.id) ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                  </button>
                  {isSmtpConfigured && (
                    <button
                      onClick={() => onSendCertificateEmail(cert)}
                      disabled={sendingEmailCertIds.has(cert.id)}
                      className="p-2 text-slate-400 hover:text-indigo-400 transition-colors disabled:opacity-50"
                      title={t('sendEmail')}
                    >
                      {sendingEmailCertIds.has(cert.id) ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Mail className="w-4 h-4" />
                      )}
                    </button>
                  )}
                  <a
                    href={`/certificates/${cert.code}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 text-slate-400 hover:text-indigo-400 transition-colors"
                    title={t('viewCertificate')}
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                  <button
                    onClick={() => onDeleteCertificate(cert)}
                    className="p-2 text-slate-400 hover:text-red-400 transition-colors"
                    title={t('deleteCertificate')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

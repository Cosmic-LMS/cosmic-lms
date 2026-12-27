'use client'

import { useState, useEffect, RefObject } from 'react'
import { useLocale } from 'next-intl'
import {
  getStudentCertificates,
  issueCertificate,
  deleteCertificate,
  sendCertificateEmail,
  Certificate,
  getCertificateSettings,
  CertificateSettings,
  CertificateData
} from '@/app/api/certificates'
import { getSmtpSettings } from '@/app/api/settings'
import { StudentDetails } from '@/app/api/students'
import { useToast } from '@/app/contexts/ToastContext'

interface QueueItem {
  certificate: Certificate
  settings: CertificateData
}

interface UseCertificateOperationsOptions {
  studentId: string
  student: StudentDetails | null
  branding: {
    schoolName: string
    schoolLogo?: string | null
  }
  certRef: RefObject<HTMLDivElement | null>
  generatePdf: (options: { filename: string; returnBase64?: boolean }) => Promise<string | null>
  t: (key: string, values?: Record<string, string | number>) => string
}

interface UseCertificateOperationsResult {
  certificates: Certificate[]
  certificatesLoading: boolean
  certSettings: CertificateSettings | null
  issuingCert: boolean
  isSmtpConfigured: boolean
  downloadingCertIds: Set<string>
  sendingEmailCertIds: Set<string>
  currentRenderCert: QueueItem | null
  loadCertificates: () => Promise<void>
  handleIssueCertificate: (courseId: number, bypassProgress: boolean) => Promise<boolean>
  handleDownloadCertificate: (cert: Certificate) => void
  handleSendCertificateEmail: (cert: Certificate) => void
  handleDeleteCertificate: (cert: Certificate & { courseId: number }) => Promise<void>
  getAvailableCoursesForCert: () => StudentDetails['enrollments']
}

export function useCertificateOperations({
  studentId,
  student,
  branding,
  certRef,
  generatePdf,
  t,
}: UseCertificateOperationsOptions): UseCertificateOperationsResult {
  const locale = useLocale()
  const toast = useToast()

  // Certificates state
  const [certificates, setCertificates] = useState<Certificate[]>([])
  const [certificatesLoading, setCertificatesLoading] = useState(false)
  const [certSettings, setCertSettings] = useState<CertificateSettings | null>(null)
  const [issuingCert, setIssuingCert] = useState(false)
  const [isSmtpConfigured, setIsSmtpConfigured] = useState(false)

  // Download queue state
  const [downloadQueue, setDownloadQueue] = useState<QueueItem[]>([])
  const [currentDownload, setCurrentDownload] = useState<QueueItem | null>(null)
  const [downloadingCertIds, setDownloadingCertIds] = useState<Set<string>>(new Set())

  // Email queue state
  const [emailQueue, setEmailQueue] = useState<QueueItem[]>([])
  const [currentEmail, setCurrentEmail] = useState<QueueItem | null>(null)
  const [sendingEmailCertIds, setSendingEmailCertIds] = useState<Set<string>>(new Set())

  // Load certificates
  const loadCertificates = async () => {
    if (!studentId || certificatesLoading) return

    setCertificatesLoading(true)
    try {
      const [certs, settings, smtpConfig] = await Promise.all([
        getStudentCertificates(studentId),
        getCertificateSettings().catch(() => null),
        getSmtpSettings().catch(() => ({ configured: false }))
      ])
      setCertificates(certs)
      if (settings) setCertSettings(settings)
      setIsSmtpConfigured(smtpConfig.configured)
    } catch (error) {
      console.error('Error loading certificates:', error)
    } finally {
      setCertificatesLoading(false)
    }
  }

  // Build certificate settings for PDF generation
  const buildCertificateSettings = (cert: Certificate): CertificateData | null => {
    if (!certSettings) return null
    return {
      studentName: cert.studentName,
      courseName: cert.courseName,
      schoolName: branding.schoolName,
      schoolLogo: certSettings.customLogoUrl || branding.schoolLogo || null,
      signatureType: certSettings.signatureType,
      signatureText: certSettings.signatureText || undefined,
      signatureImageUrl: certSettings.signatureImageUrl || undefined,
      illustrationUrl: undefined
    }
  }

  // Get courses that don't have certificates yet
  const getAvailableCoursesForCert = () => {
    if (!student) return []
    const certCourseIds = new Set(certificates.map(c => c.courseId))
    return student.enrollments.filter(e => !certCourseIds.has(e.courseId))
  }

  // Issue certificate
  const handleIssueCertificate = async (courseId: number, bypassProgress: boolean): Promise<boolean> => {
    if (!courseId || !studentId) return false

    setIssuingCert(true)
    try {
      const result = await issueCertificate({
        studentId,
        courseId,
        locale,
        bypassProgress
      })

      // Add to list
      setCertificates(prev => [result.certificate, ...prev])

      // Add to download queue for automatic PDF download
      setDownloadingCertIds(prev => new Set(prev).add(result.certificate.id))
      setDownloadQueue(prev => [...prev, {
        certificate: result.certificate,
        settings: result.settings
      }])

      return true
    } catch (error) {
      console.error('Error issuing certificate:', error)
      toast.error(error instanceof Error ? error.message : 'Error issuing certificate')
      setIssuingCert(false)
      return false
    }
  }

  // Download certificate
  const handleDownloadCertificate = (cert: Certificate) => {
    if (!certSettings || !student) return
    if (downloadingCertIds.has(cert.id)) return

    const settings = buildCertificateSettings(cert)
    if (!settings) return

    setDownloadingCertIds(prev => new Set(prev).add(cert.id))
    setDownloadQueue(prev => [...prev, { certificate: cert, settings }])
  }

  // Send certificate email
  const handleSendCertificateEmail = (cert: Certificate) => {
    if (!certSettings || !student || !isSmtpConfigured) return
    if (sendingEmailCertIds.has(cert.id)) return

    const settings = buildCertificateSettings(cert)
    if (!settings) return

    setSendingEmailCertIds(prev => new Set(prev).add(cert.id))
    setEmailQueue(prev => [...prev, { certificate: cert, settings }])
  }

  // Delete certificate
  const handleDeleteCertificate = async (cert: Certificate & { courseId: number }) => {
    const confirmed = window.confirm(t('confirmDeleteCertificate', { course: cert.courseName }))
    if (!confirmed) return

    try {
      await deleteCertificate(cert.id)
      setCertificates(prev => prev.filter(c => c.id !== cert.id))
    } catch (error) {
      console.error('Error deleting certificate:', error)
      toast.error(error instanceof Error ? error.message : 'Error deleting certificate')
    }
  }

  // Process download queue - pick next item when current is done
  useEffect(() => {
    if (currentDownload || downloadQueue.length === 0) return
    const next = downloadQueue[0]
    if (!next) return
    setDownloadQueue(prev => prev.slice(1))
    setCurrentDownload(next)
  }, [currentDownload, downloadQueue])

  // Generate PDF for current download
  useEffect(() => {
    if (!currentDownload) return

    let cancelled = false
    requestAnimationFrame(() => {
      if (cancelled) return

      setTimeout(async () => {
        if (cancelled) return

        const certId = currentDownload.certificate.id

        if (!certRef.current) {
          setIssuingCert(false)
          setDownloadingCertIds(prev => {
            const next = new Set(prev)
            next.delete(certId)
            return next
          })
          setCurrentDownload(null)
          return
        }

        try {
          await generatePdf({
            filename: `certificate-${currentDownload.certificate.code}`
          })
        } catch (err) {
          console.error('[useCertificateOperations] PDF generation failed:', err)
        }

        setCurrentDownload(null)
        setIssuingCert(false)
        setDownloadingCertIds(prev => {
          const next = new Set(prev)
          next.delete(certId)
          return next
        })
      }, 500)
    })

    return () => { cancelled = true }
  }, [currentDownload, generatePdf, certRef])

  // Process email queue - pick next item when current is done
  useEffect(() => {
    if (currentEmail || emailQueue.length === 0) return
    const next = emailQueue[0]
    if (!next) return
    setEmailQueue(prev => prev.slice(1))
    setCurrentEmail(next)
  }, [currentEmail, emailQueue])

  // Generate PDF and send email for current item
  useEffect(() => {
    if (!currentEmail) return

    let cancelled = false
    requestAnimationFrame(() => {
      if (cancelled) return

      setTimeout(async () => {
        if (cancelled) return

        const certId = currentEmail.certificate.id

        if (!certRef.current) {
          setSendingEmailCertIds(prev => {
            const next = new Set(prev)
            next.delete(certId)
            return next
          })
          setCurrentEmail(null)
          return
        }

        try {
          const pdfBase64 = await generatePdf({
            filename: `certificate-${currentEmail.certificate.code}`,
            returnBase64: true
          })

          if (pdfBase64) {
            await sendCertificateEmail({
              certificateId: currentEmail.certificate.id,
              pdfBase64,
              locale
            })
            toast.success(t('emailSent'))
          } else {
            toast.error(t('emailFailed'))
          }
        } catch (err) {
          console.error('[useCertificateOperations] Email sending failed:', err)
          if (err && typeof err === 'object' && 'code' in err && err.code === 'PDF_TOO_LARGE') {
            toast.error(t('pdfTooLarge'))
          } else {
            toast.error(err instanceof Error ? err.message : t('emailFailed'))
          }
        }

        setCurrentEmail(null)
        setSendingEmailCertIds(prev => {
          const next = new Set(prev)
          next.delete(certId)
          return next
        })
      }, 500)
    })

    return () => { cancelled = true }
  }, [currentEmail, generatePdf, locale, t, certRef])

  return {
    certificates,
    certificatesLoading,
    certSettings,
    issuingCert,
    isSmtpConfigured,
    downloadingCertIds,
    sendingEmailCertIds,
    currentRenderCert: currentDownload || currentEmail,
    loadCertificates,
    handleIssueCertificate,
    handleDownloadCertificate,
    handleSendCertificateEmail,
    handleDeleteCertificate,
    getAvailableCoursesForCert,
  }
}

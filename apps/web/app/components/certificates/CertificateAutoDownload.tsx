'use client'

import { useEffect } from 'react'
import { Certificate, CertificateData } from '@/app/api/certificates'
import { useCertificateGenerator } from '@/app/hooks/useCertificateGenerator'
import CertificateTemplate from './CertificateTemplate'

interface CertificateAutoDownloadProps {
  cert: { certificate: Certificate; settings: CertificateData } | null
  fallbackSchoolName: string
  locale: string
  /** Called after the download attempt finishes (success or failure) */
  onComplete: () => void
}

/**
 * Renders a hidden certificate template and downloads it as PDF
 * whenever `cert` is set. Used by pages that issue certificates
 * (dashboard, library) to trigger the client-side PDF download.
 */
export default function CertificateAutoDownload({
  cert,
  fallbackSchoolName,
  locale,
  onComplete
}: CertificateAutoDownloadProps) {
  const { certRef, generate: generatePdf } = useCertificateGenerator()

  useEffect(() => {
    if (!cert) return

    let cancelled = false
    requestAnimationFrame(() => {
      if (cancelled) return

      setTimeout(async () => {
        if (cancelled) return

        if (!certRef.current) {
          console.error('[CertificateAutoDownload] certRef.current is null!')
          onComplete()
          return
        }

        try {
          await generatePdf({
            filename: `certificate-${cert.certificate.code}`
          })
        } catch (err) {
          console.error('[CertificateAutoDownload] PDF generation failed:', err)
        }

        onComplete()
      }, 500)
    })

    return () => { cancelled = true }
  }, [cert, generatePdf, certRef, onComplete])

  if (!cert) return null

  return (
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
        studentName={cert.certificate.studentName}
        courseName={cert.certificate.courseName}
        issueDate={new Date(cert.certificate.issuedAt)}
        certificateCode={cert.certificate.code}
        schoolName={cert.settings.schoolName || fallbackSchoolName}
        schoolLogo={cert.settings.schoolLogo}
        signatureType={cert.settings.signatureType}
        signatureText={cert.settings.signatureText || null}
        signatureImageUrl={cert.settings.signatureImageUrl}
        illustration={cert.settings.illustrationUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cert.settings.illustrationUrl} alt="" style={{ width: 240, height: 'auto', maxHeight: 360 }} />
        ) : undefined}
        locale={locale}
      />
    </div>
  )
}

'use client'

/* eslint-disable @next/next/no-img-element */
// Using img instead of next/image for html2canvas PDF generation compatibility

import { forwardRef } from 'react'
import { useTranslations } from 'next-intl'

// A4 dimensions at 72dpi
const WIDTH = 842
const HEIGHT = 1191

// Font family values using project's Random Grotesque fonts
const FONT_DISPLAY = 'var(--font-random-grotesque-bold), sans-serif'
const FONT_BODY = 'var(--font-random-grotesque-book), sans-serif'
const FONT_BODY_MEDIUM = 'var(--font-random-grotesque-medium), sans-serif'

export interface CertificateTemplateProps {
  studentName: string
  courseName: string
  issueDate: Date
  certificateCode: string
  schoolName: string
  schoolLogo?: string | null
  signatureType: 'text' | 'image'
  signatureText?: string | null
  signatureImageUrl?: string | null
  illustration?: React.ReactNode
  locale?: string
}

const CertificateTemplate = forwardRef<HTMLDivElement, CertificateTemplateProps>(
  (
    {
      studentName,
      courseName,
      issueDate,
      certificateCode,
      schoolName,
      schoolLogo,
      signatureType,
      signatureText,
      signatureImageUrl,
      illustration,
      locale = 'ru'
    },
    ref
  ) => {
    const t = useTranslations('certificates')

    // Map locale to date locale format
    const dateLocale = locale === 'en' ? 'en-US' : 'ru-RU'
    const formattedDate = issueDate.toLocaleDateString(dateLocale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })

    // Base styles to reset all inherited styles and prevent lab() color issues
    const resetStyles: React.CSSProperties = {
      all: 'initial',
      display: 'block',
      boxSizing: 'border-box',
      fontFamily: 'sans-serif',
      color: '#000000',
      backgroundColor: '#ffffff'
    }

    return (
      <div
        ref={ref}
        style={{
          ...resetStyles,
          width: WIDTH,
          height: HEIGHT,
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        {/* Gradient background */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'linear-gradient(180deg, #F74806 0%, #F98C2E 50%, #FEA102 100%)'
          }}
        />

        {/* Bottom left triangle */}
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            width: 0,
            height: 0,
            borderLeft: '120px solid #F26B1A',
            borderTop: '120px solid transparent',
            borderRight: 'none',
            borderBottom: 'none'
          }}
        />

        {/* Bottom right triangle */}
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            right: 0,
            width: 0,
            height: 0,
            borderRight: '120px solid #F26B1A',
            borderTop: '120px solid transparent',
            borderLeft: 'none',
            borderBottom: 'none'
          }}
        />

        {/* Content */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            paddingLeft: 72,
            paddingRight: 72,
            paddingBottom: 88,
            display: 'flex',
            flexDirection: 'column',
            boxSizing: 'border-box'
          }}
        >
          {/* Header with logo and code */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 48
            }}
          >
            {schoolLogo ? (
              <img
                src={schoolLogo}
                alt={schoolName}
                style={{ width: 220, height: 'auto', maxHeight: 120, objectFit: 'contain', display: 'block' }}
                crossOrigin="anonymous"
              />
            ) : (
              <div
                style={{
                  fontFamily: FONT_BODY,
                  color: '#FBD155',
                  fontSize: 28,
                  fontWeight: 'bold'
                }}
              >
                {schoolName}
              </div>
            )}
            <div
              style={{
                fontFamily: FONT_BODY,
                color: '#FBD155',
                fontSize: 24,
                lineHeight: '189px',
                fontWeight: 'normal',
                letterSpacing: '0.04em',
                textTransform: 'uppercase'
              }}
            >
              {certificateCode}
            </div>
          </div>

          {/* Main content */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-start',
              maxWidth: 720
            }}
          >
            <div
              style={{
                fontFamily: FONT_DISPLAY,
                color: '#FBD155',
                fontSize: 72,
                lineHeight: '101px',
                fontWeight: 'normal',
                marginBottom: 24
              }}
            >
              {t('heading')}
            </div>

            <div
              style={{
                fontFamily: FONT_BODY,
                color: '#FBD155',
                fontSize: 30,
                lineHeight: '37px',
                fontWeight: 'normal',
                marginBottom: 56
              }}
            >
              {t('completionText')}
              <br />
              <span style={{ fontWeight: 'bold' }}>&laquo;{courseName}&raquo;</span>
            </div>

            <div
              style={{
                fontFamily: FONT_DISPLAY,
                color: '#FFE493',
                fontSize: 64,
                lineHeight: 1.05,
                fontWeight: 'normal',
                letterSpacing: '-0.015em'
              }}
            >
              {studentName.split(' ').map((word, i) => (
                <div key={i}>{word}</div>
              ))}
            </div>
          </div>

          {/* Footer with signature */}
          <div style={{ marginTop: 'auto', paddingTop: 32 }}>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                maxWidth: 360,
                position: 'relative',
                zIndex: 20
              }}
            >
              {/* Signature image (if available) */}
              {signatureImageUrl && (
                <img
                  src={signatureImageUrl}
                  alt={t('signatureLabel')}
                  style={{ width: 210, height: 'auto', maxHeight: 100, objectFit: 'contain', marginBottom: 16, display: 'block' }}
                  crossOrigin="anonymous"
                />
              )}
              {/* Signer name and title (always shown if provided) */}
              {signatureText && (
                <div
                  style={{
                    fontFamily: FONT_BODY,
                    color: '#F74806',
                    fontSize: 22,
                    lineHeight: '27px',
                    fontWeight: 'normal',
                    marginBottom: 16
                  }}
                >
                  {signatureText.split('\n').map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              )}
              <div
                style={{
                  fontFamily: FONT_BODY,
                  color: '#F74806',
                  fontSize: 16,
                  lineHeight: '20px',
                  fontWeight: 'normal',
                  opacity: 0.7
                }}
              >
                {formattedDate}
              </div>
            </div>
          </div>
        </div>

        {/* Illustration slot */}
        {illustration && (
          <div style={{ position: 'absolute', bottom: -40, right: 40, zIndex: 10 }}>
            {illustration}
          </div>
        )}
      </div>
    )
  }
)

CertificateTemplate.displayName = 'CertificateTemplate'

export default CertificateTemplate

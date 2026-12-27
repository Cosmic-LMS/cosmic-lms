'use client'

import React, { useState, useEffect, use } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { verifyCertificate, VerifyResponse } from '@/app/api/certificates'
import { Award, CheckCircle, XCircle, Loader2 } from 'lucide-react'

interface PageProps {
  params: Promise<{ code: string }>
}

export default function VerifyCertificatePage({ params }: PageProps) {
  const { code } = use(params)
  const t = useTranslations('certificates')
  const locale = useLocale()

  const [loading, setLoading] = useState(true)
  const [result, setResult] = useState<VerifyResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (code) {
      verify()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  const verify = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await verifyCertificate(code)
      setResult(data)
    } catch (err) {
      setError(t('verifyError'))
      console.error('Error verifying certificate:', err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--cosmic-bg)] flex items-center justify-center p-4">
      <div className="max-w-lg w-full">
        {/* Logo */}
        <div className="text-center mb-8">
          <Award className="w-12 h-12 text-amber-400 mx-auto mb-2" />
          <h1 className="text-xl font-bold text-white">{t('verification')}</h1>
        </div>

        {/* Card */}
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-8">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-8">
              <Loader2 className="w-8 h-8 text-indigo-400 animate-spin mb-4" />
              <p className="text-slate-400">{t('verifying')}</p>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center py-8">
              <XCircle className="w-12 h-12 text-red-400 mb-4" />
              <p className="text-red-400 text-center">{error}</p>
              <button
                onClick={verify}
                className="mt-4 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
              >
                {t('tryAgain')}
              </button>
            </div>
          ) : result?.valid && result.certificate ? (
            <div>
              {/* Valid badge */}
              <div className="flex items-center justify-center gap-2 mb-6">
                <CheckCircle className="w-6 h-6 text-emerald-400" />
                <span className="text-lg font-semibold text-emerald-400">{t('verified')}</span>
              </div>

              {/* Certificate details */}
              <dl className="space-y-4">
                <div>
                  <dt className="text-slate-500 text-sm">{t('student')}</dt>
                  <dd className="text-white text-lg font-medium">{result.certificate.studentName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500 text-sm">{t('course')}</dt>
                  <dd className="text-white text-lg font-medium">{result.certificate.courseName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500 text-sm">{t('issuedAt')}</dt>
                  <dd className="text-white">
                    {new Date(result.certificate.issuedAt).toLocaleDateString(locale, {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric'
                    })}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 text-sm">{t('school')}</dt>
                  <dd className="text-white flex items-center gap-3">
                    {result.certificate.schoolLogo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={result.certificate.schoolLogo}
                        alt={result.certificate.schoolName}
                        className="h-8 w-auto"
                      />
                    )}
                    <span>{result.certificate.schoolName}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 text-sm">{t('code')}</dt>
                  <dd className="text-slate-400 font-mono text-sm">{result.certificate.code}</dd>
                </div>
              </dl>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-8">
              <XCircle className="w-12 h-12 text-red-400 mb-4" />
              <h2 className="text-xl font-semibold text-white mb-2">{t('notFound')}</h2>
              <p className="text-slate-400 text-center">{t('notFoundDescription')}</p>
              <p className="text-slate-500 text-sm mt-4 font-mono">{code}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-slate-600 text-sm mt-6">
          {t('verifyFooter')}
        </p>
      </div>
    </div>
  )
}

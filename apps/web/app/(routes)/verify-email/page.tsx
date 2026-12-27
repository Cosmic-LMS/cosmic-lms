'use client'

import React, { useState, useEffect, useRef, Suspense, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { AuthLayout } from '../../components/AuthLayout'
import { useSchoolSettings } from '@/app/contexts/SchoolSettingsContext'

function VerifyEmailContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const t = useTranslations('auth.verifyEmail')
  const { refresh: refreshBranding } = useSchoolSettings()

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying')
  const [errorMessage, setErrorMessage] = useState('')
  const verificationAttempted = useRef(false)

  const token = searchParams.get('token')

  // Memoize error messages to avoid useEffect re-runs on locale change
  const invalidTokenMsg = t('invalidToken')
  const verificationFailedMsg = t('verificationFailed')

  const handleRedirect = useCallback(async () => {
    await refreshBranding()
    router.push('/dashboard')
  }, [refreshBranding, router])

  useEffect(() => {
    // Prevent double execution in React 18 Strict Mode
    if (verificationAttempted.current) {
      return
    }

    if (!token) {
      setStatus('error')
      setErrorMessage(invalidTokenMsg)
      return
    }

    verificationAttempted.current = true

    const verifyEmail = async () => {
      try {
        const response = await fetch('/api/auth/verify-email/confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.error || verificationFailedMsg)
        }

        setStatus('success')

        // Auto-login: refresh branding and redirect to dashboard after 2 seconds
        setTimeout(handleRedirect, 2000)
      } catch (err) {
        setStatus('error')
        setErrorMessage(err instanceof Error ? err.message : verificationFailedMsg)
      }
    }

    verifyEmail()
  }, [token, invalidTokenMsg, verificationFailedMsg, handleRedirect])

  return (
    <AuthLayout title={t('title')}>
      <div className="py-8">
        {status === 'verifying' && (
          <div className="text-center">
            <div className="animate-spin h-12 w-12 border-4 border-indigo-500 border-t-transparent rounded-full mx-auto mb-6" />
            <p className="text-gray-300">{t('verifying')}</p>
          </div>
        )}

        {status === 'success' && (
          <div className="text-center">
            <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-green-500/20 flex items-center justify-center">
              <svg className="w-8 h-8 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-white mb-2">{t('successTitle')}</h2>
            <p className="text-gray-400 mb-4">{t('successMessage')}</p>
            <p className="text-sm text-gray-500">{t('redirecting')}</p>
          </div>
        )}

        {status === 'error' && (
          <div className="text-center">
            <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-red-500/20 flex items-center justify-center">
              <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-white mb-2">{t('errorTitle')}</h2>
            <p className="text-red-400 mb-6">{errorMessage}</p>
            <button
              onClick={() => router.push('/login')}
              className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors"
            >
              {t('backToLogin')}
            </button>
          </div>
        )}
      </div>
    </AuthLayout>
  )
}

function VerifyEmailFallback() {
  return (
    <AuthLayout title="">
      <div className="py-8 text-center">
        <div className="animate-spin h-12 w-12 border-4 border-indigo-500 border-t-transparent rounded-full mx-auto mb-6" />
        <div className="h-4 w-40 mx-auto rounded bg-slate-700 animate-pulse" />
      </div>
    </AuthLayout>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<VerifyEmailFallback />}>
      <VerifyEmailContent />
    </Suspense>
  )
}

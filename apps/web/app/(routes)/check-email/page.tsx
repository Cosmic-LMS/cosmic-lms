'use client'

import React, { useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { AuthLayout } from '../../components/AuthLayout'

function CheckEmailContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const t = useTranslations('auth.checkEmail')

  const email = searchParams.get('email') || ''
  const type = (searchParams.get('type') as 'staff' | 'student') || 'student'
  const tenantSlug = searchParams.get('tenant') || undefined

  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)
  const [error, setError] = useState('')

  const handleResend = async () => {
    setResending(true)
    setError('')
    setResent(false)

    try {
      const response = await fetch('/api/auth/verify-email/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, type, tenantSlug }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || t('resendFailed'))
      }

      setResent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('resendFailed'))
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthLayout title={t('title')}>
      <div className="py-8 text-center">
        {/* Email icon */}
        <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-indigo-500/20 flex items-center justify-center">
          <svg className="w-10 h-10 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        </div>

        <h2 className="text-xl font-semibold text-white mb-2">{t('subtitle')}</h2>
        <p className="text-gray-400 mb-6">
          {t('message', { email: email || '...' })}
        </p>

        {/* Resend section */}
        <div className="border-t border-white/10 pt-6 mt-6">
          <p className="text-sm text-gray-500 mb-4">{t('didntReceive')}</p>

          {resent ? (
            <p className="text-green-400 text-sm font-medium">{t('resentSuccess')}</p>
          ) : (
            <button
              onClick={handleResend}
              disabled={resending}
              className="text-indigo-400 hover:text-indigo-300 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {resending ? t('resending') : t('resendLink')}
            </button>
          )}

          {error && <p className="text-red-400 text-sm mt-2">{error}</p>}
        </div>

        {/* Back to login */}
        <div className="mt-8">
          <button
            onClick={() => router.push('/login')}
            className="text-sm text-gray-400 hover:text-white transition-colors"
          >
            {t('backToLogin')}
          </button>
        </div>
      </div>
    </AuthLayout>
  )
}

function CheckEmailFallback() {
  return (
    <AuthLayout title="">
      <div className="py-8 text-center">
        <div className="animate-pulse">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-slate-700" />
          <div className="h-6 w-48 mx-auto mb-2 rounded bg-slate-700" />
          <div className="h-4 w-64 mx-auto rounded bg-slate-700" />
        </div>
      </div>
    </AuthLayout>
  )
}

export default function CheckEmailPage() {
  return (
    <Suspense fallback={<CheckEmailFallback />}>
      <CheckEmailContent />
    </Suspense>
  )
}

'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { forgotPassword } from '@/lib/api'
import { AuthLayout } from '../../components/AuthLayout'
import { FormField } from '../../components/FormField'
import { ErrorMessage } from '../../components/ErrorMessage'
import { SubmitButton } from '../../components/SubmitButton'

export default function ForgotPasswordPage() {
  const router = useRouter()
  const t = useTranslations('auth.forgotPassword')
  const tErrors = useTranslations('auth.errors')

  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      await forgotPassword({ email })
      setSent(true)
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (message.toLowerCase().includes('not found')) {
        // Don't reveal if email exists - show success anyway
        setSent(true)
      } else {
        setError(message || tErrors('resetFailed'))
      }
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <AuthLayout title={t('title')}>
        <div className="py-8 text-center">
          {/* Email icon */}
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-indigo-500/20 flex items-center justify-center">
            <svg className="w-10 h-10 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>

          <h2 className="text-xl font-semibold text-white mb-2">{t('sentTitle')}</h2>
          <p className="text-gray-400 mb-6">
            {t('sentMessage', { email })}
          </p>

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

  return (
    <AuthLayout title={t('title')}>
      <p className="text-center text-gray-400 mb-6">{t('subtitle')}</p>

      <form onSubmit={handleSubmit} className="space-y-6">
        <FormField
          id="email"
          label={t('email')}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          placeholder={t('emailPlaceholder')}
        />

        <ErrorMessage message={error} />

        <SubmitButton loading={loading} loadingText={t('submitting')} text={t('submit')} />
      </form>

      <div className="mt-6 text-center">
        <button
          onClick={() => router.push('/login')}
          className="text-sm text-gray-400 hover:text-white transition-colors"
        >
          {t('backToLogin')}
        </button>
      </div>
    </AuthLayout>
  )
}

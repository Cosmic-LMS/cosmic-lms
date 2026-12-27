'use client'

import React, { useState, useEffect, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { ApiError, resetPassword } from '@/lib/api'
import { AuthLayout } from '../../components/AuthLayout'
import { FormField } from '../../components/FormField'
import { ErrorMessage } from '../../components/ErrorMessage'
import { SubmitButton } from '../../components/SubmitButton'
import { PasswordChecklist } from '../../components/PasswordChecklist'

function ResetPasswordContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const t = useTranslations('auth.resetPassword')
  const tErrors = useTranslations('auth.errors')

  const token = searchParams.get('token')

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tokenError, setTokenError] = useState<'expired' | 'invalid' | null>(null)
  const [success, setSuccess] = useState(false)

  // Auto-redirect after successful reset with proper cleanup
  useEffect(() => {
    if (!success) return

    const timeoutId = setTimeout(() => {
      router.push('/login')
    }, 3000)

    return () => clearTimeout(timeoutId)
  }, [success, router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (password !== confirmPassword) {
      setError(t('passwordMismatch'))
      return
    }

    if (password.length < 10) {
      setError(t('passwordTooShort'))
      return
    }

    if (!token) {
      setError(t('invalidToken'))
      return
    }

    setLoading(true)

    try {
      await resetPassword({ token, password })
      setSuccess(true)
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined
      const message = err instanceof Error ? err.message : ''
      // A dead link can't be fixed by retrying the form, so switch to the
      // error screen with a "request a new link" call to action.
      if (code === 'RESET_TOKEN_EXPIRED') {
        setTokenError('expired')
      } else if (code === 'RESET_TOKEN_INVALID') {
        setTokenError('invalid')
      } else {
        // Validation errors come back already localized by the API
        setError(message || tErrors('resetFailed'))
      }
    } finally {
      setLoading(false)
    }
  }

  const linkErrorMessage = !token
    ? t('invalidToken')
    : tokenError === 'expired'
      ? t('tokenExpired')
      : tokenError === 'invalid'
        ? t('tokenInvalid')
        : null

  if (linkErrorMessage) {
    return (
      <AuthLayout title={t('title')}>
        <div className="py-8 text-center">
          <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-red-500/20 flex items-center justify-center">
            <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-white mb-2">{t('errorTitle')}</h2>
          <p className="text-red-400 mb-6">{linkErrorMessage}</p>
          <button
            onClick={() => router.push('/forgot-password')}
            className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors"
          >
            {t('requestNew')}
          </button>
        </div>
      </AuthLayout>
    )
  }

  if (success) {
    return (
      <AuthLayout title={t('title')}>
        <div className="py-8 text-center">
          <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-green-500/20 flex items-center justify-center">
            <svg className="w-8 h-8 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-white mb-2">{t('successTitle')}</h2>
          <p className="text-gray-400 mb-4">{t('successMessage')}</p>
          <p className="text-sm text-gray-500 mb-4">{t('redirecting')}</p>
          <button
            onClick={() => router.push('/login')}
            className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors"
          >
            {t('backToLogin')}
          </button>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title={t('title')}>
      <p className="text-center text-gray-400 mb-6">{t('subtitle')}</p>

      <form onSubmit={handleSubmit} className="space-y-6">
        <FormField
          id="password"
          label={t('newPassword')}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          placeholder={t('passwordPlaceholder')}
        />

        <FormField
          id="confirmPassword"
          label={t('confirmPassword')}
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
          placeholder={t('confirmPlaceholder')}
        >
          {confirmPassword.length > 0 && password !== confirmPassword && (
            <p className="mt-1.5 text-xs text-red-400">{t('passwordMismatch')}</p>
          )}
          <PasswordChecklist password={password} labels={{
            minLength: t('passwordRules.minLength'),
            lowercase: t('passwordRules.lowercase'),
            uppercase: t('passwordRules.uppercase'),
            number: t('passwordRules.number'),
            special: t('passwordRules.special'),
          }} />
        </FormField>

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

function ResetPasswordFallback() {
  return (
    <AuthLayout title="">
      <div className="py-8 text-center">
        <div className="animate-spin h-12 w-12 border-4 border-indigo-500 border-t-transparent rounded-full mx-auto mb-6" />
        <div className="h-4 w-40 mx-auto rounded bg-slate-700 animate-pulse" />
      </div>
    </AuthLayout>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<ResetPasswordFallback />}>
      <ResetPasswordContent />
    </Suspense>
  )
}

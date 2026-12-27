'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import { login, loginMultiTenant, LoginError, selectTenant, checkSystemStatus, checkSetupStatus } from '@/lib/api'
import { AuthLayout } from '../../components/AuthLayout'
import { FormField } from '../../components/FormField'
import { ErrorMessage } from '../../components/ErrorMessage'
import { SubmitButton } from '../../components/SubmitButton'
import { StaffRegistrationForm } from '../../components/StaffRegistrationForm'
import { loadCloudComponent, isCloudEditionEnabled } from '@/app/utils/load-cloud-component'
import { useSchoolSettings } from '@/app/contexts/SchoolSettingsContext'
import { sanitizeReturnUrl } from '@/app/lib/return-url'

// Load TenantSelector dynamically for cloud edition
const TenantSelector = loadCloudComponent('auth/TenantSelector')

interface TenantOption {
  id: string
  slug: string
  schoolName: string
  schoolIcon?: string | null
}

interface LoginFormProps {
  /** Hide the Google OAuth button (geo-restricted region — see page.tsx) */
  hideGoogleOauth?: boolean
}

export default function LoginForm({ hideGoogleOauth = false }: LoginFormProps) {
  const router = useRouter()
  const locale = useLocale()
  const t = useTranslations('auth.login')
  const tErrors = useTranslations('auth.errors')
  const { branding } = useSchoolSettings()

  // Hard navigation (not router.push) so middleware re-reads the freshly set
  // auth_token cookie and AuthProvider re-fetches on a clean mount. A soft SPA
  // push could serve a stale App Router cache entry (e.g. a pre-login middleware
  // redirect back to /login), leaving the user stuck until a manual F5 (BSCH-112).
  const redirectAfterLogin = () => {
    window.location.href = returnUrl || '/dashboard'
  }

  // Read URL params without useSearchParams (avoids Suspense boundary requirement)
  const sessionExpired = typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('session_expired') === '1'
  // `from` is the legacy param name still present in bookmarked/stale links
  const returnUrl = typeof window !== 'undefined'
    ? sanitizeReturnUrl(
        new URLSearchParams(window.location.search).get('returnUrl')
          ?? new URLSearchParams(window.location.search).get('from')
      )
    : null
  const oauthErrorCode = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('error')
    : null

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [isStaffLogin, setIsStaffLogin] = useState(false)
  const [verificationNeeded, setVerificationNeeded] = useState(false)
  const [unverifiedEmail, setUnverifiedEmail] = useState('')

  const [googleLoading, setGoogleLoading] = useState(false)

  const [checkingStatus, setCheckingStatus] = useState(true)
  const [isStaffRegistered, setIsStaffRegistered] = useState(true)

  // Cloud mode: tenant selection state
  const [showTenantSelector, setShowTenantSelector] = useState(false)
  const [tenants, setTenants] = useState<TenantOption[]>([])
  const [tempToken, setTempToken] = useState<string | null>(null)
  const [selectingTenant, setSelectingTenant] = useState(false)

  const isCloudMode = isCloudEditionEnabled()

  useEffect(() => {
    let isMounted = true

    async function checkStatus() {
      try {
        // First check if database is set up
        const setupStatus = await checkSetupStatus()

        if (!isMounted) return

        if (setupStatus.status === 'no_tables' || setupStatus.status === 'no_tenant') {
          // Database not ready - redirect to setup
          // Don't set checkingStatus to false - keep showing loader during redirect
          router.push('/setup')
          return
        }

        // Database is ready, check if staff exists
        const systemStatus = await checkSystemStatus()

        if (!isMounted) return

        setIsStaffRegistered(systemStatus.isStaffRegistered)
        setCheckingStatus(false)
      } catch (err) {
        console.error('Failed to check system status', err)
        // Default to showing login form if check fails to avoid blocking
        if (isMounted) {
          setIsStaffRegistered(true)
          setCheckingStatus(false)
        }
      }
    }

    checkStatus()

    return () => {
      isMounted = false
    }
  }, [router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setVerificationNeeded(false)

    const credentials = {
      email,
      password,
      type: isStaffLogin ? 'staff' as const : 'student' as const,
      // The page opens on the learner tab, where owners and teachers sign in too
      staffFallback: !isStaffLogin,
      locale
    }

    try {
      if (isCloudMode) {
        // Cloud mode: use multi-tenant login
        const response = await loginMultiTenant(credentials)

        if (response.requiresTenantSelection && response.tenants && response.tempToken) {
          // User exists in multiple schools - show selector
          setTenants(response.tenants)
          setTempToken(response.tempToken)
          setShowTenantSelector(true)
        } else {
          // Single tenant - direct login
          redirectAfterLogin()
        }
      } else {
        // Community mode: simple login
        await login(credentials)
        redirectAfterLogin()
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (err instanceof LoginError && err.userType === 'staff') setIsStaffLogin(true)

      // Check if it's an email verification error
      if (message.includes('EMAIL_NOT_VERIFIED') || message.toLowerCase().includes('verify your email')) {
        setVerificationNeeded(true)
        setUnverifiedEmail(email)
      } else if (message.toLowerCase().includes('invalid credentials')) {
        setError(tErrors('invalidCredentials'))
      } else {
        setError(message || tErrors('loginFailed'))
      }
    } finally {
      setLoading(false)
    }
  }

  const handleTenantSelect = async (tenantId: string) => {
    if (!tempToken) return

    setSelectingTenant(true)
    setError('')

    try {
      await selectTenant({ tempToken, tenantId })
      redirectAfterLogin()
    } catch (err) {
      setError(err instanceof Error ? err.message : tErrors('loginFailed'))
    } finally {
      setSelectingTenant(false)
    }
  }

  const handleBackFromTenantSelector = () => {
    setShowTenantSelector(false)
    setTenants([])
    setTempToken(null)
    setPassword('')
  }

  const handleGoogleLogin = async () => {
    setGoogleLoading(true)
    setError('')
    try {
      // returnUrl is stashed in a cookie by the authorize route — it has to
      // survive the round-trip through Google, which strips our query params.
      const authorizeUrl = `/api/auth/google/authorize?type=${isStaffLogin ? 'staff' : 'student'}`
        + (returnUrl ? `&returnUrl=${encodeURIComponent(returnUrl)}` : '')
      const response = await fetch(authorizeUrl)
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to start Google sign-in')
      }
      const { url } = await response.json()
      window.location.href = url
    } catch (err) {
      setError(err instanceof Error ? err.message : tErrors('loginFailed'))
      setGoogleLoading(false)
    }
  }

  if (checkingStatus) {
    return (
      <AuthLayout title={t('title')} subtitle={t('subtitle')}>
        <div className="flex justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      </AuthLayout>
    )
  }

  if (!isStaffRegistered) {
    return <StaffRegistrationForm />
  }

  // Cloud mode: show tenant selector if user has multiple schools
  if (showTenantSelector && isCloudMode) {
    return (
      <AuthLayout>
        <TenantSelector
          tenants={tenants}
          onSelect={handleTenantSelect}
          onBack={handleBackFromTenantSelector}
          loading={selectingTenant}
          labels={{
            title: t('selectSchool'),
            subtitle: t('selectSchoolSubtitle'),
            backButton: t('backToLogin') || 'Back to login',
          }}
        />
        <ErrorMessage message={error} />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={t('title')}
      subtitle={isStaffLogin ? t('staffSubtitle') : t('subtitle')}
    >
      <div className="space-y-6">
        {sessionExpired && (
          <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4">
            <p className="text-yellow-400 text-sm">{t('sessionExpired')}</p>
          </div>
        )}

        {oauthErrorCode && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4">
            <p className="text-red-400 text-sm">
              {t.has(`oauthErrors.${oauthErrorCode}`)
                ? t(`oauthErrors.${oauthErrorCode}`)
                : t('oauthErrors.oauth_failed')}
            </p>
          </div>
        )}

        {/* Role Toggle */}
        <div className="flex p-1 bg-white/5 rounded-xl border border-white/10">
          <button
            type="button"
            data-testid="student-login-toggle"
            onClick={() => setIsStaffLogin(false)}
            className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-all duration-200 ${
              !isStaffLogin
                ? 'bg-indigo-600 text-white shadow-lg'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {t('studentLogin')}
          </button>
          <button
            type="button"
            data-testid="staff-login-toggle"
            data-state={isStaffLogin ? 'staff' : 'student'}
            onClick={() => setIsStaffLogin(true)}
            className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-all duration-200 ${
              isStaffLogin
                ? 'bg-indigo-600 text-white shadow-lg'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {t('staffLogin')}
          </button>
        </div>

        {/* Google OAuth */}
        {branding.googleOauthEnabled && !hideGoogleOauth && (
          <div className="pt-4 mt-2 space-y-4 border-t border-white/10">
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={googleLoading}
              className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl text-sm font-medium
                         bg-white/5 border border-white/10 text-white hover:bg-white/10 hover:border-white/20 disabled:opacity-50 transition-all duration-200"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              {googleLoading ? '...' : t('googleSignIn')}
            </button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/10" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-3 bg-[var(--cosmic-bg)] text-slate-500">{t('or')}</span>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField
            id="email"
            label={t('email')}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder={t('emailPlaceholder')}
          />

          <FormField
            id="password"
            label={t('password')}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            placeholder={t('passwordPlaceholder')}
          />

          {/* Forgot password link */}
          <div className="text-right">
            <a
              href="/forgot-password"
              className="text-sm text-indigo-400 hover:text-indigo-300 transition-colors"
            >
              {t('forgotPassword')}
            </a>
          </div>

          {verificationNeeded && (
            <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4">
              <p className="text-yellow-400 text-sm mb-3">{t('verificationRequired')}</p>
              <button
                type="button"
                onClick={() => router.push(`/check-email?email=${encodeURIComponent(unverifiedEmail)}&type=${isStaffLogin ? 'staff' : 'student'}`)}
                className="text-indigo-400 hover:text-indigo-300 text-sm font-medium transition-colors"
              >
                {t('resendVerification')}
              </button>
            </div>
          )}

          <ErrorMessage message={error} />

          <SubmitButton loading={loading} loadingText={t('submitting')} text={t('submit')} />
        </form>

        {/* Registration CTA - hidden when public registration is disabled */}
        {branding.publicRegistrationEnabled !== false && (
          <div className="pt-4 border-t border-white/10">
            <p className="text-center text-gray-400 text-sm mb-3">{t('noAccount')}</p>
            <a
              href="/register"
              className="block w-full py-2.5 px-4 text-center rounded-xl text-sm font-medium
                         bg-white/5 border border-white/10 text-white
                         hover:bg-white/10 hover:border-white/20 transition-all duration-200"
            >
              {t('signUpLink')}
            </a>
          </div>
        )}
      </div>
    </AuthLayout>
  )
}

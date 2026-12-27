'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { registerWithTenant, verifyTenant } from '@/lib/api'
import { AuthLayout } from '../../../components/AuthLayout'
import { FormField } from '../../../components/FormField'
import { ErrorMessage } from '../../../components/ErrorMessage'
import { SubmitButton } from '../../../components/SubmitButton'
import { AuthLink } from '../../../components/AuthLink'
import { PasswordChecklist } from '../../../components/PasswordChecklist'
import { loadCloudComponent, isCloudEditionEnabled } from '@/app/utils/load-cloud-component'

// Load TenantSlugInput dynamically for cloud edition
const TenantSlugInput = loadCloudComponent('auth/TenantSlugInput')

interface TenantInfo {
  slug: string
  schoolName: string
  schoolIcon?: string | null
}

export default function StudentRegisterPage() {
  const router = useRouter()
  const t = useTranslations('auth.studentRegister')
  const tRegister = useTranslations('auth.register')
  const tCommon = useTranslations('common')
  const tErrors = useTranslations('auth.errors')

  const [tenantSlug, setTenantSlug] = useState('')
  const [validTenant, setValidTenant] = useState<TenantInfo | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const isCloudMode = isCloudEditionEnabled()

  // Redirect to main register page if not in cloud mode
  if (!isCloudMode) {
    if (typeof window !== 'undefined') {
      router.replace('/register')
    }
    return null
  }

  const handleValidTenant = (tenant: TenantInfo) => {
    setValidTenant(tenant)
    setError('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validTenant) {
      setError(t('invalidSchoolId') || 'Please enter a valid school ID')
      return
    }

    setLoading(true)
    setError('')

    try {
      const response = await registerWithTenant({
        tenantSlug: validTenant.slug,
        email,
        password,
        firstName: firstName || undefined,
        lastName: lastName || undefined,
        type: 'student',
      })

      if (response.requiresVerification) {
        // Redirect to check-email page with tenant info
        router.push(`/check-email?email=${encodeURIComponent(email)}&type=student&tenant=${encodeURIComponent(validTenant.slug)}`)
      } else {
        router.push('/dashboard')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tErrors('registerFailed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title={t('title')}
      subtitle={
        validTenant
          ? t('joiningSchool', { school: validTenant.schoolName })
          : t('subtitle')
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <TenantSlugInput
          value={tenantSlug}
          onChange={setTenantSlug}
          onValidTenant={handleValidTenant}
          verifyTenant={verifyTenant}
          required
          labels={{
            label: t('schoolIdLabel'),
            placeholder: t('schoolIdPlaceholder'),
            hint: t('schoolIdHint'),
            validating: t('validating'),
            notFound: t('notFound'),
            found: t('found'),
          }}
        />

        {validTenant && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <FormField
                id="firstName"
                label={tCommon('firstName')}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder={tRegister('firstNamePlaceholder')}
              />

              <FormField
                id="lastName"
                label={tCommon('lastName')}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder={tRegister('lastNamePlaceholder')}
              />
            </div>

            <FormField
              id="email"
              label={tCommon('email')}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder={tRegister('emailPlaceholder')}
            />

            <FormField
              id="password"
              label={tCommon('password')}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={10}
              placeholder={tRegister('passwordPlaceholder')}
            >
              <PasswordChecklist password={password} labels={{
                minLength: tRegister('passwordRules.minLength'),
                lowercase: tRegister('passwordRules.lowercase'),
                uppercase: tRegister('passwordRules.uppercase'),
                number: tRegister('passwordRules.number'),
                special: tRegister('passwordRules.special'),
              }} />
            </FormField>
          </>
        )}

        <ErrorMessage message={error} />

        {validTenant && (
          <SubmitButton
            loading={loading}
            loadingText={tRegister('submitting')}
            text={tRegister('submit')}
          />
        )}

        <div className="flex flex-col space-y-2 text-center text-sm">
          <AuthLink text={tRegister('hasAccount')} linkText={tRegister('signInLink')} href="/login" />
          <button
            type="button"
            onClick={() => router.push('/register')}
            className="text-indigo-600 hover:text-indigo-500 font-medium"
          >
            {t('backToOptions')}
          </button>
        </div>
      </form>
    </AuthLayout>
  )
}

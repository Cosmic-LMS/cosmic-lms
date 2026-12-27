'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { register } from '@/lib/api'
import { AuthLayout } from '../../components/AuthLayout'
import { FormField } from '../../components/FormField'
import { ErrorMessage } from '../../components/ErrorMessage'
import { SubmitButton } from '../../components/SubmitButton'
import { AuthLink } from '../../components/AuthLink'
import { PasswordChecklist } from '../../components/PasswordChecklist'
import { loadCloudComponent, isCloudEditionEnabled } from '@/app/utils/load-cloud-component'

// Load RoleSelector dynamically for cloud edition
const RoleSelector = loadCloudComponent('auth/RoleSelector')

export default function RegisterPage() {
  const router = useRouter()
  const t = useTranslations('auth.register')
  const tCommon = useTranslations('common')
  const tErrors = useTranslations('auth.errors')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const isCloudMode = isCloudEditionEnabled()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const response = await register({
        email,
        password,
        firstName: firstName || undefined,
        lastName: lastName || undefined,
      })

      if (response.requiresVerification) {
        // Redirect to check-email page
        router.push(`/check-email?email=${encodeURIComponent(email)}&type=student`)
      } else {
        router.push('/dashboard')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tErrors('registerFailed'))
    } finally {
      setLoading(false)
    }
  }

  // Cloud mode: show role selector
  if (isCloudMode) {
    return (
      <AuthLayout>
        <RoleSelector
          onSelectCreateSchool={() => router.push('/register/school')}
          onSelectJoinStudent={() => router.push('/register/student')}
          onSignIn={() => router.push('/login')}
          labels={{
            title: t('chooseRole'),
            subtitle: t('chooseRoleSubtitle'),
            createSchool: t('createSchool'),
            createSchoolDescription: t('createSchoolSubtitle'),
            joinAsStudent: t('joinSchool'),
            joinAsStudentDescription: t('joinSchoolSubtitle'),
            hasAccount: t('hasAccount'),
            signInLink: t('signInLink'),
          }}
        />
      </AuthLayout>
    )
  }

  // Community mode: show student registration form
  return (
    <AuthLayout title={t('title')} subtitle={t('subtitle')}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <FormField
            id="firstName"
            label={tCommon('firstName')}
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder={t('firstNamePlaceholder')}
          />

          <FormField
            id="lastName"
            label={tCommon('lastName')}
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder={t('lastNamePlaceholder')}
          />
        </div>

        <FormField
          id="email"
          label={tCommon('email')}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          placeholder={t('emailPlaceholder')}
        />

        <FormField
          id="password"
          label={tCommon('password')}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={10}
          placeholder={t('passwordPlaceholder')}
        >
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

        <AuthLink text={t('hasAccount')} linkText={t('signInLink')} href="/login" />
      </form>
    </AuthLayout>
  )
}

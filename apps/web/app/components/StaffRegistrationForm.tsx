'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { register } from '@/lib/api'
import { useAuth } from '@/app/hooks/useAuth'
import { AuthLayout } from './AuthLayout'
import { FormField } from './FormField'
import { ErrorMessage } from './ErrorMessage'
import { SubmitButton } from './SubmitButton'
import { PasswordChecklist } from './PasswordChecklist'

export const StaffRegistrationForm = () => {
  const router = useRouter()
  const { refetch: refetchAuth } = useAuth()
  const t = useTranslations('auth.register')
  const tCommon = useTranslations('common')
  const tErrors = useTranslations('auth.errors')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [requiresVerification, setRequiresVerification] = useState(false)
  const [registeredEmail, setRegisteredEmail] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const result = await register({
        email,
        password,
        firstName: firstName || undefined,
        lastName: lastName || undefined,
        type: 'staff',
      })

      if (result.requiresVerification) {
        setRequiresVerification(true)
        setRegisteredEmail(result.email || email)
      } else {
        await refetchAuth()
        router.push('/dashboard')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tErrors('registerFailed'))
    } finally {
      setLoading(false)
    }
  }

  if (requiresVerification) {
    return (
      <AuthLayout title={t('title')} subtitle={t('subtitle')}>
        <div className="text-center space-y-4">
          <div className="p-4 bg-green-50 text-green-700 rounded-md">
            <p className="font-medium">{t('verificationSent')}</p>
            <p className="text-sm mt-2">
              {t('verificationSentTo', { email: registeredEmail })}
            </p>
          </div>
          <p className="text-sm text-gray-400">
            {t('checkSpam')}
          </p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title={t('title')} subtitle={t('subtitle')}>
      <div className="mb-4 p-4 bg-blue-50 text-blue-700 rounded-md text-sm">
        {t('systemSetupMessage')}
      </div>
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
      </form>
    </AuthLayout>
  )
}

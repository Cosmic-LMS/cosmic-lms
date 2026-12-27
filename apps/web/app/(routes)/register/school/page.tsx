'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { registerSchool } from '@/lib/api'
import { readSignupSource } from '@/app/lib/signup-source'
import { AuthLayout } from '../../../components/AuthLayout'
import { loadCloudComponent, isCloudEditionEnabled } from '@/app/utils/load-cloud-component'

// Load SchoolRegisterForm dynamically for cloud edition
const SchoolRegisterForm = loadCloudComponent('auth/SchoolRegisterForm')

export default function SchoolRegisterPage() {
  const router = useRouter()
  const t = useTranslations('auth.schoolRegister')
  const tCommon = useTranslations('common')
  const tErrors = useTranslations('auth.errors')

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

  const handleSubmit = async (data: {
    schoolName: string
    slug: string
    email: string
    password: string
    firstName?: string
    lastName?: string
    heardFrom?: string
  }) => {
    setLoading(true)
    setError('')

    try {
      const { heardFrom, ...school } = data
      const response = await registerSchool({
        ...school,
        source: { ...readSignupSource(), heardFrom },
      })

      if (response.requiresVerification) {
        // Redirect to check-email page with tenant info
        router.push(`/check-email?email=${encodeURIComponent(data.email)}&type=staff&tenant=${encodeURIComponent(data.slug)}`)
      } else {
        router.push('/dashboard')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tErrors('registerFailed'))
      throw err // Re-throw so the form can handle it
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout>
      <SchoolRegisterForm
        onSubmit={handleSubmit}
        onSignIn={() => router.push('/login')}
        loading={loading}
        error={error}
        labels={{
          title: t('title'),
          subtitle: t('subtitle'),
          schoolNameLabel: t('schoolName'),
          schoolNamePlaceholder: t('schoolNamePlaceholder'),
          slugLabel: t('slug'),
          slugPlaceholder: t('slugPlaceholder'),
          slugHint: t('slugHint'),
          firstNameLabel: tCommon('firstName'),
          firstNamePlaceholder: t('firstNamePlaceholder'),
          lastNameLabel: tCommon('lastName'),
          lastNamePlaceholder: t('lastNamePlaceholder'),
          emailLabel: tCommon('email'),
          emailPlaceholder: t('emailPlaceholder'),
          passwordLabel: tCommon('password'),
          passwordPlaceholder: t('passwordPlaceholder'),
          passwordHint: t('passwordHint'),
          passwordRules: {
            minLength: t('passwordRules.minLength'),
            lowercase: t('passwordRules.lowercase'),
            uppercase: t('passwordRules.uppercase'),
            number: t('passwordRules.number'),
            special: t('passwordRules.special'),
          },
          heardFromLabel: t('heardFrom'),
          heardFromPlaceholder: t('heardFromPlaceholder'),
          submitButton: t('submit'),
          submitting: t('submitting'),
          hasAccount: t('hasAccount'),
          signInLink: t('signIn'),
        }}
      />
    </AuthLayout>
  )
}

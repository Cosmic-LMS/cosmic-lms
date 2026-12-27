'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { checkSetupStatus, runMigrations, seedDatabase, SetupStatus } from '@/lib/api'
import { AuthLayout } from '../../components/AuthLayout'
import { ErrorMessage } from '../../components/ErrorMessage'
import { FormField } from '../../components/FormField'

export default function SetupPage() {
  const router = useRouter()
  const t = useTranslations('setup')
  const [status, setStatus] = useState<SetupStatus | 'loading'>('loading')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  // Tenant configuration form state
  const [schoolName, setSchoolName] = useState('')
  const [schoolTagline, setSchoolTagline] = useState('')

  const refreshStatus = useCallback(async () => {
    try {
      const result = await checkSetupStatus()
      setStatus(result.status)

      // Redirect to login if setup is complete
      if (result.status === 'no_staff' || result.status === 'ready') {
        router.push('/login')
      }
    } catch {
      setStatus('no_connection')
    }
  }, [router])

  useEffect(() => {
    refreshStatus()
  }, [refreshStatus])

  const handleMigrate = async () => {
    setLoading(true)
    setError('')
    setSuccessMessage('')

    try {
      await runMigrations()
      setSuccessMessage(t('success.databaseCreated'))
      await refreshStatus()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.migrationFailed'))
    } finally {
      setLoading(false)
    }
  }

  const handleSeed = async () => {
    setLoading(true)
    setError('')
    setSuccessMessage('')

    try {
      await seedDatabase({
        name: schoolName.trim() || 'My School',
        schoolName: schoolName.trim() || 'CosmicLMS',
        schoolTagline: schoolTagline.trim() || 'Education Platform',
        slug: 'default'
      })
      setSuccessMessage(t('success.schoolInitialized'))
      await refreshStatus()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.initializationFailed'))
    } finally {
      setLoading(false)
    }
  }

  const getStatusTitle = (s: SetupStatus): string => {
    switch (s) {
      case 'no_connection':
        return t('status.noConnection.title')
      case 'no_tables':
        return t('status.noTables.title')
      case 'no_tenant':
        return t('status.noTenant.title')
      case 'no_staff':
        return t('status.noStaff.title')
      case 'ready':
        return t('status.ready.title')
      default:
        return ''
    }
  }

  const getStatusDescription = (s: SetupStatus): string => {
    switch (s) {
      case 'no_connection':
        return t('status.noConnection.description')
      case 'no_tables':
        return t('status.noTables.description')
      case 'no_tenant':
        return t('status.noTenant.description')
      case 'no_staff':
        return t('status.noStaff.description')
      case 'ready':
        return t('status.ready.description')
      default:
        return ''
    }
  }

  if (status === 'loading') {
    return (
      <AuthLayout title={t('title')} subtitle={t('checkingStatus')}>
        <div className="flex justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={t('title')}
      subtitle={t('subtitle')}
    >
      <div className="space-y-6">
        {/* Status indicator */}
        <div className="flex items-center gap-3 p-4 bg-white/5 rounded-xl border border-white/10">
          <StatusIcon status={status} />
          <div>
            <p className="text-white font-medium">{getStatusTitle(status)}</p>
            <p className="text-gray-400 text-sm">{getStatusDescription(status)}</p>
          </div>
        </div>

        {/* Progress steps */}
        <div className="space-y-3">
          <StepItem
            number={1}
            title={t('steps.database.title')}
            description={t('steps.database.description')}
            completed={status !== 'no_tables' && status !== 'no_connection'}
            current={status === 'no_tables'}
          />
          <StepItem
            number={2}
            title={t('steps.school.title')}
            description={t('steps.school.description')}
            completed={status !== 'no_tables' && status !== 'no_tenant' && status !== 'no_connection'}
            current={status === 'no_tenant'}
          />
          <StepItem
            number={3}
            title={t('steps.admin.title')}
            description={t('steps.admin.description')}
            completed={status === 'ready'}
            current={status === 'no_staff'}
          />
        </div>

        {/* Success message */}
        {successMessage && (
          <div className="p-3 bg-green-500/10 border border-green-500/30 rounded-lg text-green-400 text-sm flex items-center gap-2">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            {successMessage}
          </div>
        )}

        <ErrorMessage message={error} />

        {/* Action buttons */}
        {status === 'no_connection' && (
          <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl">
            <p className="text-red-400 text-sm mb-3">
              {t('errors.connectionFailed')}
            </p>
            <button
              onClick={refreshStatus}
              className="w-full py-2.5 bg-white/10 hover:bg-white/20 rounded-lg font-medium text-white transition-colors duration-200"
            >
              {t('buttons.retryConnection')}
            </button>
          </div>
        )}

        {status === 'no_tables' && (
          <button
            onClick={handleMigrate}
            disabled={loading}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-medium text-white transition-colors duration-200"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                {t('loading.creatingDatabase')}
              </span>
            ) : (
              t('buttons.prepareDatabase')
            )}
          </button>
        )}

        {status === 'no_tenant' && (
          <div className="space-y-4">
            <div className="p-4 bg-white/5 rounded-xl border border-white/10">
              <h3 className="text-white font-medium mb-3">{t('form.configureSchool')}</h3>
              <div className="space-y-3">
                <FormField
                  id="schoolName"
                  label={t('form.schoolName')}
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder={t('form.schoolNamePlaceholder')}
                />
                <FormField
                  id="schoolTagline"
                  label={t('form.tagline')}
                  type="text"
                  value={schoolTagline}
                  onChange={(e) => setSchoolTagline(e.target.value)}
                  placeholder={t('form.taglinePlaceholder')}
                />
              </div>
            </div>
            <button
              onClick={handleSeed}
              disabled={loading}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-medium text-white transition-colors duration-200"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  {t('loading.initializingSchool')}
                </span>
              ) : (
                t('buttons.initializeSchool')
              )}
            </button>
          </div>
        )}
      </div>
    </AuthLayout>
  )
}

function StatusIcon({ status }: { status: SetupStatus }) {
  if (status === 'no_connection') {
    return (
      <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center">
        <svg className="w-5 h-5 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </div>
    )
  }

  if (status === 'ready') {
    return (
      <div className="w-10 h-10 rounded-full bg-green-500/20 flex items-center justify-center">
        <svg className="w-5 h-5 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      </div>
    )
  }

  return (
    <div className="w-10 h-10 rounded-full bg-yellow-500/20 flex items-center justify-center">
      <svg className="w-5 h-5 text-yellow-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
    </div>
  )
}

function StepItem({
  number,
  title,
  description,
  completed,
  current
}: {
  number: number
  title: string
  description: string
  completed: boolean
  current: boolean
}) {
  return (
    <div className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
      current ? 'bg-indigo-500/10 border border-indigo-500/30' : 'bg-white/5 border border-white/10'
    }`}>
      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
        completed
          ? 'bg-green-500/20 text-green-400'
          : current
            ? 'bg-indigo-500/20 text-indigo-400'
            : 'bg-white/10 text-gray-500'
      }`}>
        {completed ? (
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        ) : (
          number
        )}
      </div>
      <div>
        <p className={`font-medium ${current ? 'text-white' : completed ? 'text-green-400' : 'text-gray-500'}`}>
          {title}
        </p>
        <p className="text-gray-500 text-xs">{description}</p>
      </div>
    </div>
  )
}

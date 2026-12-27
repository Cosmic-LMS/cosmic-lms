'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { useFeatureFlag, FEATURE_FLAG_KEYS } from '@/app/contexts/FeatureFlagsContext'
import Loader from '@/app/components/Loader'
import { Assignment, ViewState } from '@/app/types'
import { getStudentAssignments, getStatusColor } from '@/app/api/assignments'
import { FileText, Clock, CheckCircle, XCircle, AlertCircle, Plus } from 'lucide-react'
import { ListSkeleton } from '@/app/components/ui/LoadingState'
import { TelegramPromoBanner } from '@/app/components/TelegramPromoBanner'

export default function HomeworkPage() {
  const router = useRouter()
  const t = useTranslations('assignments')
  const tCommon = useTranslations('common')
  const locale = useLocale()
  const { userDetails, handleLogout, isLoading, canRender } = useProtectedPage()
  const { navigate } = useViewNavigation()
  const isHomeworkEnabled = useFeatureFlag(FEATURE_FLAG_KEYS.HOMEWORK)

  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Redirect if homework module is disabled
  useEffect(() => {
    if (!isHomeworkEnabled) {
      router.push('/dashboard')
    }
  }, [isHomeworkEnabled, router])

  useEffect(() => {
    if (userDetails && isHomeworkEnabled) {
      loadAssignments()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userDetails, isHomeworkEnabled])

  const loadAssignments = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await getStudentAssignments()
      setAssignments(data)
    } catch (err) {
      setError(t('homeworkPage.errorLoading'))
      console.error('Error loading assignments:', err)
    } finally {
      setLoading(false)
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'waiting':
        return <Clock className="w-4 h-4" />
      case 'on_review':
        return <FileText className="w-4 h-4" />
      case 'rework':
        return <AlertCircle className="w-4 h-4" />
      case 'passed':
        return <CheckCircle className="w-4 h-4" />
      case 'failed':
        return <XCircle className="w-4 h-4" />
      default:
        return <FileText className="w-4 h-4" />
    }
  }

  if (isLoading) {
    return <Loader />
  }

  if (!canRender || !userDetails || !isHomeworkEnabled) {
    return null
  }

  return (
    <MainLayout
      currentView={ViewState.DASHBOARD}
      onNavigate={navigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails.firstName || userDetails.email}
      userEmail={userDetails.email}
      userRoles={userDetails.roles || []}
      onLogout={handleLogout}
    >
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-white mb-1">{t('homeworkPage.title')}</h1>
            <p className="text-slate-400 text-sm">{t('homeworkPage.subtitle')}</p>
          </div>
          <button
            onClick={() => router.push('/homework/submit')}
            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            {t('homeworkPage.submitWork')}
          </button>
        </div>

        <TelegramPromoBanner />

        {/* Content */}
        {loading ? (
          <div className="space-y-4">
            <ListSkeleton count={5} />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center min-h-[40vh] text-center">
            <AlertCircle className="w-12 h-12 text-red-400 mb-4" />
            <p className="text-red-400 mb-4">{error}</p>
            <button
              onClick={loadAssignments}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
            >
              {t('tryAgain')}
            </button>
          </div>
        ) : assignments.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[40vh] text-center">
            <FileText className="w-16 h-16 text-slate-600 mb-4" />
            <h2 className="text-xl font-semibold text-white mb-2">{t('homeworkPage.noHomework')}</h2>
            <p className="text-slate-400 mb-6">{t('homeworkPage.noHomeworkDescription')}</p>
            <button
              onClick={() => router.push('/homework/submit')}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              {t('homeworkPage.submitFirstWork')}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {assignments.map((assignment) => (
              <div
                key={assignment.id}
                onClick={() => router.push(`/homework/${assignment.id}`)}
                className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4 sm:p-6 hover:bg-slate-800/70 hover:border-slate-600/50 transition-all cursor-pointer"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                    <h3 className="text-base sm:text-lg font-semibold text-white">
                      {assignment.projectTitle}
                    </h3>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full border w-fit ${getStatusColor(assignment.status)}`}>
                      {getStatusIcon(assignment.status)}
                      {tCommon(`assignmentStatus.${assignment.status}`)}
                    </span>
                  </div>
                  <p className="text-slate-400 text-sm">{assignment.courseTitle}</p>

                  <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-sm">
                    {assignment.score !== undefined && assignment.score !== null && (
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500">{t('grade')}:</span>
                        <span className={`font-medium ${
                          assignment.score >= (assignment.passThreshold || 70)
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                        }`}>
                          {assignment.score}%
                        </span>
                        <span className="text-slate-600">/ {assignment.passThreshold || 70}% {t('homeworkPage.forPass')}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-slate-500">
                      <Clock className="w-4 h-4" />
                      {new Date(assignment.submittedAt).toLocaleDateString(locale, {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </MainLayout>
  )
}

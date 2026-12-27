'use client'

import React, { useState, useEffect, use } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import dynamic from 'next/dynamic'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { useFeatureFlag, FEATURE_FLAG_KEYS } from '@/app/contexts/FeatureFlagsContext'
import Loader from '@/app/components/Loader'
import { MarkdownText } from '@/app/components/MarkdownText'
import { Assignment, ViewState } from '@/app/types'
import { getAssignmentDetails, submitRework, updateSubmission, getStatusColor } from '@/app/api/assignments'
import CriteriaList from '@/app/components/review/CriteriaList'
import { ArrowLeft, User, AlertCircle, Send, Pencil, Eye } from 'lucide-react'
import { dispatchMomentumEvent } from '@/app/components/layout/MomentumIndicator'
import { TextWithLinks } from '@/app/utils/linkify'
import { withSafeMarkdown } from '@/app/lib/safe-markdown'

const MDPreview = dynamic(() => import('@uiw/react-md-editor').then(mod => withSafeMarkdown(mod.default.Markdown)), {
  ssr: false,
  loading: () => <div className="h-16 bg-slate-800/30 rounded animate-pulse" />
})

export default function AssignmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const t = useTranslations('assignments')
  const tCommon = useTranslations('common')
  const locale = useLocale()
  const { userDetails, handleLogout, isLoading, canRender } = useProtectedPage()
  const { navigate } = useViewNavigation()
  const isHomeworkEnabled = useFeatureFlag(FEATURE_FLAG_KEYS.HOMEWORK)

  const [assignment, setAssignment] = useState<Assignment | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reworkContent, setReworkContent] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showReworkForm, setShowReworkForm] = useState(false)
  const [editContent, setEditContent] = useState('')
  const [showEditForm, setShowEditForm] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [studentPreview, setStudentPreview] = useState(false)

  // Redirect if homework module is disabled
  useEffect(() => {
    if (!isHomeworkEnabled) {
      router.push('/dashboard')
    }
  }, [isHomeworkEnabled, router])

  useEffect(() => {
    if (userDetails && id && isHomeworkEnabled) {
      loadAssignment()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userDetails, id, isHomeworkEnabled])

  // Staff can open any assignment of the tenant (the review page needs that),
  // but the student actions below belong to the owner and the API rejects them
  // for anyone else. Hide them unless we positively know the work is someone else's.
  const isForeignWork = Boolean(
    assignment?.studentEmail &&
    userDetails?.email &&
    assignment.studentEmail.toLowerCase() !== userDetails.email.toLowerCase()
  )
  const showStudentActions = !isForeignWork || studentPreview

  const loadAssignment = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await getAssignmentDetails(id)
      setAssignment(data)
    } catch (err) {
      setError(t('errorLoadingAssignment'))
      console.error('Error loading assignment:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmitRework = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reworkContent.trim()) return

    try {
      setSubmitting(true)
      await submitRework(id, reworkContent.trim())
      setReworkContent('')
      setShowReworkForm(false)
      dispatchMomentumEvent()
      await loadAssignment()
    } catch (err: any) {
      setError(err.message || t('errorSubmittingRework'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editContent.trim()) return

    try {
      setSubmitting(true)
      setEditError(null)
      await updateSubmission(id, editContent.trim())
      setShowEditForm(false)
      await loadAssignment()
    } catch (err: any) {
      // 409 — a reviewer took the work while the form was open; reload so the
      // student sees the real state instead of a stale edit form.
      setEditError(err.message || t('errorEditingSubmission'))
      await loadAssignment()
    } finally {
      setSubmitting(false)
    }
  }

  if (isLoading) {
    return <Loader />
  }

  if (!canRender || !userDetails) {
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
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <button
          onClick={() => router.push('/homework')}
          className="flex items-center gap-2 text-slate-400 hover:text-white mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('backToHomework')}
        </button>

        {loading ? (
          <div className="flex items-center justify-center min-h-[40vh]">
            <div className="text-slate-400">{t('loading')}</div>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center min-h-[40vh] text-center">
            <AlertCircle className="w-12 h-12 text-red-400 mb-4" />
            <p className="text-red-400 mb-4">{error}</p>
            <button
              onClick={loadAssignment}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
            >
              {t('tryAgain')}
            </button>
          </div>
        ) : assignment ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Content - Left Column */}
            <div className="lg:col-span-2 space-y-6">
              {/* Staff opened someone else's work: student actions belong to the owner */}
              {isForeignWork && (
                <div className="bg-slate-800/50 border border-amber-500/30 rounded-xl p-4">
                  <div className="flex items-start gap-3">
                    <Eye className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-white text-sm font-medium">{t('foreignWorkTitle')}</p>
                      <p className="text-slate-400 text-sm mt-1">
                        {t('foreignWorkDescription', { student: assignment.studentName || assignment.studentEmail || '' })}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-3">
                        <button
                          onClick={() => router.push(`/review/${assignment.id}`)}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors text-sm"
                        >
                          {t('openInReview')}
                        </button>
                        <button
                          onClick={() => setStudentPreview(v => !v)}
                          className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors text-sm"
                        >
                          {studentPreview ? t('hideStudentView') : t('viewAsStudent')}
                        </button>
                      </div>
                      {studentPreview && (
                        <p className="text-xs text-amber-400/80 mt-2">{t('studentViewHint')}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
              {/* Title & Project Info */}
              <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h1 className="text-2xl font-bold text-white">{assignment.projectTitle}</h1>
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-full border whitespace-nowrap ${getStatusColor(assignment.status)}`}>
                        {tCommon(`assignmentStatus.${assignment.status}`)}
                      </span>
                    </div>
                    <p className="text-slate-400 mt-1">{assignment.courseTitle}</p>
                  </div>
                </div>
                
                {/* Project Description - Collapsible */}
                {assignment.projectDescription && (
                  <details className="group">
                    <summary className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white transition-colors">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-600 bg-slate-700/50 text-xs group-open:rotate-45 transition-transform">
                        +
                      </span>
                      {t('taskDescription')}
                    </summary>
                    <div className="mt-4 pt-4 border-t border-slate-700/50">
                      <div className="text-slate-300 text-sm prose prose-sm prose-invert max-w-none prose-a:text-indigo-400 prose-a:no-underline hover:prose-a:underline prose-strong:text-white prose-ul:list-disc prose-ol:list-decimal">
                        <MDPreview source={assignment.projectDescription || ''} />
                      </div>
                    </div>
                  </details>
                )}
              </div>

              {/* Criteria Results - Show for student */}
              {assignment.projectCriterias && assignment.projectCriterias.length > 0 && (
                <CriteriaList
                  projectCriterias={assignment.projectCriterias}
                  assignmentCriterias={assignment.criterias}
                  onCriteriasChange={() => {}}
                  isDisabled={true}
                  viewedAs="student"
                />
              )}

              {/* Attempts History — students see real submissions only, precheck snapshots are reviewer-side */}
              {(() => {
                const submissionAttempts = (assignment.attempts || []).filter(a => a.kind !== 'precheck')
                if (submissionAttempts.length <= 1) return null
                return (
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
                  <h2 className="text-lg font-semibold text-white mb-4">{t('attemptsHistory')} ({submissionAttempts.length})</h2>
                  <div className="space-y-4">
                    {submissionAttempts.map((attempt, index) => (
                      <div key={attempt.id} className="py-3 border-b border-slate-700/50 last:border-0">
                        <div className="flex items-center gap-3 mb-2">
                          <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-sm font-medium text-slate-300 flex-shrink-0">
                            {submissionAttempts.length - index}
                          </div>
                          <div className="flex-1">
                            <div className="text-sm text-slate-300">
                              {new Date(attempt.submittedAt).toLocaleDateString(locale, {
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </div>
                            {attempt.score !== undefined && attempt.score !== null && (
                              <div className="text-xs text-slate-500">{t('grade')}: {attempt.score}%</div>
                            )}
                          </div>
                        </div>
                        {attempt.reviewerComment && (
                          <div className="ml-11 mt-2 p-3 bg-[var(--cosmic-bg-card)]/50 rounded-lg">
                            <p className="text-xs uppercase tracking-wider text-slate-500 mb-1">{t('reviewerComment')}</p>
                            <MarkdownText text={attempt.reviewerComment} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                )
              })()}
            </div>

            {/* Side Content - Right Column */}
            <div className="space-y-6">
              {/* Submitted Work Info */}
              <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6 space-y-4">
                <h2 className="text-lg font-semibold text-white">{t('yourWork')}</h2>

                {/* Status */}
                <div className="p-3 rounded-lg bg-[var(--cosmic-bg-card)]/50">
                  <p className="text-xs uppercase tracking-wider text-slate-500 mb-1">{t('status')}</p>
                  <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${
                    assignment.status === 'passed' ? 'text-emerald-400' :
                    assignment.status === 'failed' ? 'text-red-400' :
                    assignment.status === 'rework' ? 'text-amber-400' :
                    assignment.status === 'on_review' ? 'text-blue-400' :
                    'text-slate-300'
                  }`}>
                    {tCommon(`assignmentStatus.${assignment.status}`)}
                  </span>
                </div>

                {/* Dates */}
                <div className="space-y-2">
                  <div className="p-3 rounded-lg bg-[var(--cosmic-bg-card)]/50">
                    <p className="text-xs uppercase tracking-wider text-slate-500 mb-1">{t('submissionDate')}</p>
                    <p className="text-white text-sm">
                      {new Date(assignment.submittedAt).toLocaleDateString(locale, {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  </div>
                  {assignment.reviewedAt && (
                    <div className="p-3 rounded-lg bg-[var(--cosmic-bg-card)]/50">
                      <p className="text-xs uppercase tracking-wider text-slate-500 mb-1">{t('reviewDate')}</p>
                      <p className="text-white text-sm">
                        {new Date(assignment.reviewedAt).toLocaleDateString(locale, {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </p>
                    </div>
                  )}
                </div>

                {/* Work Content */}
                <div className="pt-4 border-t border-slate-700/50">
                  <p className="text-xs uppercase tracking-wider text-slate-500 mb-2">{t('yourAnswer')}</p>
                  {showEditForm ? (
                    <form onSubmit={handleSaveEdit} className="space-y-3">
                      <textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        placeholder={t('reworkPlaceholder')}
                        rows={4}
                        className="w-full bg-[var(--cosmic-bg-card)] border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none text-sm"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={submitting || isForeignWork || !editContent.trim()}
                          className="flex-1 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-lg transition-colors text-sm"
                        >
                          {submitting ? t('submitting') : t('saveChanges')}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setShowEditForm(false); setEditError(null) }}
                          className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors text-sm"
                        >
                          {t('cancel')}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="bg-[var(--cosmic-bg-card)]/50 rounded-lg p-3 max-h-[200px] overflow-y-auto text-sm text-slate-300">
                      <TextWithLinks text={assignment.content} />
                    </div>
                  )}
                  {editError && (
                    <p className="mt-2 text-sm text-red-400">{editError}</p>
                  )}
                </div>

                {/* Edit submitted work — only while nobody has taken it for review */}
                {showStudentActions && assignment.status === 'waiting' && !showEditForm && (
                  <div className="pt-4 border-t border-slate-700/50">
                    <button
                      onClick={() => { setEditContent(assignment.content || ''); setEditError(null); setShowEditForm(true) }}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors text-sm"
                    >
                      <Pencil className="w-4 h-4" />
                      {t('editSubmission')}
                    </button>
                    <p className="mt-2 text-xs text-slate-500">{t('editSubmissionHint')}</p>
                  </div>
                )}
              </div>

              {/* Reviewer Info */}
              {assignment.reviewerName && (
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center flex-shrink-0">
                      <User className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">{assignment.reviewerName}</p>
                      <p className="text-xs text-slate-400">{t('reviewerInfo')}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Reviewer Comment */}
              {assignment.reviewerComment && (
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
                  <h2 className="text-lg font-semibold text-white mb-3">{t('reviewerComment')}</h2>
                  <MarkdownText text={assignment.reviewerComment} />
                </div>
              )}

              {/* Grade Display */}
              {assignment.score !== undefined && assignment.score !== null && (
                <div className={`rounded-xl p-6 border ${
                  assignment.score >= (assignment.passThreshold || 70) 
                    ? 'bg-emerald-500/10 border-emerald-500/30' 
                    : 'bg-amber-500/10 border-amber-500/30'
                }`}>
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-base font-semibold text-white">{t('finalGrade')}</h2>
                    <span className="text-xs text-slate-400">{t('threshold')}: {assignment.passThreshold || 70}%</span>
                  </div>
                  <div className="flex items-center gap-3 mb-3">
                    <span className={`text-4xl font-bold ${
                      assignment.score >= (assignment.passThreshold || 70) ? 'text-emerald-400' : 'text-amber-400'
                    }`}>
                      {assignment.score}%
                    </span>
                  </div>
                  {/* Progress Bar */}
                  <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                    <div 
                      className={`h-full transition-all ${
                        assignment.score >= (assignment.passThreshold || 70) ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${assignment.score}%` }}
                    />
                  </div>
                  <p className={`mt-2 text-sm ${
                    assignment.score >= (assignment.passThreshold || 70) ? 'text-emerald-400' : 'text-amber-400'
                  }`}>
                    {assignment.score >= (assignment.passThreshold || 70) ? t('workPassed') : t('thresholdNotReached')}
                  </p>
                </div>
              )}

              {/* All attempts used - failed */}
              {assignment.status === 'failed' && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
                    <h2 className="text-lg font-semibold text-red-400">{t('allAttemptsUsed')}</h2>
                  </div>
                  <p className="text-slate-400 text-sm">
                    {t('allAttemptsUsedDescription', { maxAttempts: assignment.maxAttempts ?? 3 })}
                  </p>
                </div>
              )}

              {/* Rework Form - only if attempts left */}
              {showStudentActions && assignment.status === 'rework' && ((assignment.attempts || []).filter(a => a.kind !== 'precheck').length || 1) < (assignment.maxAttempts ?? 3) && (
                <div className="bg-slate-800/50 border border-orange-500/30 rounded-xl p-6">
                  <h2 className="text-lg font-semibold text-white mb-2">{t('reworkRequired')}</h2>
                  <p className="text-slate-400 text-sm mb-4">
                    {t('reworkDescription')}
                  </p>
                  
                  {showReworkForm ? (
                    <form onSubmit={handleSubmitRework} className="space-y-4">
                      <textarea
                        value={reworkContent}
                        onChange={(e) => setReworkContent(e.target.value)}
                        placeholder={t('reworkPlaceholder')}
                        rows={3}
                        className="w-full bg-[var(--cosmic-bg-card)] border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent resize-none text-sm"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={submitting || isForeignWork || !reworkContent.trim()}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-lg transition-colors text-sm"
                        >
                          {submitting ? t('submitting') : (
                            <>
                              <Send className="w-4 h-4" />
                              {t('submit')}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowReworkForm(false)}
                          className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors text-sm"
                        >
                          {t('cancel')}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      onClick={() => setShowReworkForm(true)}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg transition-colors"
                    >
                      <Send className="w-4 h-4" />
                      {t('submitRework')}
                    </button>
                  )}
                </div>
              )}

              {/* Improve Score Form - for passed but not 100% and attempts left */}
              {showStudentActions && assignment.status === 'passed' && (assignment.score || 0) < 100 && ((assignment.attempts || []).filter(a => a.kind !== 'precheck').length || 1) < (assignment.maxAttempts ?? 3) && (
                <div className="bg-slate-800/50 border border-indigo-500/30 rounded-xl p-6">
                  <h2 className="text-lg font-semibold text-white mb-2">{t('improveScore')}</h2>
                  <p className="text-slate-400 text-sm mb-4">
                    {t('improveScoreDescription')}
                  </p>
                  
                  {showReworkForm ? (
                    <form onSubmit={handleSubmitRework} className="space-y-4">
                      <textarea
                        value={reworkContent}
                        onChange={(e) => setReworkContent(e.target.value)}
                        placeholder={t('reworkPlaceholder')}
                        rows={3}
                        className="w-full bg-[var(--cosmic-bg-card)] border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none text-sm"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={submitting || isForeignWork || !reworkContent.trim()}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-lg transition-colors text-sm"
                        >
                          {submitting ? t('submitting') : (
                            <>
                              <Send className="w-4 h-4" />
                              {t('submit')}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowReworkForm(false)}
                          className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors text-sm"
                        >
                          {t('cancel')}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      onClick={() => setShowReworkForm(true)}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
                    >
                      <Send className="w-4 h-4" />
                      {t('submitImprovement')}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </MainLayout>
  )
}

'use client'

import React, { use } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { useFeatureFlag, FEATURE_FLAG_KEYS } from '@/app/contexts/FeatureFlagsContext'
import { useAssignment } from '@/app/hooks/useAssignment'
import Loader from '@/app/components/Loader'
import { ViewState } from '@/app/types'
import CriteriaList from '@/app/components/review/CriteriaList'
import { ArrowLeft, AlertCircle } from 'lucide-react'
import {
  AssignmentHeader,
  ProjectDescription,
  AttemptsHistory,
  SubmittedWorkCard,
  ReviewForm,
  GradeDisplay,
  TakeAssignmentCard
} from './components'

export default function ReviewAssignmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const t = useTranslations('assignments')
  const { userDetails, handleLogout, isLoading, canRender } = useProtectedPage()
  const { navigate } = useViewNavigation()
  const isHomeworkEnabled = useFeatureFlag(FEATURE_FLAG_KEYS.HOMEWORK)

  const {
    assignment,
    loading,
    error,
    submitError,
    score,
    setScore,
    comment,
    setComment,
    submitting,
    passThreshold,
    isPassing,
    allCriteriasMarked,
    unmarkedCriteriasCount,
    allCriteriasBlocked,
    savingDraft,
    draftSavedAt,
    loadAssignment,
    handleTakeAssignment,
    handleSaveDraft,
    handleSubmitReview,
    handleCriteriasChange,
    handleDeleteAssignment
  } = useAssignment({
    id,
    userDetails,
    isHomeworkEnabled
  })

  if (isLoading) {
    return <Loader />
  }

  if (!canRender || !userDetails) {
    return null
  }

  // Check reviewer permissions before rendering
  const hasReviewerAccess = userDetails.roles.includes('teacher') || userDetails.roles.includes('admin')
  if (!hasReviewerAccess) {
    return null // Will redirect in useEffect
  }

  const isAdmin = userDetails.roles.includes('admin')
  const isCompleted = assignment?.status === 'passed' || assignment?.status === 'failed'
  // Grading is allowed while the work is actively taken (`on_review`) or already
  // reviewed (rework/passed/failed — lets a reviewer correct their own verdict).
  // A `waiting` work — including a resubmitted rework — must be taken first:
  // until then the student may still fix what they sent.
  const canReview = assignment?.status === 'on_review' || assignment?.status === 'rework' || isCompleted
  const canTake = assignment?.status === 'waiting'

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
        {/* Back Button */}
        <button
          onClick={() => router.push('/review')}
          className="flex items-center gap-2 text-slate-400 hover:text-white mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('backToReviewList')}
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
              onClick={() => loadAssignment()}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
            >
              {t('tryAgain')}
            </button>
          </div>
        ) : assignment ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Content - Left Column */}
            <div className="lg:col-span-2 space-y-6">
              {/* Title & Project Info */}
              <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
                <AssignmentHeader
                  assignment={assignment}
                  isAdmin={isAdmin}
                  submitting={submitting}
                  onDelete={handleDeleteAssignment}
                />
                <ProjectDescription description={assignment.projectDescription || ''} />
              </div>

              {/* Criteria List - Show for review form, or disabled preview when work not taken */}
              {(canReview || canTake) && (
                <CriteriaList
                  projectCriterias={assignment.projectCriterias}
                  assignmentCriterias={assignment.criterias}
                  onCriteriasChange={handleCriteriasChange}
                  isDisabled={submitting || canTake}
                  viewedAs="reviewer"
                  onNoAccessAllChange={(checked) => { if (checked) setScore(0) }}
                />
              )}

              {/* Attempts History */}
              <AttemptsHistory attempts={assignment.attempts || []} />
            </div>

            {/* Side Content - Right Column */}
            <div className="space-y-6">
              <SubmittedWorkCard assignment={assignment} />

              {/* Grade Display - for already reviewed */}
              {isCompleted && (
                <GradeDisplay
                  score={assignment.score || 0}
                  passThreshold={passThreshold}
                  isPassed={assignment.status === 'passed'}
                />
              )}

              {/* Take Assignment Button - New submission */}
              {canTake && (
                <TakeAssignmentCard
                  submitting={submitting}
                  onTake={handleTakeAssignment}
                />
              )}

              {/* Submit error - shown inline so the form (and typed feedback) stays on screen */}
              {submitError && (
                <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400 text-sm">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Review Form - Grade & Comment */}
              {canReview && (
                <ReviewForm
                  score={score}
                  onScoreChange={setScore}
                  comment={comment}
                  onCommentChange={setComment}
                  passThreshold={passThreshold}
                  isPassing={isPassing}
                  submitting={submitting}
                  isRework={assignment.status === 'rework'}
                  isCompleted={isCompleted}
                  attemptCount={assignment.attempts?.filter(a => a.kind !== 'precheck').length || 1}
                  maxAttempts={assignment.maxAttempts ?? 3}
                  studentContent={assignment.content}
                  allCriteriasMarked={allCriteriasMarked}
                  unmarkedCriteriasCount={unmarkedCriteriasCount}
                  allCriteriasBlocked={allCriteriasBlocked}
                  savingDraft={savingDraft}
                  draftSavedAt={draftSavedAt}
                  onSaveDraft={handleSaveDraft}
                  onSubmit={handleSubmitReview}
                />
              )}
            </div>
          </div>
        ) : null}
      </div>
    </MainLayout>
  )
}

'use client'

import { useState, useEffect } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations, useLocale } from 'next-intl'
import { Maximize2, ArrowLeft, Save, Check } from 'lucide-react'
import { GradeSlider } from './GradeSlider'
import { TextWithLinks } from '@/app/utils/linkify'

const CommentEditor = dynamic(() => import('@/app/components/CommentEditor').then(mod => mod.CommentEditor), {
  ssr: false,
  loading: () => <div className="h-[220px] bg-[var(--cosmic-bg-card)] border border-slate-700 rounded-lg animate-pulse" />
})

interface ReviewFormProps {
  score: number
  onScoreChange: (score: number) => void
  comment: string
  onCommentChange: (comment: string) => void
  passThreshold: number
  isPassing: boolean
  submitting: boolean
  isRework: boolean
  isCompleted?: boolean
  attemptCount?: number
  maxAttempts?: number
  studentContent: string
  allCriteriasMarked: boolean
  unmarkedCriteriasCount: number
  allCriteriasBlocked: boolean
  savingDraft?: boolean
  draftSavedAt?: number | null
  onSaveDraft?: () => void
  onSubmit: () => void
}

export function ReviewForm({
  score,
  onScoreChange,
  comment,
  onCommentChange,
  passThreshold,
  isPassing,
  submitting,
  isRework,
  isCompleted,
  attemptCount = 1,
  maxAttempts = 3,
  studentContent,
  allCriteriasMarked,
  unmarkedCriteriasCount,
  allCriteriasBlocked,
  savingDraft = false,
  draftSavedAt = null,
  onSaveDraft,
  onSubmit
}: ReviewFormProps) {
  const t = useTranslations('assignments')
  const locale = useLocale()
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isModalVisible, setIsModalVisible] = useState(false)

  // Check if student can submit more attempts
  const canStudentResubmit = attemptCount < maxAttempts

  // Handle modal open with animation
  const openModal = () => {
    setIsModalOpen(true)
    // Small delay to trigger CSS transition
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setIsModalVisible(true)
      })
    })
  }

  // Handle modal close with animation
  const closeModal = () => {
    setIsModalVisible(false)
    setTimeout(() => {
      setIsModalOpen(false)
    }, 200) // Match transition duration
  }

  // Close modal on Escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isModalOpen) {
        closeModal()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isModalOpen])

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isModalOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isModalOpen])

  return (
    <>
      {/* Comment */}
      <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-white">{t('comment')}</h2>
          <button
            onClick={openModal}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
            title={t('expandFullScreen')}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('expand')}</span>
          </button>
        </div>
        <CommentEditor
          value={comment}
          onChange={onCommentChange}
          placeholder={t('commentPlaceholder')}
          lang={locale}
          height={220}
        />
      </div>

      {/* Grade */}
      <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-white">{t('finalGrade')}</h2>
          <span className="text-xs text-slate-400">{t('threshold')}: {passThreshold}%</span>
        </div>

        <GradeSlider
          score={score}
          passThreshold={passThreshold}
          isPassing={isPassing}
          onChange={onScoreChange}
        />
      </div>

      {/* Submit + save draft */}
      <div className="flex items-stretch gap-2">
        <button
          onClick={onSubmit}
          disabled={submitting || savingDraft || !allCriteriasMarked}
          className={`flex-1 py-3 font-medium rounded-xl transition-colors ${
            isCompleted
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
              : isPassing
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-amber-600 hover:bg-amber-700 text-white'
          } disabled:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60`}
        >
          {submitting
            ? t('submitting')
            : isCompleted
              ? t('updateReview')
              : isPassing
                ? t('passWork')
                : isRework
                  ? t('amendReview')
                  : t('sendToRework')
          }
        </button>

        {/* Save as draft — keeps the review on the server without sending it */}
        {onSaveDraft && (
          <div className="relative group shrink-0">
            <button
              onClick={onSaveDraft}
              disabled={submitting || savingDraft}
              aria-label={t('saveDraft')}
              title={t('saveDraft')}
              className="h-full px-4 rounded-xl border border-slate-700 bg-slate-800/50 text-slate-300 hover:text-white hover:border-slate-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {savingDraft
                ? <Save className="w-5 h-5 animate-pulse" />
                : draftSavedAt
                  ? <Check className="w-5 h-5 text-emerald-400" />
                  : <Save className="w-5 h-5" />
              }
            </button>
            <span className="pointer-events-none absolute bottom-full right-0 mb-2 whitespace-nowrap rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 opacity-0 group-hover:opacity-100 transition-opacity">
              {t('saveDraft')}
            </span>
          </div>
        )}
      </div>

      {draftSavedAt && !savingDraft && (
        <p className="text-xs text-center text-slate-400">
          {t('draftSaved', {
            time: new Date(draftSavedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
          })}
        </p>
      )}

      {/* Warning if not all criterias marked */}
      {!allCriteriasMarked && (
        <p className="text-xs text-center text-amber-400">
          {t('criteria.remainingToMark', { count: unmarkedCriteriasCount })}
        </p>
      )}

      {/* Hint about preserved attempt when all blocked */}
      {allCriteriasBlocked && (
        <p className="text-xs text-center text-emerald-400">
          {t('attemptPreserved')}
        </p>
      )}

      {/* Hint about student resubmission */}
      {allCriteriasMarked && !isPassing && !allCriteriasBlocked && (
        <p className={`text-xs text-center ${canStudentResubmit ? 'text-slate-400' : 'text-amber-400'}`}>
          {canStudentResubmit
            ? t('studentCanResubmit', { remaining: maxAttempts - attemptCount })
            : t('studentCannotResubmit')
          }
        </p>
      )}

      {/* Full Screen Modal */}
      {isModalOpen && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-colors duration-200 ${
            isModalVisible ? 'bg-black/80' : 'bg-black/0'
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal()
          }}
        >
          <div
            className={`w-full max-w-4xl max-h-[90vh] rounded-2xl bg-[var(--cosmic-bg-card)] border border-slate-700/50 shadow-2xl flex flex-col transition-all duration-200 ${
              isModalVisible
                ? 'opacity-100 scale-100 translate-y-0'
                : 'opacity-0 scale-95 translate-y-4'
            }`}
          >
            <div className="flex items-center gap-3 p-4 border-b border-slate-700/50 flex-shrink-0">
              <button
                onClick={closeModal}
                className="text-slate-400 hover:text-white transition p-1"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h3 className="text-lg font-semibold text-white">{t('submittedWork')}</h3>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {/* Student Work */}
              <div>
                <h4 className="text-sm font-medium text-slate-400 mb-2">{t('studentAnswer')}</h4>
                <div className="bg-slate-800/50 rounded-lg p-4 min-h-[120px] max-h-[40vh] overflow-y-auto resize-y text-sm text-slate-300">
                  <TextWithLinks text={studentContent} />
                </div>
              </div>

              {/* Reviewer Comment */}
              <div>
                <h4 className="text-sm font-medium text-slate-400 mb-2">{t('reviewerComment')}</h4>
                <CommentEditor
                  value={comment}
                  onChange={onCommentChange}
                  placeholder={t('commentPlaceholder')}
                  lang={locale}
                  height={420}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations, useLocale } from 'next-intl'
import { User, Check, Copy, Bot, ChevronDown, ChevronUp, ThumbsDown, MessageSquarePlus, Send, Loader2 } from 'lucide-react'
import { Assignment } from '@/app/types'
import { getStatusColor, submitAiFeedback } from '@/app/api/assignments'
import { TextWithLinks } from '@/app/utils/linkify'
import { withSafeMarkdown } from '@/app/lib/safe-markdown'

const MDPreview = dynamic(() => import('@uiw/react-md-editor').then(mod => withSafeMarkdown(mod.default.Markdown)), {
  ssr: false,
  loading: () => <div className="h-16 bg-slate-800/30 rounded animate-pulse" />
})

interface SubmittedWorkCardProps {
  assignment: Assignment
}

export function SubmittedWorkCard({ assignment }: SubmittedWorkCardProps) {
  const t = useTranslations('assignments')
  const tCommon = useTranslations('common')
  const locale = useLocale()
  const [copiedField, setCopiedField] = useState<'name' | 'email' | null>(null)
  const [aiExpanded, setAiExpanded] = useState(false)
  const [showFeedbackForm, setShowFeedbackForm] = useState(false)
  const [feedbackText, setFeedbackText] = useState('')
  const [feedbackSaving, setFeedbackSaving] = useState(false)
  const [savedReviewerFeedback, setSavedReviewerFeedback] = useState<string | null>(null)

  const handleCopy = async (text: string | undefined, field: 'name' | 'email') => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(field)
      setTimeout(() => setCopiedField(null), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }

  const handleSubmitFeedback = async () => {
    if (!feedbackText.trim()) return
    setFeedbackSaving(true)
    try {
      await submitAiFeedback(assignment.id, feedbackText.trim())
      setSavedReviewerFeedback(feedbackText.trim())
      setShowFeedbackForm(false)
      setFeedbackText('')
    } catch (err) {
      console.error('Failed to submit AI feedback:', err)
    } finally {
      setFeedbackSaving(false)
    }
  }

  const formatDate = (value: string) => {
    const d = new Date(value)
    const date = d.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
    const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    return `${date}, ${time}`
  }

  const formatDateLong = (value: string) =>
    new Date(value).toLocaleString(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short'
    })

  // Attempts come ordered newest-first. `submittedAt` stays the initial submission;
  // each rework adds a newer submission attempt (with its own review date).
  const submissionAttempts = (assignment.attempts || []).filter(a => a.kind === 'submission')
  const latestSubmittedAt = submissionAttempts[0]?.submittedAt ?? assignment.submittedAt
  const originalSubmittedAt = submissionAttempts[submissionAttempts.length - 1]?.submittedAt ?? assignment.submittedAt
  const hasMultipleAttempts = latestSubmittedAt !== originalSubmittedAt

  const reviewedAttempts = submissionAttempts.filter(a => a.reviewedAt)
  const latestReviewedAt = assignment.reviewedAt ?? reviewedAttempts[0]?.reviewedAt
  const originalReviewedAt = reviewedAttempts[reviewedAttempts.length - 1]?.reviewedAt
  const hasMultipleReviews = !!originalReviewedAt && !!latestReviewedAt && originalReviewedAt !== latestReviewedAt

  return (
    <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-5 space-y-4">
      <h2 className="text-lg font-semibold text-white">{t('submittedWork')}</h2>

      {/* Student Info */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center">
          <User className="w-5 h-5 text-white" />
        </div>
        <div>
          <button
            onClick={() => handleCopy(assignment.studentName, 'name')}
            className="flex items-center gap-1 text-white font-medium text-sm hover:text-indigo-300 transition-colors group cursor-pointer"
            title={tCommon('copyToClipboard')}
          >
            <span>{assignment.studentName}</span>
            {copiedField === 'name' ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-slate-400" />
            )}
          </button>
          <button
            onClick={() => handleCopy(assignment.studentEmail, 'email')}
            className="flex items-center gap-1 text-slate-400 text-xs hover:text-white transition-colors group cursor-pointer"
            title={tCommon('copyToClipboard')}
          >
            <span>{assignment.studentEmail}</span>
            {copiedField === 'email' ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
            )}
          </button>
        </div>
      </div>

      {/* Status & dates — compact info block */}
      <div className="rounded-lg bg-[var(--cosmic-bg-card)]/50 p-3 space-y-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-500 mb-0.5">{t('status')}</p>
          <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${getStatusColor(assignment.status).replace('border', 'text').replace('bg-', 'text-')}`}>
            {tCommon(`assignmentStatus.${assignment.status}`)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-500 mb-0.5">{t(hasMultipleAttempts ? 'lastSubmissionDate' : 'submissionDate')}</p>
            <p
              className={`text-white text-sm ${hasMultipleAttempts ? 'cursor-help decoration-dotted decoration-slate-600 underline-offset-2 hover:underline' : ''}`}
              title={hasMultipleAttempts
                ? `${t('originalDate')}: ${formatDateLong(originalSubmittedAt)}`
                : formatDateLong(latestSubmittedAt)}
            >
              {formatDate(latestSubmittedAt)}
            </p>
          </div>
          {latestReviewedAt && (
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-500 mb-0.5">{t(hasMultipleReviews ? 'lastReviewDate' : 'reviewDate')}</p>
              <p
                className={`text-white text-sm ${hasMultipleReviews ? 'cursor-help decoration-dotted decoration-slate-600 underline-offset-2 hover:underline' : ''}`}
                title={hasMultipleReviews
                  ? `${t('originalDate')}: ${formatDateLong(originalReviewedAt!)}`
                  : formatDateLong(latestReviewedAt)}
              >
                {formatDate(latestReviewedAt)}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Work Content */}
      <div className="pt-4 border-t border-slate-700/50">
        <p className="text-xs uppercase tracking-wider text-slate-500 mb-2">{t('studentAnswer')}</p>
        <div className="bg-[var(--cosmic-bg-card)]/50 rounded-lg p-3 min-h-[100px] max-h-[400px] overflow-y-auto resize-y text-sm text-slate-300">
          <TextWithLinks text={assignment.content} />
        </div>
      </div>

      {/* AI Feedback */}
      {assignment.aiFeedback && (() => {
        let aiFeedbackText: string
        let aiDisagreement: string | undefined
        let reviewerFeedback: string | undefined
        try {
          const parsed = JSON.parse(assignment.aiFeedback)
          aiFeedbackText = parsed.feedback || assignment.aiFeedback
          aiDisagreement = parsed.disagreement
          reviewerFeedback = parsed.reviewerFeedback
        } catch {
          aiFeedbackText = assignment.aiFeedback
        }

        // Use saved feedback if just submitted
        const displayReviewerFeedback = savedReviewerFeedback || reviewerFeedback

        return (
          <div className="pt-4 border-t border-slate-700/50">
            <button
              type="button"
              onClick={() => setAiExpanded(!aiExpanded)}
              className="flex items-center gap-2 w-full text-left group"
            >
              <Bot className="w-4 h-4 text-violet-400" />
              <p className="text-xs uppercase tracking-wider text-violet-400 font-medium">{t('aiFeedback')}</p>
              {aiDisagreement && (
                <span className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-full">
                  <ThumbsDown className="w-2.5 h-2.5" />
                  {t('ai.studentDisagreement')}
                </span>
              )}
              {displayReviewerFeedback && (
                <span className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-blue-400 bg-blue-500/10 border border-blue-500/30 rounded-full">
                  <MessageSquarePlus className="w-2.5 h-2.5" />
                  {t('ai.reviewerFeedback')}
                </span>
              )}
              {aiExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-500 ml-auto" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 ml-auto" />
              )}
            </button>
            {aiExpanded && (
              <div className="mt-2 space-y-2">
                <div className="bg-violet-500/5 border border-violet-500/20 rounded-lg p-3 max-h-[400px] overflow-y-auto text-sm text-slate-300 prose prose-sm prose-invert max-w-none">
                  <MDPreview source={aiFeedbackText} />
                </div>
                {aiDisagreement && (
                  <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-3">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <ThumbsDown className="w-3.5 h-3.5 text-amber-400" />
                      <p className="text-xs uppercase tracking-wider text-amber-400 font-medium">{t('ai.studentDisagreement')}</p>
                    </div>
                    <p className="text-sm text-slate-300 whitespace-pre-wrap">{aiDisagreement}</p>
                  </div>
                )}
                {/* Reviewer feedback display */}
                {displayReviewerFeedback && (
                  <div className="bg-blue-500/5 border border-blue-500/20 rounded-lg p-3">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <MessageSquarePlus className="w-3.5 h-3.5 text-blue-400" />
                      <p className="text-xs uppercase tracking-wider text-blue-400 font-medium">{t('ai.reviewerFeedback')}</p>
                    </div>
                    <p className="text-sm text-slate-300 whitespace-pre-wrap">{displayReviewerFeedback}</p>
                  </div>
                )}
                {/* Reviewer feedback button & form */}
                {!displayReviewerFeedback && !showFeedbackForm && (
                  <button
                    type="button"
                    onClick={() => setShowFeedbackForm(true)}
                    className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors mt-1"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    {t('ai.leaveFeedback')}
                  </button>
                )}
                {showFeedbackForm && (
                  <div className="bg-blue-500/5 border border-blue-500/20 rounded-lg p-3 space-y-2">
                    <p className="text-xs uppercase tracking-wider text-blue-400 font-medium">{t('ai.reviewerFeedback')}</p>
                    <textarea
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      placeholder={t('ai.feedbackPlaceholder')}
                      className="w-full bg-slate-800/50 border border-slate-600/50 rounded-lg p-2.5 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 resize-y min-h-[80px]"
                    />
                    <div className="flex items-center gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => { setShowFeedbackForm(false); setFeedbackText('') }}
                        className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-300 transition-colors"
                      >
                        {t('cancel')}
                      </button>
                      <button
                        type="button"
                        onClick={handleSubmitFeedback}
                        disabled={!feedbackText.trim() || feedbackSaving}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
                      >
                        {feedbackSaving ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        {t('submit')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })()}
    </div>
  )
}

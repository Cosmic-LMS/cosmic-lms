'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2, CheckCircle2 } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Feedback,
  LessonReaction,
  getLessonFeedback,
  submitLessonFeedback,
} from '@/app/api/feedback'
import { triggerReportProblem } from '@/app/lib/report-trigger'

interface LessonRatingProps {
  lessonId: number
}

const REACTIONS: { id: LessonReaction; emoji: string }[] = [
  { id: 'fire', emoji: '🤩' },
  { id: 'ok', emoji: '🙂' },
  { id: 'boring', emoji: '😴' },
  { id: 'hard', emoji: '🤯' },
  { id: 'broken', emoji: '🐛' },
]

export function LessonRating({ lessonId }: LessonRatingProps) {
  const t = useTranslations('feedback.lessonRating')
  const rootRef = useRef<HTMLDivElement>(null)

  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [pendingReaction, setPendingReaction] = useState<LessonReaction | null>(null)
  const [comment, setComment] = useState('')
  const [showFollowUp, setShowFollowUp] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [thanks, setThanks] = useState(false)

  // Smoothly bring the widget into view when it first mounts (after lesson completion)
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    return () => window.cancelAnimationFrame(id)
  }, [])

  useEffect(() => {
    let cancelled = false
    getLessonFeedback(lessonId).then((f) => {
      if (cancelled) return
      if (f) {
        setFeedback(f)
        setComment(f.comment ?? '')
      }
    }).catch(() => {})
    return () => {
      cancelled = true
    }
  }, [lessonId])

  const sendReaction = useCallback(async (
    reaction: LessonReaction,
    withComment?: string | null,
    options?: { celebrate?: boolean },
  ) => {
    setSaving(true)
    setError(null)
    try {
      const saved = await submitLessonFeedback({
        lessonId,
        reaction,
        comment: withComment ?? null,
      })
      setFeedback(saved)
      setComment(saved.comment ?? '')
      setEditing(false)
      if (options?.celebrate !== false) {
        setThanks(true)
        setTimeout(() => setThanks(false), 1600)
      }
    } catch (err) {
      console.error('Failed to save lesson reaction', err)
      setError(t('errors.saveFailed'))
    } finally {
      setSaving(false)
    }
  }, [lessonId, t])

  const handleReactionClick = useCallback((reaction: LessonReaction) => {
    if (saving) return
    if (reaction === 'broken') {
      void sendReaction(reaction)
      triggerReportProblem({
        defaultCategory: 'bug',
        context: { lessonId },
      })
      return
    }
    if (reaction === 'boring' || reaction === 'hard') {
      setPendingReaction(reaction)
      setShowFollowUp(true)
      // Save right away but don't celebrate yet — celebration happens when comment is sent/skipped
      void sendReaction(reaction, null, { celebrate: false })
      return
    }
    setShowFollowUp(false)
    setPendingReaction(null)
    void sendReaction(reaction)
  }, [saving, sendReaction, lessonId])

  const handleSubmitComment = useCallback(() => {
    const reaction = pendingReaction ?? feedback?.reaction
    if (!reaction) return
    void sendReaction(reaction, comment.trim() || null)
    setShowFollowUp(false)
    setPendingReaction(null)
  }, [pendingReaction, feedback?.reaction, comment, sendReaction])

  const handleSkipFollowUp = useCallback(() => {
    setShowFollowUp(false)
    setPendingReaction(null)
    setThanks(true)
    setTimeout(() => setThanks(false), 1600)
  }, [])

  const activeReaction = pendingReaction ?? feedback?.reaction ?? null
  const showPicker = (!feedback || editing) && !thanks
  const showSummary = !!feedback && !editing && !thanks && !showFollowUp

  return (
    <div ref={rootRef} className="flex flex-col items-center text-center py-2 scroll-mt-24">
      <AnimatePresence mode="wait" initial={false}>
        {thanks && (
          <motion.div
            key="thanks"
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="flex items-center gap-2 text-emerald-400"
          >
            <motion.div
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 14, delay: 0.05 }}
            >
              <CheckCircle2 className="w-5 h-5" />
            </motion.div>
            <span className="text-sm font-medium">{t('submitted')}</span>
          </motion.div>
        )}

        {showPicker && (
          <motion.div
            key="picker"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="flex flex-col items-center"
          >
            <p className="text-sm text-slate-300">{t('prompt')}</p>
            <p className="mt-0.5 text-xs text-slate-500">{t('promptHint')}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              {REACTIONS.map(({ id, emoji }) => {
                const active = activeReaction === id
                return (
                  <motion.button
                    key={id}
                    type="button"
                    disabled={saving}
                    onClick={() => handleReactionClick(id)}
                    whileHover={{ scale: 1.12, y: -2 }}
                    whileTap={{ scale: 0.92 }}
                    transition={{ type: 'spring', stiffness: 350, damping: 18 }}
                    className={`flex flex-col items-center gap-1 rounded-lg px-3 py-1.5 disabled:opacity-50 ${
                      active ? 'bg-white/10' : 'hover:bg-white/5'
                    }`}
                  >
                    <span className="text-3xl leading-none">{emoji}</span>
                    <span className="text-[11px] text-slate-400">
                      {t(`reactions.${id}`)}
                    </span>
                  </motion.button>
                )
              })}
            </div>
          </motion.div>
        )}

        {showSummary && (
          <motion.div
            key="summary"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25 }}
            className="flex items-center gap-2 text-sm text-slate-400"
          >
            <span>{t('yourReaction')}:</span>
            <span className="text-xl">
              {REACTIONS.find((r) => r.id === feedback?.reaction)?.emoji ?? ''}
            </span>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="ml-2 text-xs text-slate-500 hover:text-slate-300 underline-offset-2 hover:underline"
            >
              {t('change')}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showFollowUp && !thanks && (pendingReaction === 'boring' || pendingReaction === 'hard') && (
          <motion.div
            key="followup"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="mt-4 w-full max-w-md overflow-hidden"
          >
            <div className="space-y-3 px-1">
              <p className="text-sm text-slate-300">
                {t(`followUp.${pendingReaction}.title`)}
              </p>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={t(`followUp.${pendingReaction}.placeholder`)}
                rows={3}
                autoFocus
                className="w-full resize-y rounded-lg bg-slate-900/40 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:bg-slate-900/70 focus:outline-none transition-colors"
              />
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={handleSkipFollowUp}
                  className="rounded-lg px-3 py-1.5 text-sm text-slate-500 hover:text-slate-300"
                >
                  {t('buttons.skip')}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSubmitComment}
                  className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20 disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t('buttons.send')}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
    </div>
  )
}

export default LessonRating

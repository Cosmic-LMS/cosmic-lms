'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { Loader2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { submitCourseFeedback } from '@/app/api/feedback'

interface CourseFeedbackModalProps {
  isOpen: boolean
  courseId: number
  courseTitle: string
  onClose: () => void
}

const PROS = [
  'structure_clear',
  'balance_good',
  'tasks_interesting',
  'support_great',
  'career_useful',
  'inspired_to_continue',
] as const

const CONS = [
  'more_practice_needed',
  'more_theory_needed',
  'too_hard',
  'too_easy',
  'structure_confusing',
  'tasks_boring',
] as const

// "Do you know what to study next?" — single choice, stored as a `next:<key>` tag.
const NEXT_STEPS = ['clear', 'unsure', 'lost'] as const

type Pro = (typeof PROS)[number]
type Con = (typeof CONS)[number]
type NextStep = (typeof NEXT_STEPS)[number]

export function CourseFeedbackModal({ isOpen, courseId, courseTitle, onClose }: CourseFeedbackModalProps) {
  const t = useTranslations('feedback.courseFeedback')

  const [nps, setNps] = useState<number | null>(null)
  const [pros, setPros] = useState<Set<Pro>>(new Set())
  const [cons, setCons] = useState<Set<Con>>(new Set())
  const [nextStep, setNextStep] = useState<NextStep | null>(null)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!isOpen) return
    setNps(null)
    setPros(new Set())
    setCons(new Set())
    setNextStep(null)
    setComment('')
    setSubmitting(false)
    setSuccess(false)
    setError(null)
  }, [isOpen])

  const togglePro = useCallback((tag: Pro) => {
    setPros((prev) => {
      const next = new Set(prev)
      if (next.has(tag)) next.delete(tag)
      else next.add(tag)
      return next
    })
  }, [])

  const toggleCon = useCallback((tag: Con) => {
    setCons((prev) => {
      const next = new Set(prev)
      if (next.has(tag)) next.delete(tag)
      else next.add(tag)
      return next
    })
  }, [])

  const handleSubmit = useCallback(async () => {
    if (nps === null) return
    setSubmitting(true)
    setError(null)
    try {
      const tags = [
        ...Array.from(pros).map((p) => `pro:${p}`),
        ...Array.from(cons).map((c) => `con:${c}`),
        ...(nextStep ? [`next:${nextStep}`] : []),
      ]
      await submitCourseFeedback({
        courseId,
        nps,
        tags,
        comment: comment.trim() || null,
      })
      setSuccess(true)
      setTimeout(onClose, 1400)
    } catch (err) {
      console.error('Failed to submit course feedback', err)
      setError(t('errors.saveFailed'))
    } finally {
      setSubmitting(false)
    }
  }, [nps, courseId, pros, cons, nextStep, comment, t, onClose])

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            key="panel"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="relative my-8 w-full max-w-lg rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 top-3 p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800/60"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>

            {success ? (
              <div className="py-12 text-center text-slate-100">
                <p className="text-lg font-medium">{t('submitted')}</p>
              </div>
            ) : (
              <>
                <h2 className="pr-8 text-lg font-semibold text-white">
                  {t('title', { title: courseTitle })}
                </h2>
                <p className="mt-1 text-sm text-slate-400">{t('subtitle')}</p>

                <div className="mt-5">
                  <p className="text-sm font-medium text-slate-200">{t('npsQuestion')}</p>
                  <div className="mt-3 grid grid-cols-10 gap-1.5">
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setNps(n)}
                        className={`flex h-9 items-center justify-center rounded-md border text-sm font-medium transition-colors ${
                          nps === n
                            ? 'border-cosmic-accent bg-cosmic-accent/20 text-white'
                            : 'border-white/10 bg-slate-900/40 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                    <span>{t('npsLow')}</span>
                    <span>{t('npsHigh')}</span>
                  </div>
                </div>

                <div className="mt-5">
                  <p className="text-sm font-medium text-slate-200">{t('prosQuestion')}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{t('prosHint')}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {PROS.map((tag) => {
                      const active = pros.has(tag)
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => togglePro(tag)}
                          className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                            active
                              ? 'border-emerald-400/60 bg-emerald-400/15 text-white'
                              : 'border-white/10 bg-slate-900/40 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          {t(`pros.${tag}`)}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="mt-5">
                  <p className="text-sm font-medium text-slate-200">{t('consQuestion')}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{t('consHint')}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {CONS.map((tag) => {
                      const active = cons.has(tag)
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleCon(tag)}
                          className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                            active
                              ? 'border-amber-400/60 bg-amber-400/15 text-white'
                              : 'border-white/10 bg-slate-900/40 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          {t(`cons.${tag}`)}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="mt-5">
                  <p className="text-sm font-medium text-slate-200">{t('nextQuestion')}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {NEXT_STEPS.map((key) => {
                      const active = nextStep === key
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setNextStep(active ? null : key)}
                          className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                            active
                              ? 'border-cosmic-accent bg-cosmic-accent/20 text-white'
                              : 'border-white/10 bg-slate-900/40 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          {t(`next.${key}`)}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="mt-5">
                  <label className="text-sm font-medium text-slate-200">{t('commentLabel')}</label>
                  <p className="mt-0.5 text-xs text-slate-500">{t('commentPrivacy')}</p>
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={t('commentPlaceholder')}
                    rows={4}
                    className="mt-2 w-full resize-y rounded-lg border border-white/10 bg-slate-900/40 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-white/30 focus:outline-none"
                  />
                </div>

                {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg px-4 py-2 text-sm text-slate-400 hover:text-white"
                  >
                    {t('buttons.later')}
                  </button>
                  <button
                    type="button"
                    disabled={submitting || nps === null}
                    onClick={handleSubmit}
                    className="inline-flex items-center gap-2 rounded-lg bg-cosmic-accent px-4 py-2 text-sm font-medium text-white hover:bg-cosmic-accent/80 disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {t('buttons.submit')}
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}

export default CourseFeedbackModal

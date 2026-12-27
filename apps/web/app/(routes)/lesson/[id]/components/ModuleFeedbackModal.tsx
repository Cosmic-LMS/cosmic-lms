'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { Loader2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { submitModuleFeedback } from '@/app/api/feedback'

interface ModuleFeedbackModalProps {
  isOpen: boolean
  sectionId: number
  sectionTitle: string
  onClose: () => void
}

const TAGS = [
  'too_hard',
  'too_easy',
  'not_enough_practice',
  'not_enough_theory',
  'all_good',
] as const

type Tag = (typeof TAGS)[number]

export function ModuleFeedbackModal({ isOpen, sectionId, sectionTitle, onClose }: ModuleFeedbackModalProps) {
  const t = useTranslations('feedback.moduleFeedback')

  const [nps, setNps] = useState<number | null>(null)
  const [tags, setTags] = useState<Set<Tag>>(new Set())
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!isOpen) return
    setNps(null)
    setTags(new Set())
    setComment('')
    setSubmitting(false)
    setSuccess(false)
    setError(null)
  }, [isOpen])

  const toggleTag = useCallback((tag: Tag) => {
    setTags((prev) => {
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
      await submitModuleFeedback({
        sectionId,
        nps,
        tags: Array.from(tags),
        comment: comment.trim() || null,
      })
      setSuccess(true)
      setTimeout(onClose, 1200)
    } catch (err) {
      console.error('Failed to submit module feedback', err)
      setError(t('errors.saveFailed'))
    } finally {
      setSubmitting(false)
    }
  }, [nps, sectionId, tags, comment, t, onClose])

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
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={onClose}
        >
          <motion.div
            key="panel"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-lg rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)] p-6 shadow-2xl"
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
              {t('title', { title: sectionTitle })}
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
              <p className="text-sm font-medium text-slate-200">{t('tagsQuestion')}</p>
              <p className="mt-0.5 text-xs text-slate-500">{t('tagsHint')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {TAGS.map((tag) => {
                  const active = tags.has(tag)
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                        active
                          ? 'border-cosmic-accent bg-cosmic-accent/20 text-white'
                          : 'border-white/10 bg-slate-900/40 text-slate-300 hover:border-white/30'
                      }`}
                    >
                      {t(`tags.${tag}`)}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="mt-5">
              <label className="text-sm font-medium text-slate-200">{t('commentLabel')}</label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={t('commentPlaceholder')}
                rows={3}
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

export default ModuleFeedbackModal

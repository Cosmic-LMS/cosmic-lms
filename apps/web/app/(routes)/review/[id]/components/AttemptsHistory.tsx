'use client'

import dynamic from 'next/dynamic'
import { useTranslations, useLocale } from 'next-intl'
import { MarkdownText } from '@/app/components/MarkdownText'
import { withSafeMarkdown } from '@/app/lib/safe-markdown'

const MDPreview = dynamic(() => import('@uiw/react-md-editor').then(mod => withSafeMarkdown(mod.default.Markdown)), {
  ssr: false,
  loading: () => <div className="h-16 bg-slate-800/30 rounded animate-pulse" />
})

interface PrecheckTurn {
  content: string
  aiFeedback: string | null
}

interface Attempt {
  id: string
  submittedAt: string
  reviewedAt?: string | null
  score?: number | null
  reviewerComment?: string | null
  content?: string
  aiFeedback?: string | null
  kind?: 'precheck' | 'submission'
  precheckTurns?: PrecheckTurn[] | null
}

interface AttemptsHistoryProps {
  attempts: Attempt[]
}

export function AttemptsHistory({ attempts }: AttemptsHistoryProps) {
  const t = useTranslations('assignments')
  const locale = useLocale()

  const prechecks = (attempts || []).filter(a => a.kind === 'precheck')
  const submissions = (attempts || []).filter(a => a.kind !== 'precheck')

  // The whole pre-check conversation lives in one attempt row's `precheckTurns`.
  // Pre-checks written before that change stored a row per turn (newest first),
  // so rebuild the dialog from those rows instead.
  const turns: PrecheckTurn[] = prechecks[0]?.precheckTurns
    ?? [...prechecks].reverse().map(a => ({ content: a.content ?? '', aiFeedback: a.aiFeedback ?? null }))

  // One entry per submission plus a single entry for the pre-check conversation,
  // newest first — the pre-check is dated by its last turn.
  const entries = [
    ...submissions.map((attempt, i) => ({
      type: 'submission' as const,
      key: attempt.id,
      at: attempt.submittedAt,
      number: submissions.length - i,
      attempt
    })),
    ...(turns.length > 0 && prechecks[0]
      ? [{ type: 'precheck' as const, key: prechecks[0].id, at: prechecks[0].submittedAt, turns }]
      : [])
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

  if (entries.length <= 1) return null

  const formatDate = (value: string) => new Date(value).toLocaleString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short'
  })

  return (
    <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
      <h2 className="text-lg font-semibold text-white mb-4">{t('attemptsHistory')} ({submissions.length})</h2>
      <div className="space-y-4">
        {entries.map((entry) => {
          const isPrecheck = entry.type === 'precheck'
          return (
            <div key={entry.key} className="py-3 border-b border-slate-700/50 last:border-0">
              <div className="flex items-center gap-3 mb-2">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium flex-shrink-0 ${isPrecheck ? 'bg-purple-500/20 text-purple-300' : 'bg-slate-700 text-slate-300'}`}>
                  {isPrecheck ? 'AI' : entry.number}
                </div>
                <div className="flex-1">
                  <div className="text-sm text-slate-300 flex items-center gap-2">
                    {formatDate(entry.at)}
                    {isPrecheck && (
                      <span className="text-xs px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 uppercase tracking-wider">
                        {t('precheckSnapshot')}
                      </span>
                    )}
                  </div>
                  {!isPrecheck && ((entry.attempt.score !== undefined && entry.attempt.score !== null) || entry.attempt.reviewedAt) && (
                    <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                      {entry.attempt.score !== undefined && entry.attempt.score !== null && (
                        <span>{t('grade')}: {entry.attempt.score}%</span>
                      )}
                      {/* Attempts reviewed before the column existed have no date — skip the label then. */}
                      {entry.attempt.reviewedAt && (
                        <span>{t('reviewDate')}: {formatDate(entry.attempt.reviewedAt)}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {isPrecheck && (
                <div className="ml-11 mt-2 space-y-3">
                  {entry.turns.map((turn, i) => (
                    <div key={i} className="space-y-2">
                      {turn.content && (
                        <div className="bg-indigo-600/15 border border-indigo-500/20 rounded-2xl rounded-tl-sm px-4 py-2.5">
                          <p className="text-slate-300 text-sm whitespace-pre-wrap break-words">{turn.content}</p>
                        </div>
                      )}
                      {turn.aiFeedback && (
                        <div className="bg-white/5 border border-white/10 rounded-2xl rounded-tl-sm px-4 py-2.5">
                          <div className="text-slate-300 text-sm prose prose-sm prose-invert max-w-none prose-ul:list-disc prose-ol:list-decimal prose-li:my-0.5 prose-strong:text-white">
                            <MDPreview source={turn.aiFeedback} />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {!isPrecheck && entry.attempt.reviewerComment && (
                <div className="ml-11 mt-2 p-3 bg-[var(--cosmic-bg-card)]/50 rounded-lg">
                  <p className="text-xs uppercase tracking-wider text-slate-500 mb-1">{t('reviewerComment')}</p>
                  <MarkdownText text={entry.attempt.reviewerComment} />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

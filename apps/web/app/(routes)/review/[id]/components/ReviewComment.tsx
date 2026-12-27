'use client'

import { useTranslations } from 'next-intl'
import { MarkdownText } from '@/app/components/MarkdownText'

interface ReviewCommentProps {
  comment: string
}

export function ReviewComment({ comment }: ReviewCommentProps) {
  const t = useTranslations('assignments')

  if (!comment) return null

  return (
    <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
      <h2 className="text-lg font-semibold text-white mb-3">{t('reviewerComment')}</h2>
      <MarkdownText text={comment} />
    </div>
  )
}

'use client'

import { useTranslations } from 'next-intl'

interface TakeAssignmentCardProps {
  submitting: boolean
  onTake: () => void
}

export function TakeAssignmentCard({ submitting, onTake }: TakeAssignmentCardProps) {
  const t = useTranslations('assignments')

  return (
    <div className="bg-indigo-600/20 border border-indigo-500/30 rounded-xl p-6">
      <h2 className="text-lg font-semibold text-white mb-2">{t('takeToWork')}</h2>
      <p className="text-slate-400 text-sm mb-4">
        {t('takeToWorkDescription')}
      </p>
      <button
        onClick={onTake}
        disabled={submitting}
        className="w-full px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-700 text-white font-medium rounded-lg transition-colors"
      >
        {submitting ? t('loading') : t('takeToWork')}
      </button>
    </div>
  )
}

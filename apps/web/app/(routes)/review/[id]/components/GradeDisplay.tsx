'use client'

import { useTranslations } from 'next-intl'
import { CheckCircle, XCircle } from 'lucide-react'

interface GradeDisplayProps {
  score: number
  passThreshold: number
  isPassed: boolean
}

export function GradeDisplay({ score, passThreshold, isPassed }: GradeDisplayProps) {
  const t = useTranslations('assignments')

  return (
    <div className={`rounded-xl p-6 border ${
      isPassed
        ? 'bg-emerald-500/10 border-emerald-500/30'
        : 'bg-red-500/10 border-red-500/30'
    }`}>
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-base font-semibold text-white">{t('finalGrade')}</h2>
        <span className="text-xs text-slate-400">{t('threshold')}: {passThreshold}%</span>
      </div>
      <div className="flex items-center gap-3">
        <span className={`text-4xl font-bold ${isPassed ? 'text-emerald-400' : 'text-red-400'}`}>
          {score}%
        </span>
        {isPassed ? (
          <CheckCircle className="w-8 h-8 text-emerald-400" />
        ) : (
          <XCircle className="w-8 h-8 text-red-400" />
        )}
      </div>
      <p className={`mt-2 text-sm ${isPassed ? 'text-emerald-400' : 'text-red-400'}`}>
        {isPassed ? t('workPassed') : t('workNotPassed')}
      </p>
    </div>
  )
}

'use client'

import { BookOpen, CheckCircle, Clock, TrendingUp, Activity } from 'lucide-react'
import { StudentDetails } from '@/app/api/students'

interface StudentStatsGridProps {
  stats: StudentDetails['stats']
  t: (key: string) => string
}

export function StudentStatsGrid({ stats, t }: StudentStatsGridProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-4">
        <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
          <BookOpen className="w-4 h-4" />
          {t('totalEnrollments')}
        </div>
        <div className="text-2xl font-bold text-white">
          {stats.totalEnrollments}
        </div>
      </div>

      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-4">
        <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
          <Activity className="w-4 h-4" />
          {t('activeEnrollments')}
        </div>
        <div className="text-2xl font-bold text-indigo-400">
          {stats.activeEnrollments}
        </div>
      </div>

      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-4">
        <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
          <CheckCircle className="w-4 h-4" />
          {t('completedCourses')}
        </div>
        <div className="text-2xl font-bold text-green-400">
          {stats.completedCourses}
        </div>
      </div>

      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-4">
        <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
          <TrendingUp className="w-4 h-4" />
          {t('averageProgress')}
        </div>
        <div className="text-2xl font-bold text-white">
          {stats.averageProgress}%
        </div>
      </div>

      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-4">
        <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
          <Clock className="w-4 h-4" />
          {t('lessonsCompleted')}
        </div>
        <div className="text-2xl font-bold text-white">
          {stats.totalLessonsCompleted}
        </div>
      </div>
    </div>
  )
}

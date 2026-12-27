'use client'

import { Trash2 } from 'lucide-react'
import { StudentDetails } from '@/app/api/students'

interface EnrollmentsTabProps {
  enrollments: StudentDetails['enrollments']
  onUnenroll: (enrollmentId: string, courseTitle: string) => void
  t: (key: string, values?: Record<string, string | number>) => string
}

export function EnrollmentsTab({ enrollments, onUnenroll, t }: EnrollmentsTabProps) {
  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      active: 'bg-green-500/20 text-green-400',
      completed: 'bg-blue-500/20 text-blue-400',
      canceled: 'bg-red-500/20 text-red-400',
    }

    const statusLabels: Record<string, string> = {
      active: t('statusActive'),
      completed: t('statusCompleted'),
      canceled: t('statusCanceled'),
    }

    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status] || styles.active}`}>
        {statusLabels[status] || status}
      </span>
    )
  }

  return (
    <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg overflow-hidden">
      {enrollments.length === 0 ? (
        <div className="text-center py-12 text-slate-400">
          {t('noEnrollments')}
        </div>
      ) : (
        <div className="divide-y divide-slate-800">
          {enrollments.map((enrollment) => (
            <div
              key={enrollment.id}
              className="p-4 flex items-center justify-between hover:bg-slate-800/30"
            >
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="font-medium text-white">
                    {enrollment.courseTitle}
                  </h3>
                  {getStatusBadge(enrollment.status)}
                </div>
                <div className="text-sm text-slate-400">
                  {t('lessonsCount', { completed: enrollment.completedLessonsCount, total: enrollment.totalLessonsCount })}
                </div>
              </div>

              <div className="flex items-center gap-4">
                {/* Progress bar */}
                <div className="w-32">
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-slate-400">{t('progress')}</span>
                    <span className="text-white">{enrollment.progress}%</span>
                  </div>
                  <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 rounded-full transition-all"
                      style={{ width: `${enrollment.progress}%` }}
                    />
                  </div>
                </div>

                {/* Unenroll button */}
                <button
                  onClick={() => onUnenroll(enrollment.id, enrollment.courseTitle)}
                  className="p-2 text-slate-400 hover:text-red-400 transition-colors"
                  title={t('unenroll')}
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

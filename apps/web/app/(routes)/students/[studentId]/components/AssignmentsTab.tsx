'use client'

import { ClipboardCheck, Clock, RotateCcw, CheckCircle2, XCircle, Eye } from 'lucide-react'
import { StudentAssignment, AssignmentStatus } from '@/app/api/students'

interface AssignmentsTabProps {
  assignments: StudentAssignment[]
  locale: string
  t: (key: string, values?: Record<string, string | number>) => string
}

const statusConfig: Record<AssignmentStatus, { icon: typeof Clock; style: string; key: string }> = {
  waiting: { icon: Clock, style: 'bg-yellow-500/20 text-yellow-400', key: 'assignmentWaiting' },
  on_review: { icon: Eye, style: 'bg-blue-500/20 text-blue-400', key: 'assignmentOnReview' },
  rework: { icon: RotateCcw, style: 'bg-orange-500/20 text-orange-400', key: 'assignmentRework' },
  passed: { icon: CheckCircle2, style: 'bg-green-500/20 text-green-400', key: 'assignmentPassed' },
  failed: { icon: XCircle, style: 'bg-red-500/20 text-red-400', key: 'assignmentFailed' },
}

export function AssignmentsTab({ assignments, locale, t }: AssignmentsTabProps) {
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
  }

  const getScoreColor = (score: number | null, threshold: number) => {
    if (score === null) return 'text-slate-400'
    if (score >= threshold) return 'text-green-400'
    if (score >= threshold * 0.7) return 'text-yellow-400'
    return 'text-red-400'
  }

  return (
    <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg overflow-hidden">
      {assignments.length === 0 ? (
        <div className="text-center py-12 text-slate-400">
          <ClipboardCheck className="w-12 h-12 mx-auto mb-3 opacity-50" />
          {t('noAssignments')}
        </div>
      ) : (
        <div className="divide-y divide-slate-800">
          {assignments.map((assignment) => {
            const config = statusConfig[assignment.status]
            const StatusIcon = config.icon

            return (
              <div
                key={assignment.id}
                className="p-4 hover:bg-slate-800/30"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="font-medium text-white truncate">
                        {assignment.projectTitle}
                      </h3>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${config.style}`}>
                        <StatusIcon className="w-3 h-3" />
                        {t(config.key)}
                      </span>
                    </div>
                    <div className="text-sm text-slate-500 mb-2">
                      {assignment.courseTitle}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                      <span>{t('assignmentSubmitted')}: {formatDate(assignment.submittedAt)}</span>
                      {assignment.reviewedAt && (
                        <span>{t('assignmentReviewed')}: {formatDate(assignment.reviewedAt)}</span>
                      )}
                      {assignment.reviewerName && (
                        <span>{t('assignmentReviewer')}: {assignment.reviewerName}</span>
                      )}
                      {assignment.attemptsCount > 0 && (
                        <span>{t('assignmentAttempts', { count: assignment.attemptsCount })}</span>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {assignment.score !== null ? (
                      <div>
                        <span className={`text-lg font-semibold ${getScoreColor(assignment.score, assignment.projectPassThreshold)}`}>
                          {assignment.score}
                        </span>
                        <span className="text-slate-500 text-sm"> / 100</span>
                      </div>
                    ) : (
                      <span className="text-slate-500 text-sm">—</span>
                    )}
                    <div className="text-xs text-slate-500 mt-0.5">
                      {t('assignmentPassThreshold')}: {assignment.projectPassThreshold}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

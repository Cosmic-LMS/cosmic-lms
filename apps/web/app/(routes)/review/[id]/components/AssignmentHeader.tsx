'use client'

import { useTranslations } from 'next-intl'
import { Trash2 } from 'lucide-react'
import { Assignment } from '@/app/types'
import { getStatusColor } from '@/app/api/assignments'

interface AssignmentHeaderProps {
  assignment: Assignment
  isAdmin: boolean
  submitting: boolean
  onDelete: () => void
}

export function AssignmentHeader({ assignment, isAdmin, submitting, onDelete }: AssignmentHeaderProps) {
  const t = useTranslations('assignments')
  const tCommon = useTranslations('common')

  return (
    <div className="flex items-start justify-between gap-4 mb-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold text-white">{assignment.projectTitle}</h1>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-full border whitespace-nowrap ${getStatusColor(assignment.status)}`}>
            {tCommon(`assignmentStatus.${assignment.status}`)}
          </span>
        </div>
        <p className="text-slate-400 mt-1">{assignment.courseTitle}</p>
      </div>
      {isAdmin && (
        <button
          onClick={onDelete}
          disabled={submitting}
          className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors disabled:opacity-50 flex-shrink-0"
          title={t('deleteAssignment')}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </div>
  )
}

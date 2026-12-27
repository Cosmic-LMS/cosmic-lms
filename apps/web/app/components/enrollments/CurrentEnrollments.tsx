'use client'

import { useState } from 'react'
import { Trash2, CheckCircle } from 'lucide-react'
import { StudentEnrollment } from '@/app/api/enrollments'
import { useTranslations } from 'next-intl'

interface CurrentEnrollmentsProps {
  enrollments: StudentEnrollment[]
  onDelete: (enrollmentId: string) => Promise<void>
}

export function CurrentEnrollments({ enrollments, onDelete }: CurrentEnrollmentsProps) {
  const t = useTranslations('enrollments')
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const handleDelete = async (enrollment: StudentEnrollment) => {
    if (!confirm(t('confirmDelete', { course: enrollment.courseTitle }))) {
      return
    }

    setDeletingId(enrollment.id)
    try {
      await onDelete(enrollment.id)
    } catch (error) {
      console.error('Error deleting enrollment:', error)
      alert(t('errorLoading'))
    } finally {
      setDeletingId(null)
    }
  }

  if (enrollments.length === 0) {
    return (
      <div className="text-center py-8 text-slate-400 text-sm">
        {t('noEnrollments')}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {enrollments.map((enrollment) => (
        <div
          key={enrollment.id}
          className="flex items-center justify-between p-3 bg-slate-800/50 border border-slate-700/50 rounded-lg"
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <div className="text-sm font-medium text-white">
                {enrollment.courseTitle}
              </div>
              {enrollment.progress === 100 && (
                <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
              )}
            </div>
            <div className="flex items-center gap-3 mt-1">
              <div className="text-xs text-slate-400">
                {t('progress')}: {enrollment.progress}%
              </div>
              <div className="flex-1 bg-slate-700 rounded-full h-1.5 max-w-[200px]">
                <div
                  className="bg-indigo-600 h-1.5 rounded-full transition-all"
                  style={{ width: `${enrollment.progress}%` }}
                />
              </div>
            </div>
          </div>
          <button
            onClick={() => handleDelete(enrollment)}
            disabled={deletingId === enrollment.id}
            className="ml-3 p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title={t('delete')}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  )
}

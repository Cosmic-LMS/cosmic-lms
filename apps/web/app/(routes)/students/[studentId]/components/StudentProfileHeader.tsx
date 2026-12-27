'use client'

import { Mail, Calendar } from 'lucide-react'
import { StudentDetails } from '@/app/api/students'

interface StudentProfileHeaderProps {
  student: StudentDetails
  t: (key: string, values?: Record<string, string | number>) => string
}

export function StudentProfileHeader({ student, t }: StudentProfileHeaderProps) {
  const getStudentName = () => {
    if (student.firstName || student.lastName) {
      return [student.firstName, student.lastName].filter(Boolean).join(' ')
    }
    return student.email.split('@')[0]
  }

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-'
    return new Date(dateStr).toLocaleDateString()
  }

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

  const studentName = getStudentName()

  return (
    <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6 mb-6">
      <div className="flex items-start gap-6">
        {/* Avatar */}
        <div className="w-20 h-20 bg-slate-700 rounded-full flex items-center justify-center text-2xl font-bold text-white">
          {student.avatarUrl ? (
            <img
              src={student.avatarUrl}
              alt={studentName}
              className="w-full h-full rounded-full object-cover"
            />
          ) : (
            studentName?.[0]?.toUpperCase() || '?'
          )}
        </div>

        {/* Info */}
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-2xl font-bold text-white">{studentName}</h1>
            {getStatusBadge(student.status)}
          </div>

          <div className="flex items-center gap-4 text-slate-400 text-sm">
            <div className="flex items-center gap-1">
              <Mail className="w-4 h-4" />
              {student.email}
            </div>
            <div className="flex items-center gap-1">
              <Calendar className="w-4 h-4" />
              {t('memberSince')}: {formatDate(student.createdAt)}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

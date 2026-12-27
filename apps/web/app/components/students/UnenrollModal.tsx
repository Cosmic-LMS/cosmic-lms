'use client'

import { useState, useEffect, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { X, UserMinus, Loader2, Trash2 } from 'lucide-react'
import {
  getStudentEnrollments,
  deleteEnrollment,
  StudentEnrollment
} from '@/app/api/enrollments'

interface Student {
  id: string
  email: string
  firstName?: string | null
  lastName?: string | null
}

interface EnrollmentWithStudent extends StudentEnrollment {
  studentId: string
  studentName: string
}

interface UnenrollModalProps {
  isOpen: boolean
  onClose: () => void
  students: Student[]
  onSuccess?: () => void
}

export function UnenrollModal({
  isOpen,
  onClose,
  students,
  onSuccess
}: UnenrollModalProps) {
  const t = useTranslations('students')

  const [enrollments, setEnrollments] = useState<EnrollmentWithStudent[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deletedCount, setDeletedCount] = useState(0)

  const getStudentName = (student: Student): string => {
    if (student.firstName || student.lastName) {
      return [student.firstName, student.lastName].filter(Boolean).join(' ')
    }
    return student.email.split('@')[0] || student.email
  }

  const loadEnrollments = useCallback(async () => {
    setIsLoading(true)
    try {
      const allEnrollments: EnrollmentWithStudent[] = []

      for (const student of students) {
        const studentEnrollments = await getStudentEnrollments(student.id)
        const studentName = getStudentName(student)

        for (const enrollment of studentEnrollments) {
          // Only show active enrollments (not completed or canceled)
          if (enrollment.status === 'active') {
            allEnrollments.push({
              ...enrollment,
              studentId: student.id,
              studentName,
            })
          }
        }
      }

      setEnrollments(allEnrollments)
    } catch (error) {
      console.error('Error loading enrollments:', error)
    } finally {
      setIsLoading(false)
    }
  }, [students])

  // Load enrollments when modal opens
  useEffect(() => {
    if (isOpen && students.length > 0) {
      loadEnrollments()
      setSelectedIds(new Set())
      setDeletedCount(0)
    }
  }, [isOpen, students, loadEnrollments])

  const handleToggle = (enrollmentId: string) => {
    setSelectedIds(prev => {
      const newSet = new Set(prev)
      if (newSet.has(enrollmentId)) {
        newSet.delete(enrollmentId)
      } else {
        newSet.add(enrollmentId)
      }
      return newSet
    })
  }

  const handleSelectAll = () => {
    if (selectedIds.size === enrollments.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(enrollments.map(e => e.id)))
    }
  }

  const handleUnenroll = async () => {
    if (selectedIds.size === 0) return

    const confirmed = confirm(t('unenroll.confirmBulk', { count: selectedIds.size }))
    if (!confirmed) return

    setIsDeleting(true)
    let deleted = 0

    try {
      for (const enrollmentId of selectedIds) {
        await deleteEnrollment(enrollmentId)
        deleted++
      }

      setDeletedCount(deleted)
      onSuccess?.()

      // Auto-close after success
      setTimeout(() => {
        onClose()
      }, 1500)
    } catch (error) {
      console.error('Error deleting enrollments:', error)
      alert(t('unenroll.error'))
    } finally {
      setIsDeleting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-[var(--cosmic-bg-card)] border border-slate-700 rounded-xl w-full max-w-2xl max-h-[85vh] overflow-hidden shadow-2xl mx-4">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-red-600 rounded-lg flex items-center justify-center">
              <UserMinus className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                {t('bulk.unenroll')}
              </h2>
              <p className="text-sm text-slate-400">
                {t('modal.studentsSelected', { count: students.length })}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto max-h-[400px]">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" />
            </div>
          ) : enrollments.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              {t('unenroll.noEnrollments')}
            </div>
          ) : (
            <>
              {/* Select all */}
              <div className="flex items-center gap-3 mb-4 pb-3 border-b border-slate-700">
                <input
                  type="checkbox"
                  checked={selectedIds.size === enrollments.length && enrollments.length > 0}
                  onChange={handleSelectAll}
                  className="w-4 h-4 text-red-600 bg-slate-700 border-slate-600 rounded focus:ring-red-500"
                />
                <span className="text-sm text-slate-400">
                  {t('unenroll.selectAll')}
                </span>
              </div>

              {/* Enrollments list */}
              <div className="space-y-2">
                {enrollments.map((enrollment) => (
                  <label
                    key={enrollment.id}
                    className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-all ${
                      selectedIds.has(enrollment.id)
                        ? 'bg-red-600/20 border border-red-500/30'
                        : 'bg-slate-800/50 border border-slate-700/50 hover:bg-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(enrollment.id)}
                      onChange={() => handleToggle(enrollment.id)}
                      className="w-4 h-4 text-red-600 bg-slate-700 border-slate-600 rounded focus:ring-red-500"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-white">
                        {enrollment.courseTitle}
                      </div>
                      {students.length > 1 && (
                        <div className="text-xs text-slate-400">
                          {enrollment.studentName}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-16 bg-slate-700 rounded-full h-1.5">
                        <div
                          className="bg-indigo-600 h-1.5 rounded-full"
                          style={{ width: `${enrollment.progress}%` }}
                        />
                      </div>
                      <span className="text-xs text-slate-400 w-8">
                        {enrollment.progress}%
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Result message */}
        {deletedCount > 0 && (
          <div className="px-4 py-3 bg-green-900/30 border-t border-green-800/50">
            <p className="text-green-400 text-sm text-center">
              {t('unenroll.success', { count: deletedCount })}
            </p>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-slate-700 bg-slate-800/50">
          <span className="text-sm text-slate-400">
            {t('unenroll.selected', { count: selectedIds.size })}
          </span>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
            >
              {t('modal.cancel')}
            </button>
            <button
              onClick={handleUnenroll}
              disabled={selectedIds.size === 0 || isDeleting}
              className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
              <Trash2 className="w-4 h-4" />
              {t('unenroll.button', { count: selectedIds.size })}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

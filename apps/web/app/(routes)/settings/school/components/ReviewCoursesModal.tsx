'use client'

import React, { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { X, Loader2 } from 'lucide-react'
import { updateStaffReviewCourses, StaffMember } from '@/app/api/settings'
import { getCourses } from '@/app/api/editor'
import { CourseSelector } from '@/app/components/enrollments/CourseSelector'

interface ReviewCoursesModalProps {
  isOpen: boolean
  onClose: () => void
  member: StaffMember
  onUpdated: (member: StaffMember) => void
}

export function ReviewCoursesModal({ isOpen, onClose, member, onUpdated }: ReviewCoursesModalProps) {
  const t = useTranslations('settings')

  const [courses, setCourses] = useState<{ id: number; title: string }[]>([])
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return

    setSelectedIds(member.reviewCourseIds ?? [])
    setError(null)
    setIsLoading(true)

    getCourses()
      .then(data => setCourses(data.map(c => ({ id: c.id, title: c.title }))))
      .catch(() => setError('Failed to load courses'))
      .finally(() => setIsLoading(false))
  }, [isOpen, member])

  const handleToggleCourse = (courseId: number) => {
    setSelectedIds(prev =>
      prev.includes(courseId)
        ? prev.filter(id => id !== courseId)
        : [...prev, courseId]
    )
  }

  const handleSave = async () => {
    setIsSaving(true)
    setError(null)
    try {
      const result = await updateStaffReviewCourses(member.id, selectedIds)
      onUpdated({ ...member, reviewCourseIds: result.reviewCourseIds })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setIsSaving(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative bg-slate-900 border border-slate-700 rounded-2xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-800">
          <div>
            <h3 className="text-lg font-semibold text-white">
              {t('school.team.reviewCourses.title')}
            </h3>
            <p className="text-sm text-slate-400 mt-1">
              {member.firstName || member.email}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-800 transition-colors">
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <p className="text-sm text-slate-400">
            {t('school.team.reviewCourses.hint')}
          </p>

          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 text-sm">
              {error}
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
            </div>
          ) : (
            <CourseSelector
              courses={courses}
              selectedCourseIds={selectedIds}
              onToggleCourse={handleToggleCourse}
            />
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-slate-800">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
          >
            {t('school.team.reviewCourses.cancel')}
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 disabled:opacity-50 transition-colors"
          >
            {isSaving ? t('school.team.reviewCourses.saving') : t('school.team.reviewCourses.save')}
          </button>
        </div>
      </div>
    </div>
  )
}

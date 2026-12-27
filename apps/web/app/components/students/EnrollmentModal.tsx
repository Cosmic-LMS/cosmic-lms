'use client'

import { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { X, BookOpen, Search, Loader2 } from 'lucide-react'
import { CourseSelector } from '@/app/components/enrollments/CourseSelector'
import {
  createEnrollments,
} from '@/app/api/enrollments'

interface Course {
  id: number
  title: string
  description?: string
  profession?: {
    title: string
  }
}

interface Student {
  id: string
  email: string
  firstName?: string | null
  lastName?: string | null
}

interface EnrollmentModalProps {
  isOpen: boolean
  onClose: () => void
  students: Student[]
  onSuccess?: () => void
}

export function EnrollmentModal({
  isOpen,
  onClose,
  students,
  onSuccess
}: EnrollmentModalProps) {
  const t = useTranslations('students')
  const tEnroll = useTranslations('enrollments')

  const [courses, setCourses] = useState<Course[]>([])
  const [selectedCourseIds, setSelectedCourseIds] = useState<number[]>([])
  const [isLoadingCourses, setIsLoadingCourses] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [result, setResult] = useState<{ created: number; skipped: number } | null>(null)

  // Load courses when modal opens
  useEffect(() => {
    if (isOpen) {
      loadCourses()
      setSelectedCourseIds([])
      setSearchQuery('')
      setResult(null)
    }
  }, [isOpen])

  const loadCourses = async () => {
    setIsLoadingCourses(true)
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'}/curriculum/courses`,
        {
          credentials: 'include',
          cache: 'no-store',
        }
      )
      if (response.ok) {
        const data = await response.json()
        setCourses(data.courses || [])
      }
    } catch (error) {
      console.error('Error loading courses:', error)
    } finally {
      setIsLoadingCourses(false)
    }
  }

  const handleToggleCourse = (courseId: number) => {
    setSelectedCourseIds(prev =>
      prev.includes(courseId)
        ? prev.filter(id => id !== courseId)
        : [...prev, courseId]
    )
  }

  const handleEnroll = async () => {
    if (selectedCourseIds.length === 0 || students.length === 0) return

    setIsCreating(true)
    setResult(null)

    try {
      let totalCreated = 0
      let totalSkipped = 0

      // Enroll each student
      for (const student of students) {
        const res = await createEnrollments(student.id, selectedCourseIds)
        totalCreated += res.created
        totalSkipped += res.skipped
      }

      setResult({ created: totalCreated, skipped: totalSkipped })

      if (totalCreated > 0) {
        onSuccess?.()
      }

      // Auto-close after success
      setTimeout(() => {
        onClose()
      }, 2000)
    } catch (error) {
      console.error('Error creating enrollments:', error)
      alert(tEnroll('errorLoading'))
    } finally {
      setIsCreating(false)
    }
  }

  const getStudentName = (student: Student) => {
    if (student.firstName || student.lastName) {
      return [student.firstName, student.lastName].filter(Boolean).join(' ')
    }
    return student.email.split('@')[0]
  }

  // Filter courses by search query
  const filteredCourses = courses.filter(course =>
    course.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    course.profession?.title.toLowerCase().includes(searchQuery.toLowerCase())
  )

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
            <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                {t('bulk.enroll')}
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

        {/* Selected students preview */}
        {students.length > 0 && students.length <= 5 && (
          <div className="px-4 py-3 bg-slate-800/50 border-b border-slate-700">
            <div className="flex flex-wrap gap-2">
              {students.map(student => (
                <span
                  key={student.id}
                  className="px-2 py-1 bg-slate-700 rounded text-sm text-slate-300"
                >
                  {getStudentName(student)}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Search */}
        <div className="p-4 border-b border-slate-700">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('modal.searchCourses')}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-10 pr-4 py-2 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm"
            />
          </div>
        </div>

        {/* Course list */}
        <div className="p-4 overflow-y-auto max-h-[400px]">
          {isLoadingCourses ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" />
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              {searchQuery ? t('modal.noCoursesFound') : tEnroll('noCoursesAvailable')}
            </div>
          ) : (
            <CourseSelector
              courses={filteredCourses}
              selectedCourseIds={selectedCourseIds}
              onToggleCourse={handleToggleCourse}
            />
          )}
        </div>

        {/* Result message */}
        {result && (
          <div className="px-4 py-3 bg-green-900/30 border-t border-green-800/50">
            <p className="text-green-400 text-sm text-center">
              {result.created > 0
                ? tEnroll('successCreated', { count: result.created })
                : tEnroll('successSkipped', { count: result.skipped })}
            </p>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-slate-700 bg-slate-800/50">
          <span className="text-sm text-slate-400">
            {t('modal.coursesSelected', { count: selectedCourseIds.length })}
          </span>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
            >
              {t('modal.cancel')}
            </button>
            <button
              onClick={handleEnroll}
              disabled={selectedCourseIds.length === 0 || isCreating}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isCreating && <Loader2 className="w-4 h-4 animate-spin" />}
              {isCreating
                ? tEnroll('enrolling')
                : tEnroll('enrollButtonCount', { count: selectedCourseIds.length || 0 })}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

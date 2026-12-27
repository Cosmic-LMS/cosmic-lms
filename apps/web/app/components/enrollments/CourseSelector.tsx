'use client'

import { useTranslations } from 'next-intl'

interface Course {
  id: number
  title: string
  description?: string
  profession?: {
    title: string
  }
}

interface CourseSelectorProps {
  courses: Course[]
  selectedCourseIds: number[]
  onToggleCourse: (courseId: number) => void
}

export function CourseSelector({
  courses,
  selectedCourseIds,
  onToggleCourse
}: CourseSelectorProps) {
  const t = useTranslations('enrollments')

  if (courses.length === 0) {
    return (
      <div className="text-center py-8 text-slate-400 text-sm">
        {t('noCoursesAvailable')}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {courses.map((course) => {
        const isSelected = selectedCourseIds.includes(course.id)

        return (
          <label
            key={course.id}
            className={`flex items-start gap-3 p-3 rounded-lg cursor-pointer transition-all ${
              isSelected
                ? 'bg-indigo-600/20 border border-indigo-500/30'
                : 'bg-slate-800/50 border border-slate-700/50 hover:bg-slate-800 hover:border-slate-600'
            }`}
          >
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => onToggleCourse(course.id)}
              className="mt-1 w-4 h-4 text-indigo-600 bg-slate-700 border-slate-600 rounded focus:ring-indigo-500 focus:ring-2"
            />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-white">
                {course.title}
              </div>
              {course.description && (
                <div className="text-xs text-slate-400 mt-1 line-clamp-2">
                  {course.description}
                </div>
              )}
              {course.profession && (
                <div className="text-xs text-slate-500 mt-1">
                  {course.profession.title}
                </div>
              )}
            </div>
          </label>
        )
      })}
    </div>
  )
}

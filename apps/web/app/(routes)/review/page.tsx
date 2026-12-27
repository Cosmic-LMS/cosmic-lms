'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { useFeatureFlag, FEATURE_FLAG_KEYS } from '@/app/contexts/FeatureFlagsContext'
import Loader from '@/app/components/Loader'
import { Assignment, AssignmentStatus, ViewState } from '@/app/types'
import { getReviewerAssignments, getReviewerCourses, PaginationInfo, CourseOption } from '@/app/api/assignments'
import { FileText, Clock, User, AlertCircle, Filter, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react'

type SortField = 'student' | 'project' | 'course' | 'reviewer' | 'status' | 'date'
type SortDirection = 'asc' | 'desc'

const STATUS_FILTER_KEYS: (AssignmentStatus | 'all')[] = ['all', 'waiting', 'on_review', 'rework', 'passed', 'failed']
const LIMIT_OPTIONS = [10, 20, 50, 100] as const

const STATUS_DOT_COLORS: Record<string, string> = {
  waiting: 'bg-amber-400',
  on_review: 'bg-blue-400',
  rework: 'bg-orange-400',
  passed: 'bg-emerald-400',
  failed: 'bg-red-400',
}

function getStatusDotColor(status: string): string {
  return STATUS_DOT_COLORS[status] || 'bg-slate-400'
}

export default function ReviewPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const t = useTranslations('assignments')
  const tCommon = useTranslations('common')
  const locale = useLocale()
  const { userDetails, handleLogout, isLoading, canRender } = useProtectedPage()
  const { navigate } = useViewNavigation()
  const isHomeworkEnabled = useFeatureFlag(FEATURE_FLAG_KEYS.HOMEWORK)

  // Parse initial values from URL parameters
  const getInitialStatus = (): AssignmentStatus | 'all' => {
    const status = searchParams.get('status')
    if (status && STATUS_FILTER_KEYS.includes(status as AssignmentStatus | 'all')) {
      return status as AssignmentStatus | 'all'
    }
    return 'waiting'
  }

  const getInitialSort = (): SortField => {
    const sort = searchParams.get('sort')
    if (sort && ['student', 'project', 'course', 'reviewer', 'status', 'date'].includes(sort)) {
      return sort as SortField
    }
    return 'date'
  }

  const getInitialDirection = (): SortDirection => {
    const dir = searchParams.get('dir')
    if (dir === 'asc' || dir === 'desc') {
      return dir
    }
    return 'desc'
  }

  const getInitialPage = (): number => {
    const pageParam = searchParams.get('page')
    const parsed = parseInt(pageParam || '1', 10)
    return parsed > 0 ? parsed : 1
  }

  const getInitialLimit = (): number => {
    const limitParam = searchParams.get('limit')
    const parsed = parseInt(limitParam || '20', 10)
    return LIMIT_OPTIONS.includes(parsed as typeof LIMIT_OPTIONS[number]) ? parsed : 20
  }

  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<AssignmentStatus | 'all'>(getInitialStatus)
  const [sortField, setSortField] = useState<SortField>(getInitialSort)
  const [sortDirection, setSortDirection] = useState<SortDirection>(getInitialDirection)
  const [page, setPage] = useState(getInitialPage)
  const [limit, setLimit] = useState(getInitialLimit)
  const [pagination, setPagination] = useState<PaginationInfo>({ page: 1, limit: 20, total: 0, totalPages: 0 })
  const [courses, setCourses] = useState<CourseOption[]>([])
  const [courseFilter, setCourseFilter] = useState<number | undefined>(() => {
    const courseParam = searchParams.get('courseId')
    return courseParam ? parseInt(courseParam, 10) : undefined
  })

  // Resizable columns
  // Студент / Проект / Курс / Ревьюер / Статус / Дата
  const [colWidths, setColWidths] = useState([18, 14, 24, 14, 16, 14])
  const resizeRef = useRef<{ colIndex: number; startX: number; startWidths: number[]; tableWidth: number } | null>(null)
  const tableRef = useRef<HTMLDivElement>(null)

  const onResizeMove = useCallback((e: MouseEvent) => {
    const ref = resizeRef.current
    if (!ref) return
    const delta = ((e.clientX - ref.startX) / ref.tableWidth) * 100
    const newWidths = [...ref.startWidths]
    const newLeft = (ref.startWidths[ref.colIndex] ?? 0) + delta
    const newRight = (ref.startWidths[ref.colIndex + 1] ?? 0) - delta
    if (newLeft >= 8 && newRight >= 8) {
      newWidths[ref.colIndex] = newLeft
      newWidths[ref.colIndex + 1] = newRight
      setColWidths(newWidths)
    }
  }, [])

  const onResizeEnd = useCallback(() => {
    resizeRef.current = null
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
    document.removeEventListener('mousemove', onResizeMove)
    document.removeEventListener('mouseup', onResizeEnd)
  }, [onResizeMove])

  const onResizeStart = useCallback((colIndex: number, e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const tableWidth = tableRef.current?.offsetWidth || 1
    resizeRef.current = { colIndex, startX: e.clientX, startWidths: [...colWidths], tableWidth }
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    document.addEventListener('mousemove', onResizeMove)
    document.addEventListener('mouseup', onResizeEnd)
  }, [colWidths, onResizeMove, onResizeEnd])

  const gridTemplate = colWidths.map(w => `${w}fr`).join(' ')

  // Update URL with current filter state
  const updateURL = useCallback((params: {
    status?: AssignmentStatus | 'all'
    sort?: SortField
    dir?: SortDirection
    page?: number
    limit?: number
    courseId?: number | null
  }) => {
    const newParams = new URLSearchParams(searchParams.toString())

    if (params.status !== undefined) {
      if (params.status === 'waiting') {
        newParams.delete('status')
      } else {
        newParams.set('status', params.status)
      }
    }

    if (params.sort !== undefined) {
      if (params.sort === 'date') {
        newParams.delete('sort')
      } else {
        newParams.set('sort', params.sort)
      }
    }

    if (params.dir !== undefined) {
      if (params.dir === 'desc') {
        newParams.delete('dir')
      } else {
        newParams.set('dir', params.dir)
      }
    }

    if (params.page !== undefined) {
      if (params.page === 1) {
        newParams.delete('page')
      } else {
        newParams.set('page', params.page.toString())
      }
    }

    if (params.limit !== undefined) {
      if (params.limit === 20) {
        newParams.delete('limit')
      } else {
        newParams.set('limit', params.limit.toString())
      }
    }

    if (params.courseId !== undefined) {
      if (params.courseId === null) {
        newParams.delete('courseId')
      } else {
        newParams.set('courseId', params.courseId.toString())
      }
    }

    const queryString = newParams.toString()
    router.replace(queryString ? `?${queryString}` : '/review', { scroll: false })
  }, [searchParams, router])

  // Redirect if homework module is disabled
  useEffect(() => {
    if (!isHomeworkEnabled) {
      router.push('/dashboard')
    }
  }, [isHomeworkEnabled, router])

  // Load courses for filter dropdown
  useEffect(() => {
    if (userDetails && isHomeworkEnabled) {
      getReviewerCourses().then(setCourses).catch(console.error)
    }
  }, [userDetails, isHomeworkEnabled])

  useEffect(() => {
    if (userDetails && isHomeworkEnabled) {
      // Check if user has reviewer permissions
      if (!userDetails.roles.includes('teacher') && !userDetails.roles.includes('admin')) {
        router.push('/dashboard')
        return
      }
      loadAssignments()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userDetails, statusFilter, courseFilter, isHomeworkEnabled, page, limit])

  const loadAssignments = async () => {
    try {
      setLoading(true)
      setError(null)
      const status = statusFilter === 'all' ? undefined : statusFilter
      const response = await getReviewerAssignments(status, page, limit, courseFilter)
      setAssignments(response.assignments)
      setPagination(response.pagination)
    } catch (err) {
      setError(t('reviewPage.errorLoading'))
      console.error('Error loading assignments:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleStatusFilterChange = (newFilter: AssignmentStatus | 'all') => {
    setStatusFilter(newFilter)
    setPage(1)
    setPagination({ page: 1, limit, total: 0, totalPages: 0 })
    updateURL({ status: newFilter, page: 1 })
  }

  const handleCourseFilterChange = (newCourseId: number | undefined) => {
    setCourseFilter(newCourseId)
    setPage(1)
    setPagination({ page: 1, limit, total: 0, totalPages: 0 })
    updateURL({ courseId: newCourseId ?? null, page: 1 })
  }

  const handleLimitChange = (newLimit: number) => {
    setLimit(newLimit)
    setPage(1) // Reset to first page when limit changes
    updateURL({ limit: newLimit, page: 1 })
  }

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      const newDirection = sortDirection === 'asc' ? 'desc' : 'asc'
      setSortDirection(newDirection)
      updateURL({ dir: newDirection })
    } else {
      setSortField(field)
      setSortDirection('asc')
      updateURL({ sort: field, dir: 'asc' })
    }
  }

  const getSortedAssignments = () => {
    return [...assignments].sort((a, b) => {
      let comparison = 0

      switch (sortField) {
        case 'student':
          comparison = (a.studentName || '').localeCompare(b.studentName || '')
          break
        case 'project':
          comparison = (a.projectTitle || '').localeCompare(b.projectTitle || '')
          break
        case 'course':
          comparison = (a.courseTitle || '').localeCompare(b.courseTitle || '')
          break
        case 'reviewer':
          comparison = (a.reviewerName || '').localeCompare(b.reviewerName || '')
          break
        case 'status':
          comparison = (a.status || '').localeCompare(b.status || '')
          break
        case 'date':
          const dateA = new Date(a.lastAttemptAt || a.submittedAt).getTime()
          const dateB = new Date(b.lastAttemptAt || b.submittedAt).getTime()
          comparison = dateA - dateB
          break
      }

      return sortDirection === 'asc' ? comparison : -comparison
    })
  }

  const COLUMN_FIELDS: SortField[] = ['student', 'project', 'course', 'reviewer', 'status', 'date']

  const SortableHeader = ({ field, children, index }: { field: SortField; children: React.ReactNode; index: number }) => (
    <div className="relative flex items-center min-w-0">
      <div
        className="flex items-center gap-1 cursor-pointer hover:text-slate-200 transition-colors select-none truncate"
        onClick={() => handleSort(field)}
      >
        {children}
        {sortField === field && (
          sortDirection === 'asc'
            ? <ChevronUp className="w-3 h-3 flex-shrink-0" />
            : <ChevronDown className="w-3 h-3 flex-shrink-0" />
        )}
      </div>
      {index < COLUMN_FIELDS.length - 1 && (
        <div
          className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-indigo-500/50 transition-colors z-10"
          onMouseDown={(e) => onResizeStart(index, e)}
        />
      )}
    </div>
  )

  
  if (isLoading) {
    return <Loader />
  }

  if (!canRender || !userDetails || !isHomeworkEnabled) {
    return null
  }

  // Check reviewer permissions before rendering
  const hasReviewerAccess = userDetails.roles.includes('teacher') || userDetails.roles.includes('admin')
  if (!hasReviewerAccess) {
    return null // Will redirect in useEffect
  }

  return (
    <MainLayout
      currentView={ViewState.DASHBOARD}
      onNavigate={navigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails.firstName || userDetails.email}
      userEmail={userDetails.email}
      userRoles={userDetails.roles || []}
      onLogout={handleLogout}
    >
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-white mb-2">{t('reviewPage.title')}</h1>
          <p className="text-slate-400">{t('reviewPage.subtitle')}</p>
        </div>

        {/* Status Filter */}
        <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-2">
          <Filter className="w-4 h-4 text-slate-400 flex-shrink-0" />
          {STATUS_FILTER_KEYS.map((filterValue) => (
            <button
              key={filterValue}
              onClick={() => handleStatusFilterChange(filterValue)}
              className={`px-3 py-1.5 text-sm font-medium rounded-lg whitespace-nowrap transition-colors ${
                statusFilter === filterValue
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white'
              }`}
            >
              {t(`statusFilter.${filterValue === 'on_review' ? 'onReview' : filterValue}`)}
              {statusFilter === filterValue && pagination.total > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 text-xs bg-[var(--cosmic-bg-card)]/50 rounded">
                  {pagination.total}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Course Filter */}
        {courses.length > 1 && (
          <div className="flex items-center gap-2 mb-6">
            <span className="text-sm text-slate-400 flex-shrink-0">{t('reviewPage.courseFilter')}:</span>
            <div className="relative">
              <select
                value={courseFilter ?? ''}
                onChange={(e) => handleCourseFilterChange(e.target.value ? Number(e.target.value) : undefined)}
                className="appearance-none bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 pr-8 text-sm text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="">{t('reviewPage.allCourses')}</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>{course.title}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            </div>
            {courseFilter && (
              <button
                onClick={() => handleCourseFilterChange(undefined)}
                className="p-1 text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Content */}
        {loading ? (
          <div className="flex items-center justify-center min-h-[40vh]">
            <div className="text-slate-400">{t('loading')}</div>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center min-h-[40vh] text-center">
            <AlertCircle className="w-12 h-12 text-red-400 mb-4" />
            <p className="text-red-400 mb-4">{error}</p>
            <button
              onClick={loadAssignments}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
            >
              {t('tryAgain')}
            </button>
          </div>
        ) : assignments.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[40vh] text-center">
            <FileText className="w-16 h-16 text-slate-600 mb-4" />
            <h2 className="text-xl font-semibold text-white mb-2">{t('reviewPage.noAssignments')}</h2>
            <p className="text-slate-400">
              {statusFilter === 'all' 
                ? t('reviewPage.noAssignmentsAll')
                : t('reviewPage.noAssignmentsFiltered', { status: t(`statusFilter.${statusFilter === 'on_review' ? 'onReview' : statusFilter}`) })
              }
            </p>
          </div>
        ) : (
          <div ref={tableRef} className="overflow-x-auto rounded-xl">
            <div className="min-w-[800px] bg-slate-800/30 border border-slate-700/50 rounded-xl">
            {/* Table Header */}
            <div
              className="grid gap-3 px-6 py-3 bg-slate-800/50 border-b border-slate-700/50 text-sm font-medium text-slate-400"
              style={{ gridTemplateColumns: gridTemplate }}
            >
              <SortableHeader field="student" index={0}>{t('reviewPage.tableHeaders.student')}</SortableHeader>
              <SortableHeader field="project" index={1}>{t('reviewPage.tableHeaders.project')}</SortableHeader>
              <SortableHeader field="course" index={2}>{t('reviewPage.tableHeaders.course')}</SortableHeader>
              <SortableHeader field="reviewer" index={3}>{t('reviewPage.tableHeaders.reviewer')}</SortableHeader>
              <SortableHeader field="status" index={4}>{t('reviewPage.tableHeaders.status')}</SortableHeader>
              <SortableHeader field="date" index={5}>{t('reviewPage.tableHeaders.date')}</SortableHeader>
            </div>

            {/* Table Body */}
            <div className="divide-y divide-slate-700/50">
              {getSortedAssignments().map((assignment) => (
                <div
                  key={assignment.id}
                  onClick={() => router.push(`/review/${assignment.id}`)}
                  className="grid gap-3 px-6 py-4 hover:bg-slate-800/50 cursor-pointer items-center"
                  style={{ gridTemplateColumns: gridTemplate }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center flex-shrink-0">
                      <User className="w-4 h-4 text-white" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-white font-medium text-sm break-words">{assignment.studentName}</div>
                      <div className="text-slate-500 text-xs break-all">{assignment.studentEmail}</div>
                    </div>
                  </div>
                  <div className="flex items-center min-w-0">
                    <span className="text-slate-300 text-sm break-words">{assignment.projectTitle}</span>
                  </div>
                  <div className="flex items-center min-w-0">
                    <span className="text-slate-400 text-sm break-words">{assignment.courseTitle}</span>
                  </div>
                  <div className="flex items-center min-w-0">
                    {assignment.reviewerName ? (
                      <span className="text-slate-300 text-sm break-words">{assignment.reviewerName}</span>
                    ) : (
                      <span className="text-slate-600 text-sm">—</span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${getStatusDotColor(assignment.status)}`} />
                      <span className="text-slate-300 text-sm break-words">
                        {tCommon(`assignmentStatus.${assignment.status}`)}
                      </span>
                    </div>
                    {/* An unsent review is waiting on this work — sits under the status so the column stays narrow */}
                    {assignment.hasDraft && (
                      <span className="ml-4 self-start px-1.5 py-0.5 rounded text-[10px] font-medium text-indigo-300 bg-indigo-500/15 border border-indigo-500/30 whitespace-nowrap">
                        {t('draftBadge')}
                      </span>
                    )}
                  </div>
                  <div
                    className="flex items-center text-slate-500 text-sm min-w-0"
                    title={new Date(assignment.lastAttemptAt || assignment.submittedAt).toLocaleString(locale, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })}
                  >
                    <Clock className="w-4 h-4 mr-1.5 flex-shrink-0" />
                    <span className="whitespace-nowrap">
                      {new Date(assignment.lastAttemptAt || assignment.submittedAt).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            </div>
          </div>
        )}

        {/* Pagination */}
        {!loading && !error && assignments.length > 0 && (
          <div className="flex items-center justify-between mt-4 text-sm">
            <div className="flex items-center gap-2 text-slate-400">
              <span>{t('reviewPage.pagination.show')}</span>
              <select
                value={limit}
                onChange={(e) => handleLimitChange(Number(e.target.value))}
                className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-white focus:outline-none focus:border-indigo-500"
              >
                {LIMIT_OPTIONS.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
              <span>{t('reviewPage.pagination.perPage')}</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-400">
                {t('reviewPage.pagination.showing', {
                  from: (page - 1) * limit + 1,
                  to: Math.min(page * limit, pagination.total),
                  total: pagination.total
                })}
              </span>

              <div className="flex items-center gap-1 ml-4">
                <button
                  onClick={() => {
                    const newPage = page - 1
                    setPage(newPage)
                    updateURL({ page: newPage })
                  }}
                  disabled={page <= 1}
                  className="p-1.5 rounded bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 py-1 text-slate-300">
                  {page} / {pagination.totalPages}
                </span>
                <button
                  onClick={() => {
                    const newPage = page + 1
                    setPage(newPage)
                    updateURL({ page: newPage })
                  }}
                  disabled={page >= pagination.totalPages}
                  className="p-1.5 rounded bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  )
}

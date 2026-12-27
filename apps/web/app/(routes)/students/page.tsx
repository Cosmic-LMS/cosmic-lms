'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  Users,
  Search,
  ChevronLeft,
  ChevronRight,
  UserPlus,
  UserMinus,
  Eye,
  Clock,
  GraduationCap,
  CheckCircle,
} from 'lucide-react'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { StudentsPageSkeleton } from '@/app/components/ui/LoadingState'
import { ViewState } from '@/app/types'
import {
  getStudents,
  StudentListItem,
  StudentStatus,
  StudentQueryParams,
} from '@/app/api/students'
import { EnrollmentModal } from '@/app/components/students/EnrollmentModal'
import { UnenrollModal } from '@/app/components/students/UnenrollModal'

type SortField = 'createdAt' | 'name' | 'lastActivity'
type SortOrder = 'asc' | 'desc'

export default function StudentsPage() {
  const router = useRouter()
  const t = useTranslations('students')
  const { userDetails, handleLogout, canRender } = useProtectedPage({
    allowedRoles: ['admin', 'teacher'],
    redirectTo: '/login',
    unauthorizedRedirect: '/',
  })
  const { navigate } = useViewNavigation()

  const [students, setStudents] = useState<StudentListItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortField>('createdAt')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showEnrollmentModal, setShowEnrollmentModal] = useState(false)
  const [showUnenrollModal, setShowUnenrollModal] = useState(false)

  const limit = 20

  const loadStudents = useCallback(async () => {
    setIsLoading(true)
    try {
      const params: StudentQueryParams = {
        page,
        limit,
        sortBy,
        sortOrder,
      }

      if (search.trim()) {
        params.search = search.trim()
      }

      const response = await getStudents(params)
      setStudents(response.students)
      setTotalPages(response.pagination.totalPages)
      setTotal(response.pagination.total)
    } catch (error) {
      console.error('Error loading students:', error)
    } finally {
      setIsLoading(false)
    }
  }, [page, limit, sortBy, sortOrder, search])

  useEffect(() => {
    if (canRender) {
      loadStudents()
    }
  }, [canRender, loadStudents])

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1)
  }, [search, sortBy, sortOrder])

  const applySearch = () => {
    if (search !== searchInput) {
      setSearch(searchInput)
    }
  }

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      applySearch()
    }
  }

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('desc')
    }
  }

  const handleSelectAll = () => {
    if (selectedIds.size === students.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(students.map(s => s.id)))
    }
  }

  const handleSelect = (id: string) => {
    const newSelected = new Set(selectedIds)
    if (newSelected.has(id)) {
      newSelected.delete(id)
    } else {
      newSelected.add(id)
    }
    setSelectedIds(newSelected)
  }

  const handleViewProfile = (studentId: string) => {
    router.push(`/students/${studentId}`)
  }

  const formatLastActivity = (dateStr: string | null) => {
    if (!dateStr) return t('table.never')
    const date = new Date(dateStr)
    const now = new Date()
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24))

    if (diffDays === 0) return t('table.today')
    if (diffDays === 1) return t('table.yesterday')
    if (diffDays < 7) return t('table.daysAgo', { days: diffDays })
    return date.toLocaleDateString()
  }

  const getStatusBadge = (status: StudentStatus) => {
    const styles = {
      active: 'bg-green-500/20 text-green-400',
      slowing: 'bg-yellow-500/20 text-yellow-400',
      inactive: 'bg-slate-500/20 text-slate-400',
    }

    const labels = {
      active: t('analytics.active'),
      slowing: t('analytics.atRisk'),
      inactive: t('analytics.inactive'),
    }

    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status]}`}>
        {labels[status]}
      </span>
    )
  }

  const getStudentName = (student: StudentListItem) => {
    if (student.firstName || student.lastName) {
      return [student.firstName, student.lastName].filter(Boolean).join(' ')
    }
    return student.email.split('@')[0]
  }

  if (!canRender) {
    return null
  }

  return (
    <MainLayout
      currentView={ViewState.DASHBOARD}
      onNavigate={navigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails?.firstName || userDetails?.email}
      userEmail={userDetails?.email}
      userRoles={userDetails?.roles || []}
      onLogout={handleLogout}
    >
      {isLoading ? (
        <StudentsPageSkeleton />
      ) : (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fade-in">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center">
              <Users className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">{t('title')}</h1>
          </div>
          <p className="text-slate-400 text-sm">{t('subtitle')}</p>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              onBlur={applySearch}
              placeholder={t('search')}
              className="w-full bg-[var(--cosmic-bg-card)]/50 border border-slate-700 rounded-lg pl-10 pr-4 py-2 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Bulk Actions */}
        {selectedIds.size > 0 && (
          <div className="bg-indigo-900/30 border border-indigo-700 rounded-lg p-4 mb-6 flex items-center justify-between">
            <span className="text-indigo-200">
              {t('bulk.selected', { count: selectedIds.size })}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setShowEnrollmentModal(true)}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                {t('bulk.enroll')}
              </button>
              <button
                onClick={() => setShowUnenrollModal(true)}
                className="flex items-center gap-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 px-4 py-2 rounded-lg transition-colors"
              >
                <UserMinus className="w-4 h-4" />
                {t('bulk.unenroll')}
              </button>
            </div>
          </div>
        )}

        {/* Stats */}
        <div className="text-sm text-slate-400 mb-4">
          {t('totalStudents', { count: total })}
        </div>

        {/* Table */}
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg overflow-hidden">
          {students.length === 0 ? (
            <div className="text-center py-16">
              <Users className="w-12 h-12 text-slate-600 mx-auto mb-4" />
              <p className="text-slate-400">{t('noStudents')}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-800/50">
                  <tr>
                    <th className="px-4 py-3 text-left">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === students.length && students.length > 0}
                        onChange={handleSelectAll}
                        className="rounded border-slate-600 bg-slate-700 text-indigo-600 focus:ring-indigo-500"
                      />
                    </th>
                    <th
                      className="px-4 py-3 text-left text-sm font-medium text-slate-300 cursor-pointer hover:text-white"
                      onClick={() => handleSort('name')}
                    >
                      {t('table.name')}
                      {sortBy === 'name' && (
                        <span className="ml-1">{sortOrder === 'asc' ? '↑' : '↓'}</span>
                      )}
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">
                      {t('table.email')}
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">
                      {t('table.status')}
                    </th>
                    <th className="px-4 py-3 text-center text-sm font-medium text-slate-300">
                      {t('table.enrollments')}
                    </th>
                    <th className="px-4 py-3 text-center text-sm font-medium text-slate-300">
                      {t('table.completed')}
                    </th>
                    <th
                      className="px-4 py-3 text-left text-sm font-medium text-slate-300 cursor-pointer hover:text-white"
                      onClick={() => handleSort('lastActivity')}
                    >
                      {t('table.lastActivity')}
                      {sortBy === 'lastActivity' && (
                        <span className="ml-1">{sortOrder === 'asc' ? '↑' : '↓'}</span>
                      )}
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-slate-300">
                      {t('table.actions')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {students.map((student) => (
                    <tr
                      key={student.id}
                      className="hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(student.id)}
                          onChange={() => handleSelect(student.id)}
                          className="rounded border-slate-600 bg-slate-700 text-indigo-600 focus:ring-indigo-500"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-slate-700 rounded-full flex items-center justify-center text-sm font-medium text-white">
                            {getStudentName(student)?.[0]?.toUpperCase() || '?'}
                          </div>
                          <span className="text-white font-medium">
                            {getStudentName(student)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-400 text-sm">
                        {student.email}
                      </td>
                      <td className="px-4 py-3">
                        {getStatusBadge(student.status)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1 text-slate-300">
                          <GraduationCap className="w-4 h-4" />
                          <span>{student.enrollmentsCount}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1 text-green-400">
                          <CheckCircle className="w-4 h-4" />
                          <span>{student.completedCoursesCount}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 text-slate-400 text-sm">
                          <Clock className="w-4 h-4" />
                          <span>{formatLastActivity(student.lastActivityAt)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleViewProfile(student.id)}
                          className="text-slate-400 hover:text-white transition-colors p-2"
                          title={t('table.viewProfile')}
                        >
                          <Eye className="w-5 h-5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-6">
            <div className="text-sm text-slate-400">
              {t('pagination.showing', {
                from: (page - 1) * limit + 1,
                to: Math.min(page * limit, total),
                total,
              })}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="flex items-center gap-1 px-3 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                {t('pagination.prev')}
              </button>
              <span className="px-4 py-2 text-slate-400">
                {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="flex items-center gap-1 px-3 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {t('pagination.next')}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Enrollment Modal */}
      <EnrollmentModal
        isOpen={showEnrollmentModal}
        onClose={() => {
          setShowEnrollmentModal(false)
          setSelectedIds(new Set())
        }}
        students={students.filter(s => selectedIds.has(s.id))}
        onSuccess={loadStudents}
      />

      <UnenrollModal
        isOpen={showUnenrollModal}
        onClose={() => {
          setShowUnenrollModal(false)
          setSelectedIds(new Set())
        }}
        students={students.filter(s => selectedIds.has(s.id))}
        onSuccess={loadStudents}
      />
    </MainLayout>
  )
}

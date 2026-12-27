'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  BarChart3,
  Users,
  BookOpen,
  CheckCircle,
  TrendingUp,
  AlertTriangle,
  Activity,
  Bot,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
} from 'lucide-react'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { ViewState } from '@/app/types'
import {
  getSchoolOverview,
  getSchoolCourses,
  getStudentsAnalytics,
  SchoolOverviewData,
  SchoolCoursesData,
  StudentsAnalytics,
} from '@/app/api/analytics'
import { getTutorStats } from '@/app/api/ai'

interface TutorStatsWeek {
  weekStart: string
  conversations: number
  conversationsWithFeedback: number
  helpfulCount: number
  notHelpfulCount: number
}

interface TutorStatsReason {
  reason: string
  count: number
}

interface TutorStats {
  weekly: TutorStatsWeek[]
  reasons: TutorStatsReason[]
}

function SectionSkeleton({ rows = 1, className = '' }: { rows?: number; className?: string }) {
  return (
    <div className={`animate-pulse ${className}`}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-4 bg-slate-700/50 rounded mb-3 last:mb-0" />
      ))}
    </div>
  )
}

export default function AnalyticsPage() {
  const router = useRouter()
  const t = useTranslations('analytics')
  const { userDetails, handleLogout, canRender } = useProtectedPage({
    allowedRoles: ['admin', 'teacher'],
    redirectTo: '/login',
    unauthorizedRedirect: '/',
  })
  const { navigate } = useViewNavigation()

  const [overviewData, setOverviewData] = useState<SchoolOverviewData | null>(null)
  const [overviewLoading, setOverviewLoading] = useState(true)

  const [studentsData, setStudentsData] = useState<StudentsAnalytics | null>(null)
  const [studentsLoading, setStudentsLoading] = useState(true)

  const [coursesData, setCoursesData] = useState<SchoolCoursesData | null>(null)
  const [coursesLoading, setCoursesLoading] = useState(true)

  const [tutorStats, setTutorStats] = useState<TutorStats | null>(null)
  const [tutorLoading, setTutorLoading] = useState(true)

  useEffect(() => {
    if (!canRender) return

    let cancelled = false

    // Fire all 3 requests independently
    getSchoolOverview()
      .then((data) => { if (!cancelled) setOverviewData(data) })
      .catch((e) => console.error('Error loading overview:', e))
      .finally(() => { if (!cancelled) setOverviewLoading(false) })

    getStudentsAnalytics()
      .then((data) => { if (!cancelled) setStudentsData(data) })
      .catch((e) => console.error('Error loading students:', e))
      .finally(() => { if (!cancelled) setStudentsLoading(false) })

    getSchoolCourses()
      .then((data) => { if (!cancelled) setCoursesData(data) })
      .catch((e) => console.error('Error loading courses:', e))
      .finally(() => { if (!cancelled) setCoursesLoading(false) })

    getTutorStats(8)
      .then((data) => { if (!cancelled) setTutorStats(data) })
      .catch((e) => console.error('Error loading tutor stats:', e))
      .finally(() => { if (!cancelled) setTutorLoading(false) })

    return () => { cancelled = true }
  }, [canRender])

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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fade-in">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center">
              <BarChart3 className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">{t('title')}</h1>
          </div>
          <p className="text-slate-400 text-sm">{t('subtitle')}</p>
        </div>

        {/* Overview Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
            <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
              <Users className="w-4 h-4" />
              {t('overview.totalStudents')}
            </div>
            {overviewLoading ? (
              <SectionSkeleton rows={1} />
            ) : (
              <div className="text-3xl font-bold text-white">
                {overviewData?.overview.totalStudents || 0}
              </div>
            )}
          </div>

          <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
            <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
              <Activity className="w-4 h-4" />
              {t('overview.activeStudents')}
            </div>
            {overviewLoading ? (
              <SectionSkeleton rows={1} />
            ) : (
              <>
                <div className="text-3xl font-bold text-green-400">
                  {overviewData?.overview.activeStudents || 0}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {t('overview.last30Days')}
                </div>
              </>
            )}
          </div>

          <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
            <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
              <BookOpen className="w-4 h-4" />
              {t('overview.totalEnrollments')}
            </div>
            {overviewLoading ? (
              <SectionSkeleton rows={1} />
            ) : (
              <div className="text-3xl font-bold text-white">
                {overviewData?.overview.totalEnrollments || 0}
              </div>
            )}
          </div>

          <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
            <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
              <CheckCircle className="w-4 h-4" />
              {t('overview.completionRate')}
            </div>
            {overviewLoading ? (
              <SectionSkeleton rows={1} />
            ) : (
              <div className="text-3xl font-bold text-indigo-400">
                {overviewData?.overview.averageCompletionRate || 0}%
              </div>
            )}
          </div>
        </div>

        {/* Trends */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
            <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
              <TrendingUp className="w-4 h-4" />
              {t('trends.newStudents')}
            </div>
            {overviewLoading ? (
              <SectionSkeleton rows={1} />
            ) : (
              <div className="text-2xl font-bold text-white">
                +{overviewData?.trends.newStudentsLast30Days || 0}
              </div>
            )}
          </div>

          <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
            <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
              <BookOpen className="w-4 h-4" />
              {t('trends.enrollments')}
            </div>
            {overviewLoading ? (
              <SectionSkeleton rows={1} />
            ) : (
              <div className="text-2xl font-bold text-white">
                +{overviewData?.trends.enrollmentsLast30Days || 0}
              </div>
            )}
          </div>

          <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
            <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
              <CheckCircle className="w-4 h-4" />
              {t('trends.completions')}
            </div>
            {overviewLoading ? (
              <SectionSkeleton rows={1} />
            ) : (
              <div className="text-2xl font-bold text-green-400">
                +{overviewData?.trends.completionsLast30Days || 0}
              </div>
            )}
          </div>
        </div>

        {/* Student Segments + Needs Attention */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
            <h2 className="text-lg font-semibold text-white mb-4">
              {t('segments.title')}
            </h2>
            {studentsLoading ? (
              <SectionSkeleton rows={4} />
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-green-400 rounded-full" />
                    <span className="text-slate-300">{t('segments.active')}</span>
                  </div>
                  <span className="text-white font-medium">
                    {studentsData?.segments.active || 0}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-yellow-400 rounded-full" />
                    <span className="text-slate-300">{t('segments.atRisk')}</span>
                  </div>
                  <span className="text-white font-medium">
                    {studentsData?.segments.atRisk || 0}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-red-400 rounded-full" />
                    <span className="text-slate-300">{t('segments.inactive')}</span>
                  </div>
                  <span className="text-white font-medium">
                    {studentsData?.segments.inactive || 0}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-blue-400 rounded-full" />
                    <span className="text-slate-300">{t('segments.completed')}</span>
                  </div>
                  <span className="text-white font-medium">
                    {studentsData?.segments.completed || 0}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Needs Attention */}
          <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="w-5 h-5 text-yellow-400" />
              <h2 className="text-lg font-semibold text-white">
                {t('needsAttention.title')}
              </h2>
            </div>
            {studentsLoading ? (
              <SectionSkeleton rows={5} />
            ) : studentsData?.needsAttention.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-sm">
                {t('needsAttention.noStudents')}
              </div>
            ) : (
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {studentsData?.needsAttention.slice(0, 5).map((student, index) => (
                  <div
                    key={`${student.studentId}-${index}`}
                    className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg cursor-pointer hover:bg-slate-800 transition-colors"
                    onClick={() => router.push(`/students/${student.studentId}`)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-white font-medium text-sm">
                        {student.name}
                      </div>
                      <div className="text-slate-400 text-xs truncate">
                        {student.courseTitle}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 ml-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 bg-slate-700 rounded-full h-1.5">
                          <div
                            className="bg-yellow-500 h-1.5 rounded-full"
                            style={{ width: `${student.progress}%` }}
                          />
                        </div>
                        <span className="text-xs text-yellow-500 font-medium w-8">
                          {student.progress}%
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 w-20 text-right">
                        {student.lastActivity
                          ? new Date(student.lastActivity).toLocaleDateString()
                          : t('needsAttention.never')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Course Stats Table */}
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg overflow-hidden">
          <div className="p-6 border-b border-slate-800">
            <h2 className="text-lg font-semibold text-white">{t('courses.title')}</h2>
          </div>
          {coursesLoading ? (
            <div className="p-6">
              <SectionSkeleton rows={6} />
            </div>
          ) : coursesData?.courseStats.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              {t('courses.noCourses')}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-800/50">
                  <tr>
                    <th className="px-6 py-3 text-left text-sm font-medium text-slate-300">
                      {t('courses.name')}
                    </th>
                    <th className="px-6 py-3 text-center text-sm font-medium text-slate-300">
                      {t('courses.enrolled')}
                    </th>
                    <th className="px-6 py-3 text-center text-sm font-medium text-slate-300">
                      {t('courses.active')}
                    </th>
                    <th className="px-6 py-3 text-center text-sm font-medium text-slate-300">
                      {t('courses.completed')}
                    </th>
                    <th className="px-6 py-3 text-center text-sm font-medium text-slate-300">
                      {t('courses.avgProgress')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {coursesData?.courseStats.map((course) => (
                    <tr key={course.courseId} className="hover:bg-slate-800/30">
                      <td className="px-6 py-4 text-white">
                        {course.courseTitle}
                      </td>
                      <td className="px-6 py-4 text-center text-slate-300">
                        {course.enrolledCount}
                      </td>
                      <td className="px-6 py-4 text-center text-indigo-400">
                        {course.activeCount}
                      </td>
                      <td className="px-6 py-4 text-center text-green-400">
                        {course.completedCount}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-16 h-2 bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-indigo-500 rounded-full"
                              style={{ width: `${course.averageProgress}%` }}
                            />
                          </div>
                          <span className="text-slate-300 text-sm">
                            {course.averageProgress}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* AI Tutor Feedback */}
        <TutorFeedbackSection stats={tutorStats} loading={tutorLoading} t={t} />
      </div>
    </MainLayout>
  )
}

interface TutorFeedbackSectionProps {
  stats: TutorStats | null
  loading: boolean
  t: ReturnType<typeof useTranslations>
}

function TutorFeedbackSection({ stats, loading, t }: TutorFeedbackSectionProps) {
  // Aggregate totals across the period
  const totals = stats?.weekly.reduce(
    (acc, w) => ({
      conversations: acc.conversations + w.conversations,
      conversationsWithFeedback: acc.conversationsWithFeedback + w.conversationsWithFeedback,
      helpful: acc.helpful + w.helpfulCount,
      notHelpful: acc.notHelpful + w.notHelpfulCount,
    }),
    { conversations: 0, conversationsWithFeedback: 0, helpful: 0, notHelpful: 0 }
  ) ?? { conversations: 0, conversationsWithFeedback: 0, helpful: 0, notHelpful: 0 }

  const feedbackRate = totals.conversations > 0
    ? Math.round((totals.conversationsWithFeedback / totals.conversations) * 100)
    : 0
  const totalFeedback = totals.helpful + totals.notHelpful
  const helpfulShare = totalFeedback > 0
    ? Math.round((totals.helpful / totalFeedback) * 100)
    : 0

  const reasonsTotal = stats?.reasons.reduce((s, r) => s + r.count, 0) ?? 0

  // Hide section entirely when there is no AI tutor data at all (e.g. community build).
  if (!loading && totals.conversations === 0) {
    return null
  }

  return (
    <div className="mt-8">
      <div className="flex items-center gap-2 mb-4">
        <Bot className="w-5 h-5 text-violet-400" />
        <h2 className="text-lg font-semibold text-white">{t('tutor.title')}</h2>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <MessageSquare className="w-4 h-4" />
            {t('tutor.conversations')}
          </div>
          {loading ? (
            <div className="h-8 bg-slate-700/50 rounded animate-pulse" />
          ) : (
            <div className="text-3xl font-bold text-white">{totals.conversations}</div>
          )}
        </div>

        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <TrendingUp className="w-4 h-4" />
            {t('tutor.feedbackRate')}
          </div>
          {loading ? (
            <div className="h-8 bg-slate-700/50 rounded animate-pulse" />
          ) : (
            <>
              <div className="text-3xl font-bold text-indigo-400">{feedbackRate}%</div>
              <div className="text-xs text-slate-500 mt-1">
                {totals.conversationsWithFeedback} / {totals.conversations}
              </div>
            </>
          )}
        </div>

        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <ThumbsUp className="w-4 h-4" />
            {t('tutor.helpfulShare')}
          </div>
          {loading ? (
            <div className="h-8 bg-slate-700/50 rounded animate-pulse" />
          ) : (
            <>
              <div className="text-3xl font-bold text-emerald-400">{helpfulShare}%</div>
              <div className="text-xs text-slate-500 mt-1">
                {totals.helpful} / {totalFeedback}
              </div>
            </>
          )}
        </div>

        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <ThumbsDown className="w-4 h-4" />
            {t('tutor.notHelpful')}
          </div>
          {loading ? (
            <div className="h-8 bg-slate-700/50 rounded animate-pulse" />
          ) : (
            <div className="text-3xl font-bold text-red-400">{totals.notHelpful}</div>
          )}
        </div>
      </div>

      {/* Weekly breakdown + reasons */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
          <h3 className="text-sm font-semibold text-white mb-4">{t('tutor.weeklyTitle')}</h3>
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-4 bg-slate-700/50 rounded animate-pulse" />)}
            </div>
          ) : (
            <div className="overflow-x-auto -mx-2">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-slate-400 text-xs">
                    <th className="px-2 py-1.5 text-left font-medium">{t('tutor.week')}</th>
                    <th className="px-2 py-1.5 text-right font-medium">{t('tutor.conversations')}</th>
                    <th className="px-2 py-1.5 text-right font-medium">{t('tutor.feedbackShort')}</th>
                    <th className="px-2 py-1.5 text-right font-medium">{t('tutor.helpfulShort')}</th>
                  </tr>
                </thead>
                <tbody>
                  {stats?.weekly.map((w) => {
                    const rate = w.conversations > 0
                      ? Math.round((w.conversationsWithFeedback / w.conversations) * 100)
                      : 0
                    const total = w.helpfulCount + w.notHelpfulCount
                    const share = total > 0 ? Math.round((w.helpfulCount / total) * 100) : 0
                    return (
                      <tr key={w.weekStart} className="border-t border-slate-800">
                        <td className="px-2 py-1.5 text-slate-300">{w.weekStart}</td>
                        <td className="px-2 py-1.5 text-right text-slate-300">{w.conversations}</td>
                        <td className="px-2 py-1.5 text-right text-indigo-300">{rate}%</td>
                        <td className="px-2 py-1.5 text-right text-emerald-300">{total > 0 ? `${share}%` : '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
          <h3 className="text-sm font-semibold text-white mb-4">{t('tutor.reasonsTitle')}</h3>
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-4 bg-slate-700/50 rounded animate-pulse" />)}
            </div>
          ) : reasonsTotal === 0 ? (
            <div className="text-center py-8 text-slate-500 text-sm">{t('tutor.reasonsEmpty')}</div>
          ) : (
            <div className="space-y-2">
              {stats?.reasons.map((r) => {
                const pct = reasonsTotal > 0 ? Math.round((r.count / reasonsTotal) * 100) : 0
                const labelKey = `tutor.reasons.${r.reason}`
                const label = t.has(labelKey as any) ? t(labelKey as any) : r.reason
                return (
                  <div key={r.reason}>
                    <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                      <span>{label}</span>
                      <span className="text-slate-500">{r.count} · {pct}%</span>
                    </div>
                    <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                      <div className="h-full bg-red-400/70 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

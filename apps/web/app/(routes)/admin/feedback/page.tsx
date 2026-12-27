'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Flame, Loader2, MessageSquare } from 'lucide-react'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { ViewState } from '@/app/types'
import {
  CourseAggregate,
  FeedbackReviewStatus,
  InboxItem,
  LessonAggregate,
  ModuleAggregate,
  getAdminCourseFeedback,
  getAdminFeedbackInbox,
  getAdminLessonFeedback,
  getAdminModuleFeedback,
  updateFeedbackReview,
} from '@/app/api/feedback'
import { getTutorInbox, updateTutorReview } from '@/app/api/ai'
import { TutorInboxTable } from '@ai/web/components/TutorInboxTable'

type Tab = 'inbox' | 'lessons' | 'modules' | 'courses' | 'tutor'
type TargetTypeFilter = 'all' | 'lesson' | 'section' | 'course'
type StatusFilter = 'all' | FeedbackReviewStatus

const REVIEW_STATUSES: FeedbackReviewStatus[] = [
  'new',
  'reviewed',
  'action_needed',
  'resolved',
  'wont_fix',
]
const TARGET_TYPE_FILTERS: TargetTypeFilter[] = ['all', 'lesson', 'section', 'course']
const STATUS_FILTERS: StatusFilter[] = ['all', ...REVIEW_STATUSES]

const REACTION_EMOJI: Record<string, string> = {
  fire: '🤩',
  ok: '🙂',
  boring: '😴',
  hard: '🤯',
  broken: '🐛',
}

export default function AdminFeedbackPage() {
  const tFeedback = useTranslations('feedback')
  const { userDetails, handleLogout, canRender } = useProtectedPage({
    allowedRoles: ['admin', 'teacher'],
    redirectTo: '/login',
    unauthorizedRedirect: '/',
  })
  const { navigate } = useViewNavigation()

  const isAdmin = (userDetails?.roles || []).includes('admin')
  const [tab, setTab] = useState<Tab>('inbox')
  const [lessons, setLessons] = useState<LessonAggregate[] | null>(null)
  const [modules, setModules] = useState<ModuleAggregate[] | null>(null)
  const [courses, setCourses] = useState<CourseAggregate[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)

  useEffect(() => {
    if (!canRender) return
    setError(null)
    if (tab === 'lessons' && lessons === null) {
      getAdminLessonFeedback().then(setLessons).catch((e) => setError(String(e)))
    }
    if (tab === 'modules' && modules === null) {
      getAdminModuleFeedback().then(setModules).catch((e) => setError(String(e)))
    }
    if (tab === 'courses' && courses === null) {
      getAdminCourseFeedback().then(setCourses).catch((e) => setError(String(e)))
    }
  }, [tab, canRender, lessons, modules, courses])

  if (!canRender) return null

  return (
    <MainLayout
      currentView={ViewState.DASHBOARD}
      onNavigate={navigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails?.firstName || 'Admin'}
      userEmail={userDetails?.email}
      userRoles={userDetails?.roles || []}
      onLogout={handleLogout}
    >
      <div className="max-w-6xl mx-auto w-full">
        <h1 className="text-2xl font-semibold text-white">{tFeedback('page.title')}</h1>
        <p className="mt-1 text-sm text-slate-400">{tFeedback('page.subtitle')}</p>

        <div className="mt-5 flex gap-2 border-b border-white/10">
          {(['inbox', 'lessons', 'modules', 'courses', 'tutor'] as Tab[]).map((tabId) => (
            <button
              key={tabId}
              type="button"
              onClick={() => setTab(tabId)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                tab === tabId
                  ? 'border-cosmic-accent text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              {tFeedback(`tabs.${tabId}` as const)}
            </button>
          ))}
        </div>

        {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

        <div className="mt-5">
          {tab === 'inbox' && <InboxTable canMutate={isAdmin} />}
          {tab === 'lessons' && (
            <LessonsTable
              data={lessons}
              expanded={expanded}
              onToggleExpand={(id) => setExpanded((prev) => (prev === id ? null : id))}
            />
          )}
          {tab === 'modules' && (
            <ModulesTable
              data={modules}
              expanded={expanded}
              onToggleExpand={(id) => setExpanded((prev) => (prev === id ? null : id))}
            />
          )}
          {tab === 'courses' && (
            <CoursesTable
              data={courses}
              expanded={expanded}
              onToggleExpand={(id) => setExpanded((prev) => (prev === id ? null : id))}
            />
          )}
          {tab === 'tutor' && (
            <TutorInboxTable
              canMutate={isAdmin}
              fetchInbox={getTutorInbox}
              updateReview={updateTutorReview}
            />
          )}
        </div>
      </div>
    </MainLayout>
  )
}

function LoadingRow() {
  const t = useTranslations('feedback.page')
  return (
    <div className="flex items-center justify-center py-12 text-slate-400">
      <Loader2 className="w-5 h-5 animate-spin mr-2" />
      {t('loading')}
    </div>
  )
}

function LessonsTable({
  data,
  expanded,
  onToggleExpand,
}: {
  data: LessonAggregate[] | null
  expanded: string | null
  onToggleExpand: (id: string) => void
}) {
  if (data === null) return <LoadingRow />
  if (data.length === 0) {
    return <p className="py-12 text-center text-slate-500">Реакций пока нет.</p>
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="min-w-full divide-y divide-white/10 text-sm">
        <thead className="bg-slate-900/40 text-slate-400 text-xs uppercase tracking-wide">
          <tr>
            <th className="px-4 py-3 text-left">Урок</th>
            <th className="px-4 py-3 text-right">Всего</th>
            <th className="px-4 py-3 text-right">🤩</th>
            <th className="px-4 py-3 text-right">🙂</th>
            <th className="px-4 py-3 text-right">😴</th>
            <th className="px-4 py-3 text-right">🤯</th>
            <th className="px-4 py-3 text-right">🐛</th>
            <th className="px-4 py-3 text-right">% негатив</th>
            <th className="px-4 py-3 text-right" />
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {data.map((row) => {
            const id = `lesson-${row.lessonId}`
            const isOpen = expanded === id
            return (
              <React.Fragment key={id}>
                <tr className="hover:bg-slate-900/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-100">{row.lessonTitle ?? `#${row.lessonId}`}</span>
                      {row.isHotSpot && (
                        <span
                          title="Hot spot"
                          className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-red-300"
                        >
                          <Flame className="h-3 w-3" />
                          hot
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {[row.courseTitle, row.sectionTitle].filter(Boolean).join(' · ')}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300">{row.total}</td>
                  <td className="px-4 py-3 text-right text-slate-300">{row.counts.fire}</td>
                  <td className="px-4 py-3 text-right text-slate-300">{row.counts.ok}</td>
                  <td className="px-4 py-3 text-right text-slate-300">{row.counts.boring}</td>
                  <td className="px-4 py-3 text-right text-slate-300">{row.counts.hard}</td>
                  <td className="px-4 py-3 text-right text-slate-300">{row.counts.broken}</td>
                  <td className="px-4 py-3 text-right">
                    <span className={row.isHotSpot ? 'text-red-400 font-medium' : 'text-slate-300'}>
                      {(row.negativeRatio * 100).toFixed(0)}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.recentComments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onToggleExpand(id)}
                        className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {row.recentComments.length}
                      </button>
                    )}
                  </td>
                </tr>
                {isOpen && (
                  <tr className="bg-slate-900/40">
                    <td colSpan={9} className="px-6 py-3 text-xs text-slate-300 space-y-2">
                      {row.recentComments.map((c, i) => (
                        <div key={i} className="border-l-2 border-white/10 pl-3">
                          <div className="text-slate-500">
                            {REACTION_EMOJI[c.reaction] ?? ''} ·{' '}
                            {new Date(c.createdAt).toLocaleString()}
                          </div>
                          <div>{c.comment}</div>
                        </div>
                      ))}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ModulesTable({
  data,
  expanded,
  onToggleExpand,
}: {
  data: ModuleAggregate[] | null
  expanded: string | null
  onToggleExpand: (id: string) => void
}) {
  const tAgg = useTranslations('feedback.lessonAggregates')
  if (data === null) return <LoadingRow />
  if (data.length === 0) {
    return <p className="py-12 text-center text-slate-500">Откликов по модулям пока нет.</p>
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="min-w-full divide-y divide-white/10 text-sm">
        <thead className="bg-slate-900/40 text-slate-400 text-xs uppercase tracking-wide">
          <tr>
            <th className="px-4 py-3 text-left">Модуль</th>
            <th className="px-4 py-3 text-right">Всего</th>
            <th className="px-4 py-3 text-right">{tAgg('avgScore')}</th>
            <th className="px-4 py-3 text-left">Топ тегов</th>
            <th className="px-4 py-3 text-right" />
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {data.map((row) => {
            const id = `section-${row.sectionId}`
            const isOpen = expanded === id
            const topTags = Object.entries(row.tagCounts)
              .sort(([, a], [, b]) => b - a)
              .slice(0, 3)
            return (
              <React.Fragment key={id}>
                <tr className="hover:bg-slate-900/30">
                  <td className="px-4 py-3">
                    <div className="text-slate-100">{row.sectionTitle ?? `#${row.sectionId}`}</div>
                    <div className="text-xs text-slate-500">{row.courseTitle}</div>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300">{row.total}</td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={
                        row.avgNps !== null && row.avgNps < 6
                          ? 'text-red-400'
                          : row.avgNps !== null && row.avgNps >= 8
                          ? 'text-emerald-400'
                          : 'text-slate-300'
                      }
                    >
                      {row.avgNps !== null ? row.avgNps.toFixed(1) : '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {topTags.map(([tag, count]) => (
                      <span key={tag} className="mr-2">
                        {tag} ({count})
                      </span>
                    ))}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.recentComments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onToggleExpand(id)}
                        className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {row.recentComments.length}
                      </button>
                    )}
                  </td>
                </tr>
                {isOpen && (
                  <tr className="bg-slate-900/40">
                    <td colSpan={5} className="px-6 py-3 text-xs text-slate-300 space-y-2">
                      {row.recentComments.map((c, i) => (
                        <div key={i} className="border-l-2 border-white/10 pl-3">
                          <div className="text-slate-500">
                            {c.nps !== null ? tAgg('scoreLabel', { value: c.nps }) : '—'} · {new Date(c.createdAt).toLocaleString()}
                          </div>
                          <div>{c.comment}</div>
                        </div>
                      ))}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function CoursesTable({
  data,
  expanded,
  onToggleExpand,
}: {
  data: CourseAggregate[] | null
  expanded: string | null
  onToggleExpand: (id: string) => void
}) {
  const tAgg = useTranslations('feedback.lessonAggregates')
  if (data === null) return <LoadingRow />
  if (data.length === 0) {
    return <p className="py-12 text-center text-slate-500">Откликов по курсам пока нет.</p>
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="min-w-full divide-y divide-white/10 text-sm">
        <thead className="bg-slate-900/40 text-slate-400 text-xs uppercase tracking-wide">
          <tr>
            <th className="px-4 py-3 text-left">Курс</th>
            <th className="px-4 py-3 text-right">Всего</th>
            <th className="px-4 py-3 text-right">{tAgg('avgScore')}</th>
            <th className="px-4 py-3 text-right" />
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {data.map((row) => {
            const id = `course-${row.courseId}`
            const isOpen = expanded === id
            return (
              <React.Fragment key={id}>
                <tr className="hover:bg-slate-900/30">
                  <td className="px-4 py-3 text-slate-100">
                    {row.courseTitle ?? `#${row.courseId}`}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300">{row.total}</td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={
                        row.avgNps !== null && row.avgNps < 6
                          ? 'text-red-400'
                          : row.avgNps !== null && row.avgNps >= 8
                          ? 'text-emerald-400'
                          : 'text-slate-300'
                      }
                    >
                      {row.avgNps !== null ? row.avgNps.toFixed(1) : '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.recentComments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onToggleExpand(id)}
                        className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {row.recentComments.length}
                      </button>
                    )}
                  </td>
                </tr>
                {isOpen && (
                  <tr className="bg-slate-900/40">
                    <td colSpan={4} className="px-6 py-3 text-xs text-slate-300 space-y-2">
                      {row.recentComments.map((c, i) => (
                        <div key={i} className="border-l-2 border-white/10 pl-3">
                          <div className="text-slate-500">
                            {c.nps !== null ? tAgg('scoreLabel', { value: c.nps }) : '—'} · {new Date(c.createdAt).toLocaleString()}
                          </div>
                          <div>{c.comment}</div>
                        </div>
                      ))}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const STATUS_CHIP_CLASSES: Record<FeedbackReviewStatus, string> = {
  new: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  reviewed: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  action_needed: 'bg-red-500/15 text-red-300 border-red-500/30',
  resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  wont_fix: 'bg-slate-700/40 text-slate-400 border-slate-600/40',
}

const REACTION_EMOJI_MAP: Record<string, string> = {
  fire: '🤩',
  ok: '🙂',
  boring: '😴',
  hard: '🤯',
  broken: '🐛',
}

function translateTag(
  tag: string,
  tModule: ReturnType<typeof useTranslations>,
  tPros: ReturnType<typeof useTranslations>,
  tCons: ReturnType<typeof useTranslations>,
  tNext: ReturnType<typeof useTranslations>,
): string {
  // Course-level tags ship with `pro:` / `con:` prefixes; section-level tags are bare.
  if (tag.startsWith('pro:')) {
    const key = tag.slice(4)
    try { return tPros(key as never) } catch { return key }
  }
  if (tag.startsWith('con:')) {
    const key = tag.slice(4)
    try { return tCons(key as never) } catch { return key }
  }
  if (tag.startsWith('next:')) {
    const key = tag.slice(5)
    try { return `${tNext('label')}: ${tNext(key as never)}` } catch { return tag }
  }
  try { return tModule(tag as never) } catch { return tag }
}

function InboxTable({ canMutate }: { canMutate: boolean }) {
  const t = useTranslations('feedback.inbox')
  const tReactions = useTranslations('feedback.lessonRating.reactions')
  const tModuleTags = useTranslations('feedback.moduleFeedback.tags')
  const tPros = useTranslations('feedback.courseFeedback.pros')
  const tCons = useTranslations('feedback.courseFeedback.cons')
  const tNext = useTranslations('feedback.courseFeedback.next')

  // Comments section — separate query with withCommentOnly=true, own pagination
  const [commentItems, setCommentItems] = useState<InboxItem[] | null>(null)
  const [commentCursor, setCommentCursor] = useState<string | null>(null)
  const [commentHasMore, setCommentHasMore] = useState(false)
  const [commentLoading, setCommentLoading] = useState(false)

  // No-comment section — section/course NPS without text
  const [bareItems, setBareItems] = useState<InboxItem[] | null>(null)
  const [bareCursor, setBareCursor] = useState<string | null>(null)
  const [bareHasMore, setBareHasMore] = useState(false)
  const [bareLoading, setBareLoading] = useState(false)

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('new')
  const [targetFilter, setTargetFilter] = useState<TargetTypeFilter>('all')
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [savedFlash, setSavedFlash] = useState<string | null>(null)

  const loadComments = useCallback(
    async (reset: boolean, currentCursor: string | null) => {
      setCommentLoading(true)
      setLoadErr(null)
      try {
        const page = await getAdminFeedbackInbox({
          status: statusFilter === 'all' ? 'all' : statusFilter,
          targetType: targetFilter === 'all' ? 'all' : targetFilter,
          withCommentOnly: true,
          cursor: reset ? null : currentCursor,
          limit: 100,
        })
        setCommentItems((prev) => (reset || !prev ? page.items : [...prev, ...page.items]))
        setCommentCursor(page.nextCursor)
        setCommentHasMore(!!page.nextCursor)
      } catch (e) {
        setLoadErr(String(e))
      } finally {
        setCommentLoading(false)
      }
    },
    [statusFilter, targetFilter],
  )

  const loadBare = useCallback(
    async (reset: boolean, currentCursor: string | null) => {
      setBareLoading(true)
      setLoadErr(null)
      try {
        const page = await getAdminFeedbackInbox({
          status: statusFilter === 'all' ? 'all' : statusFilter,
          targetType: targetFilter === 'all' ? 'all' : targetFilter,
          cursor: reset ? null : currentCursor,
        })
        const bare = page.items.filter((i) => !i.comment)
        setBareItems((prev) => (reset || !prev ? bare : [...prev, ...bare]))
        setBareCursor(page.nextCursor)
        setBareHasMore(!!page.nextCursor)
      } catch (e) {
        setLoadErr(String(e))
      } finally {
        setBareLoading(false)
      }
    },
    [statusFilter, targetFilter],
  )

  useEffect(() => {
    setCommentItems(null)
    setCommentCursor(null)
    setBareItems(null)
    setBareCursor(null)
    void loadComments(true, null)
    void loadBare(true, null)
  }, [loadComments, loadBare])

  const applyUpdate = useCallback((id: string, partial: Partial<InboxItem>) => {
    setCommentItems((prev) => prev?.map((it) => (it.id === id ? { ...it, ...partial } : it)) ?? prev)
    setBareItems((prev) => prev?.map((it) => (it.id === id ? { ...it, ...partial } : it)) ?? prev)
  }, [])

  const mutate = useCallback(
    async (id: string, input: { status?: FeedbackReviewStatus; note?: string | null }) => {
      setSavingId(id)
      try {
        const updated = await updateFeedbackReview(id, input)
        applyUpdate(id, {
          review: updated.review,
          updatedAfterReview: false,
        })
        setSavedFlash(id)
        setTimeout(() => setSavedFlash((cur) => (cur === id ? null : cur)), 1200)
      } catch (e) {
        setLoadErr(String(e))
      } finally {
        setSavingId(null)
      }
    },
    [applyUpdate],
  )

  const isLoading = commentItems === null || bareItems === null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-slate-400">{t('filters.status')}:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded-md border border-white/10 bg-slate-900/40 px-2 py-1 text-slate-200"
          >
            {STATUS_FILTERS.map((s) => (
              <option key={s} value={s}>
                {s === 'all' ? t('filters.all') : t(`statuses.${s}` as const)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-slate-400">{t('filters.targetType')}:</span>
          <select
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value as TargetTypeFilter)}
            className="rounded-md border border-white/10 bg-slate-900/40 px-2 py-1 text-slate-200"
          >
            {TARGET_TYPE_FILTERS.map((tt) => (
              <option key={tt} value={tt}>
                {tt === 'all' ? t('filters.all') : t(`targetTypes.${tt}` as const)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loadErr && <p className="text-sm text-red-400">{loadErr}</p>}

      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-slate-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          {t('loading')}
        </div>
      ) : (commentItems.length === 0 && bareItems.length === 0) ? (
        <p className="py-12 text-center text-slate-500">{t('empty')}</p>
      ) : (
        <div className="space-y-6">
          {/* ── WITH COMMENT ── */}
          {(commentItems.length > 0 || commentLoading) && (
            <section className="space-y-3">
              <h2 className="text-xs font-medium uppercase tracking-wide text-slate-400">
                {t('sections.withComment')}{' '}
                <span className="text-slate-500">({commentItems.length}{commentHasMore ? '+' : ''})</span>
              </h2>
              <ul className="space-y-3">
                {commentItems.map((item) => {
                  const currentNote = item.review?.note ?? ''
                  const draft = drafts[item.id] ?? currentNote
                  const noteDirty = currentNote !== draft
                  const status: FeedbackReviewStatus = item.review?.status ?? 'new'
                  const target =
                    item.targetType === 'lesson'
                      ? item.lessonTitle
                      : item.targetType === 'section'
                      ? item.sectionTitle
                      : item.courseTitle
                  const breadcrumbs = [item.courseTitle, item.targetType === 'lesson' ? item.sectionTitle : null]
                    .filter(Boolean)
                    .join(' · ')
                  const reactionLabel = item.reaction ? `${REACTION_EMOJI_MAP[item.reaction] ?? ''} ${tReactions(item.reaction as never)}`.trim() : null
                  const signal = item.nps !== null
                    ? t('score', { value: item.nps })
                    : reactionLabel ?? '—'

                  return (
                    <li
                      key={item.id}
                      className="rounded-xl border border-white/10 bg-slate-900/30 p-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-slate-500">
                            <span>{t(`targetTypes.${item.targetType}` as const)}</span>
                            <span>·</span>
                            <span>{new Date(item.createdAt).toLocaleString()}</span>
                            {item.updatedAfterReview && (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                                {t('updatedAfterReview')}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-slate-100">{target ?? `#${item.targetId}`}</div>
                          {breadcrumbs && (
                            <div className="text-xs text-slate-500">{breadcrumbs}</div>
                          )}
                          <div className="mt-2 text-xs text-slate-400">
                            {item.student.name || item.student.email} · <span className="text-slate-300">{signal}</span>
                            {item.tags.length > 0 && (
                              <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
                                {item.tags.map((tag) => (
                                  <span key={tag} className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-slate-300">
                                    {translateTag(tag, tModuleTags, tPros, tCons, tNext)}
                                  </span>
                                ))}
                              </span>
                            )}
                          </div>
                          {item.comment && (
                            <p className="mt-2 whitespace-pre-wrap rounded border-l-2 border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-200">
                              {item.comment}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col items-end gap-2">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs ${STATUS_CHIP_CLASSES[status]}`}
                          >
                            {t(`statuses.${status}` as const)}
                          </span>
                          {item.review?.at && item.review.byEmail && (
                            <span className="text-[11px] text-slate-500">
                              {t('reviewedBy', {
                                name: item.review.byEmail,
                                date: new Date(item.review.at).toLocaleDateString(),
                              })}
                            </span>
                          )}
                        </div>
                      </div>

                      {canMutate && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {([
                            ['reviewed', 'markReviewed'],
                            ['action_needed', 'markActionNeeded'],
                            ['resolved', 'markResolved'],
                            ['wont_fix', 'markWontFix'],
                          ] as const).map(([btnStatus, key]) => (
                            <button
                              key={btnStatus}
                              type="button"
                              disabled={savingId === item.id || status === btnStatus}
                              onClick={() => mutate(item.id, { status: btnStatus })}
                              className={`rounded-md px-2.5 py-1 text-xs transition-colors disabled:opacity-50 ${
                                status === btnStatus
                                  ? 'bg-cosmic-accent/20 text-cosmic-accent'
                                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
                              }`}
                            >
                              {t(`actions.${key}` as const)}
                            </button>
                          ))}
                        </div>
                      )}

                      {canMutate && (
                        <div className="mt-2 flex items-start gap-2">
                          <textarea
                            value={draft}
                            onChange={(e) => setDrafts((d) => ({ ...d, [item.id]: e.target.value }))}
                            placeholder={t('notePlaceholder')}
                            rows={1}
                            className="flex-1 resize-y rounded-md border border-white/10 bg-slate-950/40 px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cosmic-accent"
                          />
                          <button
                            type="button"
                            disabled={!noteDirty || savingId === item.id}
                            onClick={() => mutate(item.id, { note: draft || null })}
                            className="self-stretch rounded-md bg-white/10 px-3 text-xs text-white hover:bg-white/20 disabled:opacity-40"
                          >
                            {savedFlash === item.id ? t('saved') : t('saveNote')}
                          </button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
              {commentHasMore && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={commentLoading}
                    onClick={() => void loadComments(false, commentCursor)}
                    className="rounded-md border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 hover:bg-white/10 disabled:opacity-50"
                  >
                    {commentLoading ? t('loading') : t('loadMore')}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* ── WITHOUT COMMENT ── */}
          {bareItems.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-medium uppercase tracking-wide text-slate-400">
                {t('sections.withoutComment')} <span className="text-slate-500">({bareItems.length}{bareHasMore ? '+' : ''})</span>
              </h2>
              <ul className="divide-y divide-white/5 rounded-xl border border-white/10 bg-slate-900/20">
                {bareItems.map((item) => {
                  const target =
                    item.targetType === 'lesson'
                      ? item.lessonTitle
                      : item.targetType === 'section'
                      ? item.sectionTitle
                      : item.courseTitle
                  const reactionLabel = item.reaction ? `${REACTION_EMOJI_MAP[item.reaction] ?? ''}`.trim() : null
                  const signal = item.nps !== null ? t('score', { value: item.nps }) : reactionLabel ?? '—'
                  const reviewed = item.review !== null
                  return (
                    <li key={item.id} className="flex items-center gap-3 px-3 py-1.5 text-sm">
                      <span className="w-14 shrink-0 text-[10px] uppercase tracking-wider text-slate-500">
                        {t(`targetTypes.${item.targetType}` as const)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-slate-200">
                        {target ?? `#${item.targetId}`}
                      </span>
                      <span className="hidden shrink-0 text-xs text-slate-500 md:inline">
                        {item.student.name || item.student.email}
                      </span>
                      <span className="shrink-0 tabular-nums text-slate-300">{signal}</span>
                      {canMutate && (
                        <button
                          type="button"
                          disabled={savingId === item.id}
                          onClick={() =>
                            mutate(item.id, { status: reviewed ? 'new' : 'reviewed' })
                          }
                          className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] transition-colors disabled:opacity-40 ${
                            reviewed
                              ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                              : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
                          }`}
                        >
                          {reviewed ? '✓ ' : ''}
                          {t('actions.markReviewed')}
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
              {bareHasMore && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={bareLoading}
                    onClick={() => void loadBare(false, bareCursor)}
                    className="rounded-md border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 hover:bg-white/10 disabled:opacity-50"
                  >
                    {bareLoading ? t('loading') : t('loadMore')}
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  )
}


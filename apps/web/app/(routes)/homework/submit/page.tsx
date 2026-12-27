'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import dynamic from 'next/dynamic'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import { useFeatureFlag, FEATURE_FLAG_KEYS } from '@/app/contexts/FeatureFlagsContext'
import Loader from '@/app/components/Loader'
import { Assignment, Course, Project, ViewState } from '@/app/types'
import { getCourses } from '@/app/api/courses'
import { getProjectsByCourse, submitAssignment, getStudentAssignments } from '@/app/api/assignments'
import { ArrowLeft, Send, AlertCircle, ChevronDown } from 'lucide-react'
import { checkAiEnabled } from '@/app/api/ai'
import { PluginSlot } from '@/app/lib/plugin-slots'
import { withSafeMarkdown } from '@/app/lib/safe-markdown'

/**
 * Placeholder shown while the markdown renderer chunk is still downloading.
 * Mimics a short heading + a few paragraph lines so the card doesn't jump
 * when the real description swaps in.
 */
const DescriptionSkeleton: React.FC = () => (
  <div className="space-y-3 animate-pulse py-1" aria-hidden="true">
    <div className="h-5 w-3/5 rounded bg-white/10" />
    <div className="space-y-2 pt-1">
      {[92, 100, 78, 96, 64].map((w, i) => (
        <div key={i} className="h-3.5 rounded bg-white/5" style={{ width: `${w}%` }} />
      ))}
    </div>
  </div>
)

type MDPreviewProps = { source: string; onReady?: () => void }

/**
 * Markdown renderer loaded on demand. Wraps @uiw's Markdown so the page can
 * learn when the chunk has actually mounted (`onReady`) — other UI that should
 * wait for the description (e.g. the AI precheck chat) keys off that signal.
 */
const MDPreview = dynamic<MDPreviewProps>(
  () =>
    import('@uiw/react-md-editor').then(mod => {
      const Markdown = withSafeMarkdown(mod.default.Markdown)
      const MarkdownWithReady: React.FC<MDPreviewProps> = ({ source, onReady }) => {
        useEffect(() => {
          onReady?.()
        }, [onReady])
        return <Markdown source={source} />
      }
      return MarkdownWithReady
    }),
  {
    ssr: false,
    loading: () => <DescriptionSkeleton />
  }
)

export default function SubmitHomeworkPage() {
  const router = useRouter()
  const t = useTranslations('assignments')
  const { userDetails, handleLogout, isLoading, canRender } = useProtectedPage()
  const { navigate } = useViewNavigation()
  const isHomeworkEnabled = useFeatureFlag(FEATURE_FLAG_KEYS.HOMEWORK)

  const [courses, setCourses] = useState<Course[]>([])
  const [projectsByCourse, setProjectsByCourse] = useState<Record<number, Project[]>>({})
  const [submittedProjectIds, setSubmittedProjectIds] = useState<Set<number>>(new Set())
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null)
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null)
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aiEnabled, setAiEnabled] = useState(false)
  const [precheckedAssignments, setPrecheckedAssignments] = useState<Map<number, Assignment>>(new Map())
  // True once the markdown renderer has mounted for the currently selected project.
  // Reset synchronously on selection change (not in an effect — child effects fire
  // before parent effects, so an effect-based reset would clobber the ready signal).
  const [descriptionRendered, setDescriptionRendered] = useState(false)
  const handleDescriptionReady = useCallback(() => setDescriptionRendered(true), [])

  // Warm up the markdown renderer chunk while the user is still picking a course,
  // so the first project selection doesn't pay the full download.
  useEffect(() => {
    void import('@uiw/react-md-editor')
  }, [])

  // Redirect if homework module is disabled
  useEffect(() => {
    if (!isHomeworkEnabled) {
      router.push('/dashboard')
    }
  }, [isHomeworkEnabled, router])

  useEffect(() => {
    if (userDetails && isHomeworkEnabled) {
      loadData()
    }
  }, [userDetails, isHomeworkEnabled])

  const loadData = async () => {
    try {
      setLoading(true)
      const [coursesData, assignmentsData] = await Promise.all([
        getCourses(),
        getStudentAssignments()
      ])

      const submitted = new Set(assignmentsData.filter(a => a.status !== 'prechecked').map(a => a.projectId))
      setSubmittedProjectIds(submitted)

      const prechecked = new Map<number, Assignment>()
      for (const a of assignmentsData) {
        if (a.status === 'prechecked') prechecked.set(a.projectId, a)
      }
      setPrecheckedAssignments(prechecked)

      const projectsMap: Record<number, Project[]> = {}
      await Promise.all(
        coursesData.map(async (course) => {
          try {
            const projects = await getProjectsByCourse(course.id)
            projectsMap[course.id] = projects
          } catch {
            projectsMap[course.id] = []
          }
        })
      )

      setProjectsByCourse(projectsMap)
      setCourses(coursesData)
    } catch (err) {
      console.error('Error loading data:', err)
    } finally {
      setLoading(false)
    }
  }

  // Check AI enabled when project selection changes
  useEffect(() => {
    if (selectedProjectId) {
      checkAiEnabled(selectedProjectId).then(setAiEnabled)
    } else {
      setAiEnabled(false)
    }
  }, [selectedProjectId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedProjectId || !content.trim()) {
      setError(t('submitPage.selectProjectAndLink'))
      return
    }

    // For non-AI projects, submit directly
    if (!aiEnabled) {
      await doSubmit(content.trim())
    }
    // For AI projects, AiChat handles submission via onSubmitToReviewer
  }

  const doSubmit = async (submitContent: string, aiFeedback?: string) => {
    if (!selectedProjectId || !submitContent) return

    try {
      setSubmitting(true)
      setError(null)
      await submitAssignment(selectedProjectId, submitContent, aiFeedback)
      router.push('/homework')
    } catch (err: any) {
      setError(err.message || t('submitPage.errorSubmitting'))
    } finally {
      setSubmitting(false)
    }
  }

  const getAvailableProjects = (courseId: number) => {
    const projects = projectsByCourse[courseId] || []
    return projects.filter(p => !submittedProjectIds.has(p.id))
  }

  const availableCourses = courses.filter(course => {
    const available = getAvailableProjects(course.id)
    return available.length > 0
  })

  const availableProjects = selectedCourseId ? getAvailableProjects(selectedCourseId) : []
  const selectedProject = availableProjects.find(p => p.id === selectedProjectId)

  // Whether AI chat is active (project with AI selected, or prechecked — restore chat)
  const prechecked = selectedProjectId ? precheckedAssignments.get(selectedProjectId) : undefined
  // Don't surface the chat before the task description is on screen — a project
  // without a description has nothing to wait for.
  const descriptionReady = !selectedProject?.description || descriptionRendered
  const showAiChat = (aiEnabled || prechecked) && selectedProject && descriptionReady

  if (isLoading) {
    return <Loader />
  }

  if (!canRender || !userDetails) {
    return null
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
      <div className="max-w-3xl mx-auto px-4 py-8">
        {/* Header */}
        <button
          onClick={() => router.push('/homework')}
          className="flex items-center gap-2 text-slate-400 hover:text-white mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('backToHomework')}
        </button>

        <h1 className="text-2xl font-bold text-white mb-8">{t('submitPage.title')}</h1>

        {loading ? (
          <div className="flex items-center justify-center min-h-[40vh]">
            <div className="text-slate-400">{t('loading')}</div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {availableCourses.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-slate-400">{t('submitPage.allProjectsSubmitted')}</p>
              </div>
            ) : (
              <>
                {/* Course Select */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    {t('submitPage.course')}
                  </label>
                  <div className="relative">
                    <select
                      value={selectedCourseId || ''}
                      onChange={(e) => {
                        setSelectedCourseId(e.target.value ? Number(e.target.value) : null)
                        setSelectedProjectId(null)
                        setDescriptionRendered(false)
                        setContent('')
                      }}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-white appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    >
                      <option value="" disabled>{t('submitPage.selectCourse')}</option>
                      {availableCourses.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.title}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
                  </div>
                </div>

                {/* Project Select */}
                {selectedCourseId && availableProjects.length > 0 && (
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      {t('submitPage.project')}
                    </label>
                    <div className="relative">
                      <select
                        value={selectedProjectId || ''}
                        onChange={(e) => {
                          setSelectedProjectId(e.target.value ? Number(e.target.value) : null)
                          setDescriptionRendered(false)
                          setContent('')
                        }}
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-white appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      >
                        <option value="" disabled>{t('submitPage.selectProject')}</option>
                        {availableProjects.map((project) => (
                          <option key={project.id} value={project.id}>
                            {project.title}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
                    </div>
                  </div>
                )}

                {/* Project Description */}
                {selectedProject && selectedProject.description && (
                  <div className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-4">
                    <h3 className="text-sm font-medium text-slate-300 mb-2">{t('submitPage.projectDescription')}</h3>
                    <div className="text-slate-400 text-sm prose prose-sm prose-invert max-w-none">
                      <MDPreview
                        key={selectedProject.id}
                        source={selectedProject.description}
                        onReady={handleDescriptionReady}
                      />
                    </div>
                  </div>
                )}

                {/* ============ AI CHAT INTERFACE ============ */}
                {showAiChat && (
                  <PluginSlot
                    name="homework.precheck"
                    projectId={selectedProjectId!}
                    onSubmitToReviewer={(finalContent: string, aiFeedback?: string) => doSubmit(finalContent, aiFeedback)}
                    submitting={submitting}
                    precheckedContent={prechecked?.content}
                    precheckedFeedback={prechecked?.aiFeedback}
                    precheckMessages={prechecked?.precheckMessages}
                    precheckRemaining={prechecked?.precheckRemaining}
                    canReset={userDetails?.roles?.includes('admin') || userDetails?.roles?.includes('teacher')}
                  />
                )}

                {/* ============ STANDARD INTERFACE ============ */}
                {!showAiChat && (
                  <>
                    {/* Content Input */}
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        {t('submitPage.workLink')}
                      </label>
                      <textarea
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder={t('submitPage.workLinkPlaceholder')}
                        rows={4}
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none"
                      />
                    </div>

                    {/* Submit Button */}
                    <button
                      type="submit"
                      disabled={submitting || !selectedProjectId || !content.trim()}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-700 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors"
                    >
                      {submitting ? (
                        <>{t('submitting')}</>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          {t('submitPage.submitForReview')}
                        </>
                      )}
                    </button>
                  </>
                )}

                {/* Error */}
                {error && (
                  <div className="flex items-center gap-2 text-red-400 bg-red-400/10 border border-red-400/30 rounded-lg px-4 py-3">
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
              </>
            )}
          </form>
        )}
      </div>
    </MainLayout>
  )
}

'use client'

import React, { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import dynamic from 'next/dynamic'
import { markdownRehypePlugins } from '@/app/lib/safe-markdown'
import { X, Loader2, Save } from 'lucide-react'
import { Project, Course, CriteriaCategory } from '@/app/types'
import { CreateProjectDto, UpdateProjectDto } from '@/app/api/projects'
import { getCourses } from '@/app/api/courses'
import { CriteriaEditor } from './CriteriaEditor'

// Dynamic import for markdown editor to avoid SSR issues
const MDEditor = dynamic(() => import('@uiw/react-md-editor'), {
  ssr: false,
  loading: () => (
    <div className="h-[200px] bg-slate-800/50 border border-slate-700 rounded-lg animate-pulse flex items-center justify-center">
      <Loader2 className="w-5 h-5 text-slate-500 animate-spin" />
    </div>
  )
})

interface ProjectFormModalProps {
  isOpen: boolean
  project: Project | null
  onClose: () => void
  onSave: (data: CreateProjectDto | UpdateProjectDto) => Promise<void>
  isSaving: boolean
}

export function ProjectFormModal({
  isOpen,
  project,
  onClose,
  onSave,
  isSaving
}: ProjectFormModalProps) {
  const t = useTranslations('settings')
  const tProj = useTranslations('projects')

  // Form state
  const [courseId, setCourseId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [passThreshold, setPassThreshold] = useState(70)
  const [position, setPosition] = useState(0)
  const [isActive, setIsActive] = useState(true)
  const [criterias, setCriterias] = useState<CriteriaCategory[]>([])
  const [aiContext, setAiContext] = useState('')

  // Courses for dropdown
  const [courses, setCourses] = useState<Course[]>([])
  const [isLoadingCourses, setIsLoadingCourses] = useState(true)

  // Error state
  const [error, setError] = useState<string | null>(null)

  // Load courses
  useEffect(() => {
    async function loadCourses() {
      try {
        const data = await getCourses()
        setCourses(data)
      } catch (err) {
        console.error('Failed to load courses:', err)
      } finally {
        setIsLoadingCourses(false)
      }
    }
    loadCourses()
  }, [])

  // Reset form when project changes
  useEffect(() => {
    if (project) {
      setCourseId(project.courseId)
      setTitle(project.title)
      setDescription(project.description || '')
      setPassThreshold(project.passThreshold)
      setPosition(project.position)
      setIsActive(project.isActive)
      setCriterias(project.criterias || [])
      setAiContext(project.aiContext || '')
    } else {
      setCourseId(null)
      setTitle('')
      setDescription('')
      setPassThreshold(70)
      setPosition(0)
      setIsActive(true)
      setCriterias([])
      setAiContext('')
    }
    setError(null)
  }, [project, isOpen])

  // Pre-select the first course for a new project once courses are available.
  // Kept separate from the reset effect above: courses load asynchronously, and
  // depending on them there would wipe whatever the user already typed.
  useEffect(() => {
    if (!project) {
      setCourseId((current) => current ?? courses[0]?.id ?? null)
    }
  }, [project, isOpen, courses])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!title.trim()) {
      setError(t('school.projects.form.titleRequired'))
      return
    }

    if (!project && !courseId) {
      setError(t('school.projects.form.courseRequired'))
      return
    }

    try {
      const data: CreateProjectDto | UpdateProjectDto = project
        ? {
            title: title.trim(),
            description: description.trim() || undefined,
            passThreshold,
            position,
            isActive,
            criterias: criterias.length > 0 ? criterias : undefined,
            aiContext: aiContext.trim() || undefined,
          }
        : {
            courseId: courseId!,
            title: title.trim(),
            description: description.trim() || undefined,
            passThreshold,
            position,
            isActive,
            criterias: criterias.length > 0 ? criterias : undefined,
            aiContext: aiContext.trim() || undefined,
          }

      await onSave(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project')
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-3xl my-8 bg-[var(--cosmic-bg-card)] border border-slate-800 rounded-2xl shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h2 className="text-xl font-bold text-white">
            {project ? t('school.projects.form.editTitle') : t('school.projects.form.createTitle')}
          </h2>
          <button
            onClick={onClose}
            disabled={isSaving}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[calc(100vh-200px)] overflow-y-auto">
          {/* Error */}
          {error && (
            <div className="bg-red-900/50 border border-red-500/30 text-red-400 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          {/* Course Selection (only for new projects) */}
          {!project && (
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.projects.form.course')} *
              </label>
              {isLoadingCourses ? (
                <div className="flex items-center gap-2 text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm">{t('school.projects.form.loadingCourses')}</span>
                </div>
              ) : (
                <select
                  value={courseId || ''}
                  onChange={(e) => setCourseId(Number(e.target.value))}
                  required
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                >
                  <option value="">{t('school.projects.form.selectCourse')}</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {t('school.projects.form.title')} *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('school.projects.form.titlePlaceholder')}
              maxLength={255}
              required
              className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
            />
          </div>

          {/* Description (Markdown) */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {t('school.projects.form.description')}
            </label>
            <MDEditor
              value={description}
              onChange={(val) => setDescription(val || '')}
              height={200}
              preview="edit"
              previewOptions={{ rehypePlugins: markdownRehypePlugins }}
            />
          </div>

          {/* Pass Threshold */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {t('school.projects.form.passThreshold')}: {passThreshold}%
            </label>
            <input
              type="range"
              min={0}
              max={100}
              value={passThreshold}
              onChange={(e) => setPassThreshold(Number(e.target.value))}
              className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
            />
            <div className="flex justify-between text-xs text-slate-500 mt-1">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </div>
          </div>

          {/* Position & Active */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.projects.form.position')}
              </label>
              <input
                type="number"
                min={0}
                value={position}
                onChange={(e) => setPosition(Number(e.target.value))}
                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.projects.form.status')}
              </label>
              <button
                type="button"
                onClick={() => setIsActive(!isActive)}
                className={`w-full px-4 py-2.5 rounded-lg border transition-colors ${
                  isActive
                    ? 'bg-emerald-900/30 border-emerald-500/30 text-emerald-400'
                    : 'bg-slate-800/50 border-slate-700 text-slate-400'
                }`}
              >
                {isActive ? t('school.projects.active') : t('school.projects.inactive')}
              </button>
            </div>
          </div>

          {/* Criteria Editor */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {t('school.projects.form.criteria')}
            </label>
            <CriteriaEditor
              criterias={criterias}
              onChange={setCriterias}
            />
          </div>

          {/* AI Tutor Context (admin-only, hidden from students) */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {tProj('aiContext')}
            </label>
            <p className="text-xs text-slate-500 mb-2">
              {tProj('aiContextHint')}
            </p>
            <textarea
              value={aiContext}
              onChange={(e) => setAiContext(e.target.value)}
              placeholder={tProj('aiContextPlaceholder')}
              rows={10}
              className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors font-mono text-sm"
            />
          </div>
        </form>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            {t('school.projects.form.cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={isSaving}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg transition-colors"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {t('school.projects.form.save')}
          </button>
        </div>
      </div>
    </div>
  )
}

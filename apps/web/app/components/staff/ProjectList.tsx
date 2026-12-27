'use client'

import React from 'react'
import { useTranslations } from 'next-intl'
import { Edit2, Trash2, CheckCircle, XCircle, FileText } from 'lucide-react'
import { Project } from '@/app/types'

interface ProjectListProps {
  projects: Project[]
  onEdit: (project: Project) => void
  onDelete: (project: Project) => void
}

export function ProjectList({ projects, onEdit, onDelete }: ProjectListProps) {
  const t = useTranslations('settings')

  if (projects.length === 0) {
    return (
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-12 text-center">
        <FileText className="w-12 h-12 text-slate-600 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-slate-300 mb-2">
          {t('school.projects.empty')}
        </h3>
        <p className="text-slate-500 text-sm">
          {t('school.projects.emptyDescription')}
        </p>
      </div>
    )
  }

  // Group projects by course
  const projectsByCourse = projects.reduce((acc, project) => {
    const courseTitle = project.course?.title || 'Unknown Course'
    if (!acc[courseTitle]) {
      acc[courseTitle] = []
    }
    acc[courseTitle].push(project)
    return acc
  }, {} as Record<string, Project[]>)

  return (
    <div className="space-y-6">
      {Object.entries(projectsByCourse).map(([courseTitle, courseProjects]) => (
        <div key={courseTitle} className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl overflow-hidden">
          {/* Course Header */}
          <div className="px-4 py-3 bg-slate-800/50 border-b border-slate-700">
            <h3 className="text-sm font-medium text-slate-300">{courseTitle}</h3>
          </div>

          {/* Projects Table */}
          <div className="divide-y divide-slate-800">
            {courseProjects.map((project) => {
              const criteriaCount = project.criterias?.reduce(
                (acc, cat) => acc + (cat.criteria?.length || 0),
                0
              ) || 0

              return (
                <div
                  key={project.id}
                  className="px-4 py-3 flex items-center justify-between hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3">
                      <h4 className="text-sm font-medium text-white truncate">
                        {project.title}
                      </h4>
                      {project.isActive ? (
                        <span className="flex items-center gap-1 text-xs text-emerald-400">
                          <CheckCircle className="w-3 h-3" />
                          {t('school.projects.active')}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs text-slate-500">
                          <XCircle className="w-3 h-3" />
                          {t('school.projects.inactive')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 mt-1 text-xs text-slate-500">
                      <span>
                        {t('school.projects.threshold')}: {project.passThreshold}%
                      </span>
                      <span>
                        {t('school.projects.criteriaCount')}: {criteriaCount}
                      </span>
                      {project.position > 0 && (
                        <span>
                          {t('school.projects.position')}: {project.position}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 ml-4">
                    <button
                      onClick={() => onEdit(project)}
                      className="p-2 text-slate-400 hover:text-indigo-400 hover:bg-slate-800 rounded-lg transition-colors"
                      title={t('school.projects.edit')}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDelete(project)}
                      className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors"
                      title={t('school.projects.delete')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { Plus, Loader2, FolderKanban } from 'lucide-react'
import { Project } from '@/app/types'
import { getProjects, createProject, updateProject, deleteProject, CreateProjectDto, UpdateProjectDto } from '@/app/api/projects'
import { ProjectList } from '@/app/components/staff/ProjectList'
import { ProjectFormModal } from '@/app/components/staff/ProjectFormModal'

export function ProjectsTab() {
  const t = useTranslations('settings')

  const [projects, setProjects] = useState<Project[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const loadProjects = useCallback(async () => {
    try {
      setIsLoading(true)
      setError(null)
      const data = await getProjects()
      setProjects(data)
    } catch (err) {
      console.error('Failed to load projects:', err)
      setError(err instanceof Error ? err.message : 'Failed to load projects')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadProjects()
  }, [loadProjects])

  const handleCreate = () => {
    setEditingProject(null)
    setIsModalOpen(true)
  }

  const handleEdit = (project: Project) => {
    setEditingProject(project)
    setIsModalOpen(true)
  }

  const handleDelete = async (project: Project) => {
    if (!confirm(t('school.projects.deleteConfirm', { title: project.title }))) {
      return
    }

    try {
      await deleteProject(project.id)
      setProjects(prev => prev.filter(p => p.id !== project.id))
    } catch (err) {
      console.error('Failed to delete project:', err)
      setError(err instanceof Error ? err.message : 'Failed to delete project')
    }
  }

  const handleSave = async (data: CreateProjectDto | UpdateProjectDto) => {
    setIsSaving(true)
    try {
      if (editingProject) {
        const updated = await updateProject(editingProject.id, data as UpdateProjectDto)
        setProjects(prev => prev.map(p => p.id === updated.id ? updated : p))
      } else {
        const created = await createProject(data as CreateProjectDto)
        setProjects(prev => [...prev, created])
      }
      setIsModalOpen(false)
      setEditingProject(null)
    } catch (err) {
      console.error('Failed to save project:', err)
      throw err
    } finally {
      setIsSaving(false)
    }
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setEditingProject(null)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-indigo-400" />
            {t('school.projects.title')}
          </h2>
          <p className="text-slate-400 text-sm mt-1">{t('school.projects.description')}</p>
        </div>
        <button
          onClick={handleCreate}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4" />
          {t('school.projects.create')}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-900/50 border border-red-500/30 text-red-400 px-4 py-3 rounded-lg">
          {error}
        </div>
      )}

      {/* Projects List */}
      <ProjectList
        projects={projects}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      {/* Modal */}
      <ProjectFormModal
        isOpen={isModalOpen}
        project={editingProject}
        onClose={handleCloseModal}
        onSave={handleSave}
        isSaving={isSaving}
      />
    </div>
  )
}

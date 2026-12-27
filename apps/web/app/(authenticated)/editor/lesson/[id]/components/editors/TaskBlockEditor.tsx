'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { ContentBlock } from '@/app/types';

interface TaskBlockEditorProps {
  block: ContentBlock;
  onUpdate: (data: Partial<ContentBlock>) => void;
}

export default function TaskBlockEditor({ block, onUpdate }: TaskBlockEditorProps) {
  const t = useTranslations('editor');
  const [projects, setProjects] = React.useState<{ id: number; title: string; description?: string }[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [courseTitle, setCourseTitle] = React.useState<string>('');

  const selectedProjectId = block.content?.projectId || null;

  const updateContent = (updates: Record<string, any>) => {
    onUpdate({
      content: { ...block.content, ...updates },
    });
  };

  // Load projects for this lesson's course
  React.useEffect(() => {
    async function loadProjects() {
      if (!block.lessonId) {
        setError(t('noLessonId'));
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);
        const { getProjectsByLesson } = await import('@/app/api/assignments');
        const data = await getProjectsByLesson(block.lessonId);
        setProjects(data.projects);
        setCourseTitle(data.courseTitle);
      } catch (err) {
        console.error('Error loading projects:', err);
        setError(t('errorLoadingProjects'));
      } finally {
        setLoading(false);
      }
    }

    loadProjects();
  }, [block.lessonId, t]);

  const handleProjectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const projectId = e.target.value ? Number(e.target.value) : null;
    updateContent({ projectId });
  };

  const selectedProject = projects.find(p => p.id === selectedProjectId);

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="animate-pulse">
          <div className="h-4 bg-slate-700 rounded w-24 mb-2"></div>
          <div className="h-10 bg-slate-700 rounded"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs text-slate-400 mb-1">{t('selectProject')}</label>
        <select
          value={selectedProjectId || ''}
          onChange={handleProjectChange}
          className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
        >
          <option value="">{t('selectProjectPlaceholder')}</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.title}
            </option>
          ))}
        </select>
        {projects.length === 0 && (
          <p className="text-xs text-amber-400 mt-1">{t('noProjectsInCourse')}</p>
        )}
      </div>

      {selectedProject && (
        <div className="p-3 rounded-lg bg-[var(--cosmic-bg-card)]/50 border border-slate-700">
          <p className="text-xs text-slate-400 mb-1">{t('projectPreview')}</p>
          <p className="text-sm font-medium text-white">{selectedProject.title}</p>
          {selectedProject.description && (
            <p className="text-xs text-slate-400 mt-1 line-clamp-2">{selectedProject.description}</p>
          )}
        </div>
      )}

      {courseTitle && (
        <p className="text-xs text-slate-500">
          {t('course')}: {courseTitle}
        </p>
      )}
    </div>
  );
}

'use client';

import { useCallback, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { LessonRelationshipsData } from '@/app/api/lessons';
import { buildLessonUrl } from '@/app/lib/lesson-url';
import { LearningPath } from './LearningPath';
import { SectionsAccordion } from './SectionsAccordion';
import { useCourseContentState } from './useCourseContentState';

export interface CourseContentProps {
  courseTitle: string;
  courseId?: number;
  courseSlug?: string;
  sections: Array<{
    id: number;
    title: string;
    isActive?: boolean;
    lessons: Array<{
      id: number;
      title: string;
      slug?: string;
      type: string;
      durationSec?: number;
      isActive?: boolean;
      isCompleted?: boolean;
      progress?: any;
    }>;
  }>;
  currentLessonId: number | string;
  editMode?: boolean;
  relationships?: LessonRelationshipsData | null;
}

const CourseContent: React.FC<CourseContentProps> = ({
  courseTitle,
  courseId,
  courseSlug,
  sections,
  currentLessonId,
  editMode = false,
  relationships
}) => {
  const t = useTranslations('lesson.courseContent');

  // Build a map of lesson ID -> slug for quick lookup
  const lessonSlugMap = useMemo(() => {
    const map = new Map<number, string>();
    sections.forEach(s => s.lessons.forEach(l => { if (l.slug) map.set(l.id, l.slug); }));
    return map;
  }, [sections]);

  const getLessonHref = useCallback((lessonId: number) => {
    if (editMode) return `/editor/lesson/${lessonId}`;
    return buildLessonUrl(lessonId, courseSlug, lessonSlugMap.get(lessonId));
  }, [editMode, courseSlug, lessonSlugMap]);

  // In student mode, filter out inactive sections and lessons
  const visibleSections = editMode
    ? sections
    : sections
        .filter(s => s.isActive !== false)
        .map(s => ({
          ...s,
          lessons: s.lessons.filter(l => l.isActive !== false),
        }));

  // Search in all sections (not just visible) so LearningPath works even for inactive lessons
  const currentLesson = sections
    .flatMap(s => s.lessons)
    .find(l => String(l.id) === String(currentLessonId));

  const currentSectionIndex = visibleSections.findIndex(section =>
    section.lessons.some(lesson => String(lesson.id) === String(currentLessonId))
  );

  const {
    showAllLessons,
    openSections,
    handleToggleAllLessons,
    toggleSection,
  } = useCourseContentState({ editMode, currentSectionIndex });

  const totalLessons = visibleSections.reduce((total, section) => total + section.lessons.length, 0);
  const totalCompleted = visibleSections.reduce((acc, s) => acc + s.lessons.filter(l => l.isCompleted).length, 0);

  const hasRelationships = relationships && (relationships.incoming.length > 0 || relationships.outgoing.length > 0);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-white">{courseTitle}</h2>
        {!editMode && (
          <div className="text-xs text-indigo-200/70">
            {t('completed', { percent: Math.round((totalCompleted / totalLessons) * 100) || 0 })}
          </div>
        )}
      </div>

      {/* Learning Path */}
      {hasRelationships && currentLesson && (
        <LearningPath
          relationships={relationships}
          currentLesson={currentLesson}
          getLessonHref={getLessonHref}
          courseId={courseId}
        />
      )}

      {/* All lessons accordion */}
      <div className={hasRelationships ? "border-t border-white/10 pt-3" : ""}>
        <SectionsAccordion
          sections={visibleSections}
          currentLessonId={currentLessonId}
          editMode={editMode}
          showAllLessons={showAllLessons}
          openSections={openSections}
          onToggleAllLessons={handleToggleAllLessons}
          onToggleSection={toggleSection}
          getLessonHref={getLessonHref}
        />
      </div>
    </div>
  );
};

export default CourseContent;

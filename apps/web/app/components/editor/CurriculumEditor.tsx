'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  Plus,
  Loader2,
} from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { Profession, Course, Section, Lesson } from '@/app/types';
import { useCurriculum } from './hooks/useCurriculum';
import { CourseItem } from './components/CourseItem';
import { ProfessionItem } from './components/ProfessionItem';
import { ProfessionForm } from './forms/ProfessionForm';
import { CourseForm } from './forms/CourseForm';
import { SectionForm } from './forms/SectionForm';
import { LessonForm } from './forms/LessonForm';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { NoProfessionsEmptyState, NoCoursesEmptyState } from './components/EmptyStates';

interface DeleteModalState {
  isOpen: boolean;
  type: 'profession' | 'course' | 'section' | null;
  id: number;
  professionId?: number;
  courseId?: number;
  name: string;
  coursesCount: number;
  sectionsCount: number;
  lessonsCount: number;
}

export const CurriculumEditor: React.FC = () => {
  const t = useTranslations('editor');
  const {
    professions,
    courses,
    sections,
    lessons,
    isLoading,
    isLoadingCourses,
    isSaving,
    error,
    loadCourses,
    loadSections,
    loadLessons,
    addProfession,
    editProfession,
    removeProfession,
    reorderProfessions,
    addCourse,
    editCourse,
    removeCourse,
    reorderCourses,
    addSection,
    editSection,
    removeSection,
    reorderSections,
    addLesson,
    editLesson,
    removeLesson,
    reorderLessons,
  } = useCurriculum();

  const [selectedProfession, setSelectedProfession] = useState<Profession | null>(null);
  const [expandedCourse, setExpandedCourse] = useState<number | null>(null);
  const [expandedSection, setExpandedSection] = useState<number | null>(null);

  // Edit states
  const [editingProfession, setEditingProfession] = useState<Profession | null>(null);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [editingSection, setEditingSection] = useState<Section | null>(null);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);

  // Form states
  const [showProfessionForm, setShowProfessionForm] = useState(false);
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [showSectionForm, setShowSectionForm] = useState<number | null>(null);
  const [showLessonForm, setShowLessonForm] = useState<number | null>(null);

  // Delete modal state
  const [deleteModal, setDeleteModal] = useState<DeleteModalState>({
    isOpen: false,
    type: null,
    id: 0,
    name: '',
    coursesCount: 0,
    sectionsCount: 0,
    lessonsCount: 0,
  });
  const [isDeleting, setIsDeleting] = useState(false);

  const [professionForm, setProfessionForm] = useState<Omit<Profession, 'id'>>({
    slug: '',
    title: '',
    description: '',
    position: 1,
    isActive: true,
    iconPath: '',
  });
  const [courseForm, setCourseForm] = useState<Omit<Course, 'id'>>({
    professionId: 0,
    title: '',
    description: '',
    position: 1,
    isActive: true,
    logoUrl: '',
    slug: '',
  });
  const [sectionForm, setSectionForm] = useState<Omit<Section, 'id'>>({
    courseId: 0,
    title: '',
    position: 1,
    isActive: true,
  });
  const [lessonForm, setLessonForm] = useState<Omit<Lesson, 'id'>>({
    sectionId: 0,
    title: '',
    type: 'lesson',
    videoUrl: '',
    durationSec: 0,
    position: 1,
    isActive: true,
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  useEffect(() => {
    if (selectedProfession) {
      loadCourses(selectedProfession.id);
    }
  }, [selectedProfession, loadCourses]);

  const openProfessionForm = (profession?: Profession) => {
    if (profession) {
      setProfessionForm({
        slug: profession.slug,
        title: profession.title,
        description: profession.description,
        position: profession.position,
        isActive: profession.isActive,
        iconPath: profession.iconPath || '',
      });
      setEditingProfession(profession);
    } else {
      const maxPosition = professions.reduce((max, p) => Math.max(max, p.position), 0);
      setProfessionForm({
        slug: '',
        title: '',
        description: '',
        position: maxPosition + 1,
        isActive: true,
        iconPath: '',
      });
      setEditingProfession(null);
    }
    setShowProfessionForm(true);
  };

  const openCourseForm = (course?: Course) => {
    if (!selectedProfession) {
      showToast(t('selectProfessionFirst'), 'error');
      return;
    }

    if (course) {
      setCourseForm({
        professionId: course.professionId,
        title: course.title,
        description: course.description,
        position: course.position,
        isActive: course.isActive,
        logoUrl: course.logoUrl || '',
        slug: course.slug,
        metadata: course.metadata || {},
      });
      setEditingCourse(course);
    } else {
      setCourseForm({
        professionId: selectedProfession.id,
        title: '',
        description: '',
        position: courses.length + 1,
        isActive: true,
        logoUrl: '',
        slug: '',
        metadata: {},
      });
      setEditingCourse(null);
    }

    setShowCourseForm(true);
  };

  const openSectionForm = (courseId: number, section?: Section) => {
    if (section) {
      setSectionForm({
        courseId: section.courseId,
        title: section.title,
        position: section.position,
        isActive: section.isActive,
      });
      setEditingSection(section);
    } else {
      setSectionForm({
        courseId,
        title: '',
        position: (sections[courseId]?.length || 0) + 1,
        isActive: true,
      });
      setEditingSection(null);
    }

    setShowSectionForm(courseId);
  };

  const openLessonForm = (sectionId: number, lesson?: Lesson) => {
    if (lesson) {
      setLessonForm({
        sectionId: lesson.sectionId,
        title: lesson.title,
        type: lesson.type,
        videoUrl: lesson.videoUrl || '',
        durationSec: lesson.durationSec,
        position: lesson.position,
        isActive: lesson.isActive,
      });
      setEditingLesson(lesson);
    } else {
      setLessonForm({
        sectionId,
        title: '',
        type: 'lesson',
        videoUrl: '',
        durationSec: 0,
        position: (lessons[sectionId]?.length || 0) + 1,
        isActive: true,
      });
      setEditingLesson(null);
    }

    setShowLessonForm(sectionId);
  };

  const closeProfessionForm = () => {
    setShowProfessionForm(false);
    setEditingProfession(null);
  };

  const closeCourseForm = () => {
    setShowCourseForm(false);
    setEditingCourse(null);
  };

  const closeSectionForm = () => {
    setShowSectionForm(null);
    setEditingSection(null);
  };

  const closeLessonForm = () => {
    setShowLessonForm(null);
    setEditingLesson(null);
  };

  const handleProfessionSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    let success = false;
    if (editingProfession) {
      success = await editProfession(editingProfession.id, professionForm);
      if (success) showToast(t('professionUpdated'));
    } else {
      success = await addProfession(professionForm);
      if (success) showToast(t('professionCreated'));
    }
    if (success) closeProfessionForm();
  };

  const handleCourseSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    let success = false;
    if (editingCourse) {
      success = await editCourse(editingCourse.id, courseForm);
      if (success) showToast(t('courseUpdated'));
    } else {
      success = await addCourse(courseForm);
      if (success) showToast(t('courseCreated'));
    }
    if (success) closeCourseForm();
  };

  const handleSectionSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    let success = false;
    if (editingSection) {
      success = await editSection(editingSection.id, sectionForm);
      if (success) showToast(t('sectionUpdated'));
    } else {
      success = await addSection(sectionForm);
      if (success) showToast(t('sectionCreated'));
    }
    if (success) closeSectionForm();
  };

  const handleLessonSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    let success = false;
    if (editingLesson) {
      success = await editLesson(editingLesson.id, lessonForm);
      if (success) showToast(t('lessonUpdated'));
    } else {
      success = await addLesson(lessonForm);
      if (success) showToast(t('lessonCreated'));
    }
    if (success) closeLessonForm();
  };

  const handleProfessionDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    await reorderProfessions(active.id.toString(), over.id.toString());
    showToast(t('professionOrderSaved'));
  };

  const handleCourseDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    await reorderCourses(active.id.toString(), over.id.toString());
    showToast(t('courseOrderSaved'));
  };

  const handleSectionReorder = async (courseId: number, event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    await reorderSections(courseId, active.id.toString(), over.id.toString());
    showToast(t('sectionOrderSaved'));
  };

  const handleLessonReorder = async (sectionId: number, event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    await reorderLessons(sectionId, active.id.toString(), over.id.toString());
    showToast(t('lessonOrderSaved'));
  };

  const handleCourseExpand = async (courseId: number) => {
    if (expandedCourse === courseId) {
      setExpandedCourse(null);
    } else {
      setExpandedCourse(courseId);
      if (!sections[courseId]) {
        await loadSections(courseId);
      }
    }
  };

  const handleSectionExpand = async (sectionId: number) => {
    if (expandedSection === sectionId) {
      setExpandedSection(null);
    } else {
      setExpandedSection(sectionId);
      if (!lessons[sectionId]) {
        await loadLessons(sectionId);
      }
    }
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    // Simple toast implementation
    const toast = document.createElement('div');
    toast.className = `fixed bottom-4 right-4 px-6 py-3 rounded-lg shadow-lg z-50 animate-fade-in ${type === 'success' ? 'bg-green-600' : 'bg-red-600'
      } text-white`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3000);
  };

  if (isLoading && professions.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white" data-testid="curriculum-editor-title">{t('title')}</h1>
          <p className="text-slate-400 mt-1">{t('description')}</p>
        </div>
        <Button
          variant="primary"
          onClick={() => openProfessionForm()}
          className="flex items-center gap-2"
          data-testid="add-profession-button"
        >
          <Plus className="w-4 h-4" />
          {t('addProfession')}
        </Button>
      </div>

      {error && (
        <div className="bg-red-900/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg">
          {error}
        </div>
      )}

      {/* Empty State for New Schools */}
      {professions.length === 0 && !isLoading && (
        <NoProfessionsEmptyState onAction={() => openProfessionForm()} />
      )}

      {/* Professions List */}
      {professions.length > 0 && (
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleProfessionDragEnd}
      >
        <SortableContext
          items={professions.map((profession) => profession.id.toString())}
          strategy={verticalListSortingStrategy}
        >
          <div className="grid gap-4">
            {professions.map((profession) => (
              <ProfessionItem
                key={profession.id}
                profession={profession}
                isSelected={selectedProfession?.id === profession.id}
                onSelect={() => setSelectedProfession(selectedProfession?.id === profession.id ? null : profession)}
                onEdit={() => openProfessionForm(profession)}
                onDelete={async () => {
                  // First try without cascade to get counts
                  const result = await removeProfession(profession.id, false);
                  if (result.success) {
                    showToast(t('professionDeleted'));
                  } else if (result.requiresCascade) {
                    // Show confirmation modal with cascade option
                    setDeleteModal({
                      isOpen: true,
                      type: 'profession',
                      id: profession.id,
                      name: profession.title,
                      coursesCount: result.coursesCount || 0,
                      sectionsCount: result.sectionsCount || 0,
                      lessonsCount: result.lessonsCount || 0,
                    });
                  }
                }}
              >
                {/* Courses */}
                {selectedProfession?.id === profession.id && (
                  <div className="border-t border-slate-800 bg-[var(--cosmic-bg)]/50 p-4 space-y-3">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">
                        {t('courses')}
                      </h4>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openCourseForm()}
                        className="flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        {t('addCourse')}
                      </Button>
                    </div>

                    {isLoadingCourses ? (
                      <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                          <div key={i} className="animate-pulse rounded-lg bg-slate-800/50 p-4">
                            <div className="flex items-center gap-3">
                              <div className="h-4 w-4 rounded bg-slate-700" />
                              <div className="h-4 w-48 rounded bg-slate-700" />
                              <div className="ml-auto h-4 w-16 rounded bg-slate-700" />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : courses.length === 0 ? (
                      <NoCoursesEmptyState
                        professionName={profession.title}
                        onAction={() => openCourseForm()}
                      />
                    ) : (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleCourseDragEnd}
                    >
                      <SortableContext
                        items={courses.map((course) => course.id.toString())}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="grid gap-4">
                          {courses.map((course) => (
                            <CourseItem
                              key={course.id}
                              course={course}
                              isExpanded={expandedCourse === course.id}
                              sections={sections[course.id] || []}
                              onExpand={() => handleCourseExpand(course.id)}
                              onEdit={() => openCourseForm(course)}
                              onDelete={async () => {
                                // First try without cascade to get counts
                                const result = await removeCourse(course.id, profession.id, false);
                                if (result.success) {
                                  showToast(t('courseDeleted'));
                                } else if (result.requiresCascade) {
                                  // Show confirmation modal with cascade option
                                  setDeleteModal({
                                    isOpen: true,
                                    type: 'course',
                                    id: course.id,
                                    professionId: profession.id,
                                    name: course.title,
                                    coursesCount: 0,
                                    sectionsCount: result.sectionsCount || 0,
                                    lessonsCount: result.lessonsCount || 0,
                                  });
                                }
                              }}
                              onAddSection={() => openSectionForm(course.id)}
                              expandedSection={expandedSection}
                              lessons={lessons}
                              onSectionExpand={handleSectionExpand}
                              onEditSection={(section) => openSectionForm(course.id, section)}
                              onDeleteSection={async (sectionId) => {
                                // Get section name for the modal
                                const section = sections[course.id]?.find(s => s.id === sectionId);
                                // First try without cascade to get counts
                                const result = await removeSection(sectionId, course.id, false);
                                if (result.success) {
                                  showToast(t('sectionDeleted'));
                                } else if (result.requiresCascade) {
                                  // Show confirmation modal with cascade option
                                  setDeleteModal({
                                    isOpen: true,
                                    type: 'section',
                                    id: sectionId,
                                    courseId: course.id,
                                    name: section?.title || '',
                                    coursesCount: 0,
                                    sectionsCount: 0,
                                    lessonsCount: result.lessonsCount || 0,
                                  });
                                }
                              }}
                              onAddLesson={(sectionId) => openLessonForm(sectionId)}
                              onEditLesson={(lesson) => openLessonForm(lesson.sectionId, lesson)}
                              onDeleteLesson={async (lessonId, sectionId) => {
                                if (!confirm(t('deleteLessonConfirm'))) return;
                                const success = await removeLesson(lessonId, sectionId);
                                if (success) showToast(t('lessonDeleted'));
                              }}
                              onSectionReorder={(event) => handleSectionReorder(course.id, event)}
                              onLessonReorder={(sectionId, event) => handleLessonReorder(sectionId, event)}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                    )}
                  </div>
                )}
              </ProfessionItem>
            ))}
          </div>
        </SortableContext>
      </DndContext>
      )}

      <ProfessionForm
        isOpen={showProfessionForm}
        isEditing={!!editingProfession}
        isSaving={isSaving}
        formData={professionForm}
        onClose={closeProfessionForm}
        onSubmit={handleProfessionSubmit}
        onChange={setProfessionForm}
      />

      <CourseForm
        isOpen={showCourseForm}
        isEditing={!!editingCourse}
        isSaving={isSaving}
        formData={courseForm}
        courseId={editingCourse?.id}
        onClose={closeCourseForm}
        onSubmit={handleCourseSubmit}
        onChange={setCourseForm}
      />

      {showSectionForm && (
        <SectionForm
          isOpen={true}
          isEditing={!!editingSection}
          isSaving={isSaving}
          formData={sectionForm}
          onClose={closeSectionForm}
          onSubmit={handleSectionSubmit}
          onChange={setSectionForm}
        />
      )}

      {showLessonForm && (
        <LessonForm
          isOpen={true}
          isEditing={!!editingLesson}
          isSaving={isSaving}
          formData={lessonForm}
          lessonId={editingLesson?.id}
          onClose={closeLessonForm}
          onSubmit={handleLessonSubmit}
          onChange={setLessonForm}
        />
      )}

      <DeleteConfirmModal
        isOpen={deleteModal.isOpen}
        title={
          deleteModal.type === 'profession' ? t('deleteProfession') :
          deleteModal.type === 'course' ? t('deleteCourse') : t('deleteSection')
        }
        itemName={deleteModal.name}
        coursesCount={deleteModal.coursesCount}
        sectionsCount={deleteModal.sectionsCount}
        lessonsCount={deleteModal.lessonsCount}
        isDeleting={isDeleting}
        onCancel={() => setDeleteModal({ ...deleteModal, isOpen: false })}
        onConfirm={async (cascade) => {
          setIsDeleting(true);
          try {
            if (deleteModal.type === 'profession') {
              const result = await removeProfession(deleteModal.id, cascade);
              if (result.success) {
                showToast(t('professionDeleted'));
                setDeleteModal({ ...deleteModal, isOpen: false });
              }
            } else if (deleteModal.type === 'course' && deleteModal.professionId) {
              const result = await removeCourse(deleteModal.id, deleteModal.professionId, cascade);
              if (result.success) {
                showToast(t('courseDeleted'));
                setDeleteModal({ ...deleteModal, isOpen: false });
              }
            } else if (deleteModal.type === 'section' && deleteModal.courseId) {
              const result = await removeSection(deleteModal.id, deleteModal.courseId, cascade);
              if (result.success) {
                showToast(t('sectionDeleted'));
                setDeleteModal({ ...deleteModal, isOpen: false });
              }
            }
          } finally {
            setIsDeleting(false);
          }
        }}
      />
    </div>
  );
};

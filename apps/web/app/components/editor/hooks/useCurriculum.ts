import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { arrayMove } from '@dnd-kit/sortable';
import { Profession, Course, Section, Lesson } from '@/app/types';
import {
    getProfessions,
    createProfession,
    updateProfession,
    deleteProfession,
    getCourses,
    createCourse,
    updateCourse,
    deleteCourse,
    getSections,
    createSection,
    updateSection,
    deleteSection,
    getLessons,
    createLesson,
    updateLesson,
    deleteLesson,
} from '@/app/api/editor';

export const useCurriculum = () => {
    const t = useTranslations('editor');
    const [professions, setProfessions] = useState<Profession[]>([]);
    const [courses, setCourses] = useState<Course[]>([]);
    const [sections, setSections] = useState<{ [courseId: number]: Section[] }>({});
    const [lessons, setLessons] = useState<{ [sectionId: number]: Lesson[] }>({});

    const [isLoading, setIsLoading] = useState(true);
    const [isLoadingCourses, setIsLoadingCourses] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadProfessions = useCallback(async () => {
        try {
            setIsLoading(true);
            const data = await getProfessions();
            setProfessions(data.sort((a, b) => a.position - b.position));
        } catch (err) {
            setError(t('failedToLoadProfessions'));
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    }, [t]);

    const loadCourses = useCallback(async (professionId: number) => {
        try {
            setIsLoadingCourses(true);
            const data = await getCourses(professionId);
            setCourses(data.sort((a, b) => a.position - b.position));
        } catch (err) {
            setError(t('failedToLoadCourses'));
            console.error(err);
        } finally {
            setIsLoadingCourses(false);
        }
    }, [t]);

    const loadSections = useCallback(async (courseId: number) => {
        try {
            const data = await getSections(courseId);
            setSections((prev) => ({
                ...prev,
                [courseId]: data.sort((a, b) => a.position - b.position),
            }));
        } catch (err) {
            setError(t('failedToLoadSections'));
            console.error(err);
        }
    }, [t]);

    const loadLessons = useCallback(async (sectionId: number) => {
        try {
            const data = await getLessons(sectionId);
            setLessons((prev) => ({
                ...prev,
                [sectionId]: data.sort((a, b) => a.position - b.position),
            }));
        } catch (err) {
            setError(t('failedToLoadLessons'));
            console.error(err);
        }
    }, [t]);

    // Profession actions
    const addProfession = async (data: Omit<Profession, 'id'>) => {
        setIsSaving(true);
        try {
            await createProfession(data);
            await loadProfessions();
            return true;
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveProfession'));
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const editProfession = async (id: number, data: Omit<Profession, 'id'>) => {
        setIsSaving(true);
        try {
            await updateProfession(id, data);
            await loadProfessions();
            return true;
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveProfession'));
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const removeProfession = async (id: number, cascade: boolean = false) => {
        const result = await deleteProfession(id, cascade);

        if (result.success) {
            await loadProfessions();
            return { success: true };
        }

        if (result.requiresCascade) {
            return {
                success: false,
                requiresCascade: true,
                coursesCount: result.coursesCount || 0,
                sectionsCount: result.sectionsCount || 0,
                lessonsCount: result.lessonsCount || 0,
            };
        }

        setError(result.error || t('failedToDeleteProfession'));
        return { success: false };
    };

    const reorderProfessions = async (activeId: string, overId: string) => {
        const oldIndex = professions.findIndex((p) => p.id.toString() === activeId);
        const newIndex = professions.findIndex((p) => p.id.toString() === overId);

        if (oldIndex === -1 || newIndex === -1) return;

        const reordered = arrayMove(professions, oldIndex, newIndex).map((profession, index) => ({
            ...profession,
            position: index + 1,
        }));

        setProfessions(reordered);

        try {
            await Promise.all(
                reordered.map((profession) => updateProfession(profession.id, { position: profession.position }))
            );
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveProfessionOrder'));
            loadProfessions();
        }
    };

    // Course actions
    const addCourse = async (data: Omit<Course, 'id'>) => {
        setIsSaving(true);
        try {
            await createCourse(data);
            await loadCourses(data.professionId);
            return true;
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveCourse'));
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const editCourse = async (id: number, data: Omit<Course, 'id'>) => {
        setIsSaving(true);
        try {
            await updateCourse(id, data);
            await loadCourses(data.professionId);
            return true;
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveCourse'));
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const removeCourse = async (id: number, professionId: number, cascade: boolean = false) => {
        const result = await deleteCourse(id, cascade);
        
        if (result.success) {
            await loadCourses(professionId);
            return { success: true };
        }
        
        if (result.requiresCascade) {
            return {
                success: false,
                requiresCascade: true,
                sectionsCount: result.sectionsCount || 0,
                lessonsCount: result.lessonsCount || 0,
            };
        }
        
        setError(result.error || t('failedToDeleteCourse'));
        return { success: false };
    };

    const reorderCourses = async (activeId: string, overId: string) => {
        const oldIndex = courses.findIndex((c) => c.id.toString() === activeId);
        const newIndex = courses.findIndex((c) => c.id.toString() === overId);

        if (oldIndex === -1 || newIndex === -1) return;

        const reordered = arrayMove(courses, oldIndex, newIndex).map((course, index) => ({
            ...course,
            position: index + 1,
        }));

        setCourses(reordered);

        try {
            await Promise.all(
                reordered.map((course) => updateCourse(course.id, { position: course.position }))
            );
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveCourseOrder'));
            // Reload to revert changes
            if (courses.length > 0 && courses[0]) {
                loadCourses(courses[0].professionId);
            }
        }
    };

    // Section actions
    const addSection = async (data: Omit<Section, 'id'>) => {
        setIsSaving(true);
        try {
            await createSection(data);
            await loadSections(data.courseId);
            return true;
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveSection'));
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const editSection = async (id: number, data: Omit<Section, 'id'>) => {
        setIsSaving(true);
        try {
            await updateSection(id, data);
            await loadSections(data.courseId);
            return true;
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveSection'));
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const removeSection = async (id: number, courseId: number, cascade: boolean = false) => {
        const result = await deleteSection(id, cascade);
        
        if (result.success) {
            await loadSections(courseId);
            return { success: true };
        }
        
        if (result.requiresCascade) {
            return {
                success: false,
                requiresCascade: true,
                lessonsCount: result.lessonsCount || 0,
            };
        }
        
        setError(result.error || t('failedToDeleteSection'));
        return { success: false };
    };

    const reorderSections = async (courseId: number, activeId: string, overId: string) => {
        const courseSections = sections[courseId];
        if (!courseSections) return;

        const oldIndex = courseSections.findIndex((s) => s.id.toString() === activeId);
        const newIndex = courseSections.findIndex((s) => s.id.toString() === overId);

        if (oldIndex === -1 || newIndex === -1) return;

        const reordered = arrayMove(courseSections, oldIndex, newIndex).map((section, index) => ({
            ...section,
            position: index + 1,
        }));

        setSections((prev) => ({
            ...prev,
            [courseId]: reordered,
        }));

        try {
            await Promise.all(
                reordered.map((section) => updateSection(section.id, { position: section.position }))
            );
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveSectionOrder'));
            loadSections(courseId);
        }
    };

    // Lesson actions
    const addLesson = async (data: Omit<Lesson, 'id'>) => {
        setIsSaving(true);
        try {
            await createLesson(data);
            await loadLessons(data.sectionId);
            return true;
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveLesson'));
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const editLesson = async (id: number, data: Omit<Lesson, 'id'>) => {
        setIsSaving(true);
        try {
            await updateLesson(id, data);
            await loadLessons(data.sectionId);
            return true;
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveLesson'));
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const reorderLessons = async (sectionId: number, activeId: string, overId: string) => {
        const sectionLessons = lessons[sectionId];
        if (!sectionLessons) return;

        const oldIndex = sectionLessons.findIndex((l) => l.id.toString() === activeId);
        const newIndex = sectionLessons.findIndex((l) => l.id.toString() === overId);

        if (oldIndex === -1 || newIndex === -1) return;

        const reordered = arrayMove(sectionLessons, oldIndex, newIndex).map((lesson, index) => ({
            ...lesson,
            position: index + 1,
        }));

        setLessons((prev) => ({
            ...prev,
            [sectionId]: reordered,
        }));

        try {
            // Skip next-chain rebuild for all but the last update
            await Promise.all(
                reordered.map((lesson, i) =>
                    updateLesson(lesson.id, { position: lesson.position }, {
                        skipRebuild: i < reordered.length - 1,
                    })
                )
            );
        } catch (err) {
            console.error(err);
            setError(t('failedToSaveLessonOrder'));
            loadLessons(sectionId);
        }
    };

    const removeLesson = async (id: number, sectionId: number) => {
        try {
            await deleteLesson(id);
            await loadLessons(sectionId);
            return true;
        } catch (err) {
            console.error(err);
            setError(t('failedToDeleteLesson'));
            return false;
        }
    };

    useEffect(() => {
        loadProfessions();
    }, [loadProfessions]);

    return {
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
    };
};

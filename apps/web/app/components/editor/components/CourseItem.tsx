import React from 'react';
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
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Edit2, Trash2, ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { Course, Section, Lesson } from '@/app/types';
import { SectionItem } from './SectionItem';

interface CourseItemProps {
    course: Course;
    isExpanded: boolean;
    sections: Section[];
    onExpand: () => void;
    onEdit: () => void;
    onDelete: () => void;
    onAddSection: () => void;
    expandedSection: number | null;
    lessons: { [sectionId: number]: Lesson[] };
    onSectionExpand: (sectionId: number) => void;
    onEditSection: (section: Section) => void;
    onDeleteSection: (sectionId: number) => void;
    onAddLesson: (sectionId: number) => void;
    onEditLesson: (lesson: Lesson) => void;
    onDeleteLesson: (lessonId: number, sectionId: number) => void;
    onSectionReorder: (event: DragEndEvent) => void;
    onLessonReorder: (sectionId: number, event: DragEndEvent) => void;
}

export const CourseItem: React.FC<CourseItemProps> = ({
    course,
    isExpanded,
    sections,
    onExpand,
    onEdit,
    onDelete,
    onAddSection,
    expandedSection,
    lessons,
    onSectionExpand,
    onEditSection,
    onDeleteSection,
    onAddLesson,
    onEditLesson,
    onDeleteLesson,
    onSectionReorder,
    onLessonReorder,
}) => {
    const t = useTranslations('editor');
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: course.id.toString() });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
    };

    const sectionSensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: { distance: 6 },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleSectionDragEnd = (event: DragEndEvent) => {
        onSectionReorder(event);
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="bg-[var(--cosmic-bg-card)]/70 border border-slate-700/50 rounded-lg overflow-hidden"
            {...attributes}
            data-testid={`course-item-${course.title}`}
        >
            <div
                className="p-3 flex items-center justify-between cursor-pointer hover:bg-slate-800/50 transition-colors"
                onClick={onExpand}
            >
                <div className="flex items-center gap-3">
                    <div
                        {...listeners}
                        onClick={(e) => e.stopPropagation()}
                        className="cursor-grab active:cursor-grabbing text-slate-500 hover:text-slate-300"
                    >
                        <GripVertical className="w-4 h-4" />
                    </div>
                    <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${course.isActive ? 'bg-green-400' : 'bg-slate-600'}`} title={course.isActive ? t('active') : t('inactive')} />
                        <span className="font-medium text-slate-200">{course.title}</span>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                            e.stopPropagation();
                            onEdit();
                        }}
                        aria-label={t('edit')}
                        data-testid="edit-course-button"
                    >
                        <Edit2 className="w-3 h-3" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                            e.stopPropagation();
                            onDelete();
                        }}
                        aria-label={t('delete')}
                        data-testid="delete-course-button"
                    >
                        <Trash2 className="w-3 h-3 text-red-400" />
                    </Button>
                    <ChevronRight
                        className={`w-4 h-4 text-slate-400 transition-transform ${isExpanded ? 'rotate-90' : ''
                            }`}
                    />
                </div>
            </div>

            {isExpanded && (
                <div className="border-t border-slate-700/50 bg-[var(--cosmic-bg)]/30 p-3 space-y-2">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-slate-400 uppercase">{t('sections')}</span>
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={onAddSection}
                            className="flex items-center gap-1 text-xs"
                        >
                            <Plus className="w-3 h-3" />
                            {t('addSection')}
                        </Button>
                    </div>

                    <DndContext
                        sensors={sectionSensors}
                        collisionDetection={closestCenter}
                        onDragEnd={handleSectionDragEnd}
                    >
                        <SortableContext
                            items={sections.map((section) => section.id.toString())}
                            strategy={verticalListSortingStrategy}
                        >
                            {sections.map((section) => (
                                <SectionItem
                                    key={section.id}
                                    section={section}
                                    isExpanded={expandedSection === section.id}
                                    lessons={lessons[section.id] || []}
                                    onExpand={() => onSectionExpand(section.id)}
                                    onEdit={() => onEditSection(section)}
                                    onDelete={() => onDeleteSection(section.id)}
                                    onAddLesson={() => onAddLesson(section.id)}
                                    onEditLesson={onEditLesson}
                                    onDeleteLesson={(lessonId) => onDeleteLesson(lessonId, section.id)}
                                    onLessonReorder={(event) => onLessonReorder(section.id, event)}
                                />
                            ))}
                        </SortableContext>
                    </DndContext>
                </div>
            )}
        </div>
    );
};

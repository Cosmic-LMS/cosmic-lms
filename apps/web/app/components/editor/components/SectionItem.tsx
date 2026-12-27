import React from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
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
import { GripVertical, Edit2, Trash2, ChevronRight, Plus, FileEdit } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { Section, Lesson } from '@/app/types';

interface SectionItemProps {
    section: Section;
    isExpanded: boolean;
    lessons: Lesson[];
    onExpand: () => void;
    onEdit: () => void;
    onDelete: () => void;
    onAddLesson: () => void;
    onEditLesson: (lesson: Lesson) => void;
    onDeleteLesson: (lessonId: number) => void;
    onLessonReorder: (event: DragEndEvent) => void;
}

const SortableLessonItem: React.FC<{
    lesson: Lesson;
    onEditLesson: (lesson: Lesson) => void;
    onDeleteLesson: (lessonId: number) => void;
}> = ({ lesson, onEditLesson, onDeleteLesson }) => {
    const t = useTranslations('editor');
    const router = useRouter();
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: lesson.id.toString() });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="flex items-center justify-between p-2 bg-slate-800/30 rounded hover:bg-slate-700/30 transition-colors"
            data-testid={`lesson-item-${lesson.title}`}
            {...attributes}
        >
            <div className="flex items-center gap-2">
                <div
                    {...listeners}
                    className="cursor-grab active:cursor-grabbing text-slate-600 hover:text-slate-300"
                >
                    <GripVertical className="w-3 h-3" />
                </div>
                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${lesson.isActive ? 'bg-green-400' : 'bg-slate-600'}`} title={lesson.isActive ? t('active') : t('inactive')} />
                <span className="text-xs text-slate-300">{lesson.title}</span>
                <span className="text-xs px-1.5 py-0.5 rounded bg-slate-700 text-slate-400">
                    {lesson.type === 'lesson' ? t('lessonType') : t('assignmentType')}
                </span>
            </div>
            <div className="flex items-center gap-1">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => router.push(`/editor/lesson/${lesson.id}`)}
                    aria-label={t('editContent')}
                    data-testid="edit-lesson-content-button"
                    title={t('editContent')}
                >
                    <FileEdit className="w-3 h-3 text-indigo-400" />
                </Button>
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onEditLesson(lesson)}
                    aria-label={t('edit')}
                    data-testid="edit-lesson-button"
                >
                    <Edit2 className="w-3 h-3" />
                </Button>
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onDeleteLesson(lesson.id)}
                    aria-label={t('delete')}
                    data-testid="delete-lesson-button"
                >
                    <Trash2 className="w-3 h-3 text-red-400" />
                </Button>
            </div>
        </div>
    );
};

export const SectionItem: React.FC<SectionItemProps> = ({
    section,
    isExpanded,
    lessons,
    onExpand,
    onEdit,
    onDelete,
    onAddLesson,
    onEditLesson,
    onDeleteLesson,
    onLessonReorder,
}) => {
    const t = useTranslations('editor');
    const router = useRouter();

    const lessonSensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: section.id.toString() });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.7 : 1,
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="bg-slate-800/50 border border-slate-700/30 rounded-lg overflow-hidden"
            {...attributes}
            data-testid={`section-item-${section.title}`}
        >
            <div
                className="p-2 flex items-center justify-between cursor-pointer hover:bg-slate-700/30 transition-colors"
                onClick={onExpand}
            >
                <div className="flex items-center gap-2">
                    <div
                        {...listeners}
                        onClick={(e) => e.stopPropagation()}
                        className="cursor-grab active:cursor-grabbing text-slate-500 hover:text-slate-300"
                    >
                        <GripVertical className="w-3 h-3" />
                    </div>
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${section.isActive ? 'bg-green-400' : 'bg-slate-600'}`} title={section.isActive ? t('active') : t('inactive')} />
                    <span className="text-sm text-slate-200">{section.title}</span>
                </div>
                <div className="flex items-center gap-1">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                            e.stopPropagation();
                            onEdit();
                        }}
                        aria-label={t('edit')}
                        data-testid="edit-section-button"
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
                        data-testid="delete-section-button"
                    >
                        <Trash2 className="w-3 h-3 text-red-400" />
                    </Button>
                    <ChevronRight
                        className={`w-3 h-3 text-slate-400 transition-transform ${isExpanded ? 'rotate-90' : ''
                            }`}
                    />
                </div>
            </div>

            {isExpanded && (
                <div className="border-t border-slate-700/30 bg-[var(--cosmic-bg-card)]/30 p-2 space-y-1">
                    <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-slate-500 uppercase">{t('lessons')}</span>
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={onAddLesson}
                            className="flex items-center gap-1 text-xs"
                        >
                            <Plus className="w-2 h-2" />
                            {t('addLesson')}
                        </Button>
                    </div>

                    <DndContext
                        sensors={lessonSensors}
                        collisionDetection={closestCenter}
                        onDragEnd={onLessonReorder}
                    >
                        <SortableContext
                            items={lessons.map((l) => l.id.toString())}
                            strategy={verticalListSortingStrategy}
                        >
                            {lessons.map((lesson) => (
                                <SortableLessonItem
                                    key={lesson.id}
                                    lesson={lesson}
                                    onEditLesson={onEditLesson}
                                    onDeleteLesson={onDeleteLesson}
                                />
                            ))}
                        </SortableContext>
                    </DndContext>
                </div>
            )}
        </div>
    );
};

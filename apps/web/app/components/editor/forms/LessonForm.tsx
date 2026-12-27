import React from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2, FileEdit } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { Lesson } from '@/app/types';
import { EditorModal } from '../components/EditorModal';

interface LessonFormProps {
    isOpen: boolean;
    isEditing: boolean;
    isSaving: boolean;
    formData: Omit<Lesson, 'id'>;
    lessonId?: number;
    onClose: () => void;
    onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
    onChange: (data: Omit<Lesson, 'id'>) => void;
}

export const LessonForm: React.FC<LessonFormProps> = ({
    isOpen,
    isEditing,
    isSaving,
    formData,
    lessonId,
    onClose,
    onSubmit,
    onChange,
}) => {
    const t = useTranslations('editor');
    const router = useRouter();

    if (!isOpen) return null;

    const handleOpenFullEditor = () => {
        if (lessonId) {
            router.push(`/editor/lesson/${lessonId}`);
        }
    };

    return (
        <EditorModal
            title={isEditing ? t('editLesson') : t('createLesson')}
            onClose={onClose}
            isSaving={isSaving}
        >
            <form onSubmit={onSubmit} className="space-y-4">
                {/* Title */}
                <div>
                    <label htmlFor="lesson-title" className="text-sm text-slate-300">{t('titleLabel')}</label>
                    <input
                        id="lesson-title"
                        type="text"
                        className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        value={formData.title}
                        onChange={(e) => onChange({ ...formData, title: e.target.value })}
                        required
                        autoFocus
                    />
                </div>

                {/* Lesson Type */}
                <div>
                    <label htmlFor="lesson-type" className="text-sm text-slate-300">{t('typeLabel')}</label>
                    <select
                        id="lesson-type"
                        className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        value={formData.type}
                        onChange={(e) => onChange({ ...formData, type: e.target.value })}
                    >
                        <option value="lesson">{t('lessonType')}</option>
                        <option value="task">{t('assignmentType')}</option>
                    </select>
                </div>

                {/* Active */}
                <div className="flex items-center gap-3">
                    <input
                        id="lesson-active"
                        type="checkbox"
                        checked={formData.isActive}
                        onChange={(e) => onChange({ ...formData, isActive: e.target.checked })}
                        className="w-4 h-4 rounded bg-slate-800 border-slate-600 text-indigo-500 focus:ring-indigo-500"
                    />
                    <label htmlFor="lesson-active" className="text-sm text-slate-300">{t('isActiveLabel')}</label>
                </div>

                {/* Buttons */}
                <div className="flex justify-between items-center pt-2">
                    {/* Full Editor Button (only when editing) */}
                    {isEditing && lessonId && (
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={handleOpenFullEditor}
                            className="flex items-center gap-2"
                        >
                            <FileEdit className="w-4 h-4" />
                            {t('editContent')}
                        </Button>
                    )}
                    
                    <div className={`flex gap-3 ${!isEditing || !lessonId ? 'ml-auto' : ''}`}>
                        <Button type="button" variant="ghost" onClick={onClose}>
                            {t('cancel')}
                        </Button>
                        <Button type="submit" disabled={isSaving} className="flex items-center gap-2">
                            {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                            {t('save')}
                        </Button>
                    </div>
                </div>
            </form>
        </EditorModal>
    );
};

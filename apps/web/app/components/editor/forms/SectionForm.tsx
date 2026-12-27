import React from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { Section } from '@/app/types';
import { EditorModal } from '../components/EditorModal';

interface SectionFormProps {
    isOpen: boolean;
    isEditing: boolean;
    isSaving: boolean;
    formData: Omit<Section, 'id'>;
    onClose: () => void;
    onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
    onChange: (data: Omit<Section, 'id'>) => void;
}

export const SectionForm: React.FC<SectionFormProps> = ({
    isOpen,
    isEditing,
    isSaving,
    formData,
    onClose,
    onSubmit,
    onChange,
}) => {
    const t = useTranslations('editor');

    if (!isOpen) return null;

    return (
        <EditorModal
            title={isEditing ? t('editSection') : t('createSection')}
            onClose={onClose}
            isSaving={isSaving}
        >
            <form onSubmit={onSubmit} className="space-y-4">
                <div>
                    <label htmlFor="section-title" className="text-sm text-slate-300">{t('titleLabel')}</label>
                    <input
                        id="section-title"
                        type="text"
                        className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white"
                        value={formData.title}
                        onChange={(e) => onChange({ ...formData, title: e.target.value })}
                        required
                    />
                </div>
                <div>
                    <label htmlFor="section-position" className="text-sm text-slate-300">{t('positionLabel')}</label>
                    <input
                        id="section-position"
                        type="number"
                        min={1}
                        className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white"
                        value={formData.position}
                        onChange={(e) => onChange({ ...formData, position: Number(e.target.value) })}
                    />
                </div>
                <div className="flex items-center gap-3">
                    <label htmlFor="section-active" className="text-sm text-slate-300">{t('isActiveLabel')}</label>
                    <input
                        id="section-active"
                        type="checkbox"
                        checked={formData.isActive}
                        onChange={(e) => onChange({ ...formData, isActive: e.target.checked })}
                    />
                </div>
                <div className="flex justify-end gap-3">
                    <Button type="button" variant="ghost" onClick={onClose}>
                        {t('cancel')}
                    </Button>
                    <Button type="submit" disabled={isSaving} className="flex items-center gap-2">
                        {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                        {t('save')}
                    </Button>
                </div>
            </form>
        </EditorModal>
    );
};

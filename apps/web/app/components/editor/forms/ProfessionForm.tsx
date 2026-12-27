import React from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { Profession } from '@/app/types';
import { EditorModal } from '../components/EditorModal';

interface ProfessionFormProps {
    isOpen: boolean;
    isEditing: boolean;
    isSaving: boolean;
    formData: Omit<Profession, 'id'>;
    onClose: () => void;
    onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
    onChange: (data: Omit<Profession, 'id'>) => void;
}

export const ProfessionForm: React.FC<ProfessionFormProps> = ({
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
            title={isEditing ? t('editProfession') : t('createProfession')}
            onClose={onClose}
            isSaving={isSaving}
        >
            <form onSubmit={onSubmit} className="space-y-4">
                <div>
                    <label htmlFor="profession-title" className="text-sm text-slate-300">{t('titleLabel')}</label>
                    <input
                        id="profession-title"
                        type="text"
                        className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white"
                        value={formData.title}
                        onChange={(e) => onChange({ ...formData, title: e.target.value })}
                        required
                    />
                </div>
                <div>
                    <label htmlFor="profession-slug" className="text-sm text-slate-300">{t('slugLabel')}</label>
                    <input
                        id="profession-slug"
                        type="text"
                        className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white"
                        value={formData.slug}
                        onChange={(e) => onChange({ ...formData, slug: e.target.value })}
                        required
                    />
                </div>
                <div>
                    <label htmlFor="profession-description" className="text-sm text-slate-300">{t('descriptionLabel')}</label>
                    <textarea
                        id="profession-description"
                        className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white"
                        value={formData.description}
                        onChange={(e) => onChange({ ...formData, description: e.target.value })}
                        rows={3}
                    />
                </div>
                <div className="flex items-center gap-3">
                    <label htmlFor="profession-active" className="text-sm text-slate-300">{t('isActiveLabel')}</label>
                    <input
                        id="profession-active"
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

import React, { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, ChevronDown } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { ImageUploadInput } from '@/app/components/ui/ImageUploadInput';
import { Tooltip } from '@/app/components/ui/Tooltip';
import { Course } from '@/app/types';
import { EditorModal } from '../components/EditorModal';

interface CourseFormProps {
    isOpen: boolean;
    isEditing: boolean;
    isSaving: boolean;
    formData: Omit<Course, 'id'>;
    courseId?: number;
    onClose: () => void;
    onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
    onChange: (data: Omit<Course, 'id'>) => void;
}

export const CourseForm: React.FC<CourseFormProps> = ({
    isOpen,
    isEditing,
    isSaving,
    formData,
    courseId,
    onClose,
    onSubmit,
    onChange,
}) => {
    const t = useTranslations('editor');

    if (!isOpen) return null;

    return (
        <EditorModal
            title={isEditing ? t('editCourse') : t('createCourse')}
            onClose={onClose}
            isSaving={isSaving}
        >
            <form onSubmit={onSubmit} className="space-y-4">
                <div>
                    <label htmlFor="course-title" className="text-sm text-slate-300">{t('titleLabel')}</label>
                    <input
                        id="course-title"
                        type="text"
                        className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white placeholder:text-slate-500"
                        placeholder={t('titlePlaceholder')}
                        value={formData.title}
                        onChange={(e) => onChange({ ...formData, title: e.target.value })}
                        required
                    />
                </div>
                <div>
                    <div className="flex items-center">
                        <label htmlFor="course-description" className="text-sm text-slate-300">{t('descriptionLabel')}</label>
                        <Tooltip text={t('descriptionHint')} />
                    </div>
                    <textarea
                        id="course-description"
                        className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white placeholder:text-slate-500"
                        placeholder={t('descriptionPlaceholder')}
                        value={formData.description}
                        onChange={(e) => onChange({ ...formData, description: e.target.value })}
                        rows={3}
                    />
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <div className="flex items-center">
                            <label htmlFor="course-slug" className="text-sm text-slate-300">{t('slugLabel')}</label>
                            <Tooltip text={t('slugHint')} />
                        </div>
                        <input
                            id="course-slug"
                            type="text"
                            className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white placeholder:text-slate-500"
                            placeholder={t('slugPlaceholder')}
                            value={formData.slug}
                            onChange={(e) => onChange({ ...formData, slug: e.target.value })}
                            required
                        />
                    </div>
                    <div>
                        <div className="flex items-center">
                            <label htmlFor="course-position" className="text-sm text-slate-300">{t('positionLabel')}</label>
                            <Tooltip text={t('positionHint')} />
                        </div>
                        <input
                            id="course-position"
                            type="number"
                            min={1}
                            className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white"
                            value={formData.position}
                            onChange={(e) => onChange({ ...formData, position: Number(e.target.value) })}
                        />
                    </div>
                </div>
                <div>
                    <label className="text-sm text-slate-300 block mb-2">{t('courseLogo')}</label>
                    <ImageUploadInput
                        value={formData.logoUrl || ''}
                        onChange={(url) => onChange({ ...formData, logoUrl: url })}
                        entityType="course"
                        entityId={courseId ? String(courseId) : 'new'}
                        field="logoUrl"
                    />
                </div>
                <div className="flex items-center gap-3">
                    <label htmlFor="course-active" className="text-sm text-slate-300">{t('isActiveLabel')}</label>
                    <input
                        id="course-active"
                        type="checkbox"
                        checked={formData.isActive}
                        onChange={(e) => onChange({ ...formData, isActive: e.target.checked })}
                    />
                </div>
                <div className="flex items-center gap-3">
                    <label htmlFor="course-public" className="text-sm text-slate-300">{t('isPublicLabel')}</label>
                    <input
                        id="course-public"
                        type="checkbox"
                        checked={formData.isPublic || false}
                        onChange={(e) => onChange({ ...formData, isPublic: e.target.checked })}
                    />
                    <Tooltip text={t('isPublicHint')} />
                </div>
                <details className="group rounded-lg bg-slate-800/40">
                    <summary className="flex items-center gap-2 cursor-pointer list-none px-3 py-2.5 text-sm text-slate-400 hover:text-slate-200 transition-colors [&::-webkit-details-marker]:hidden">
                        <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180 shrink-0" />
                        {t('additionalSettings')}
                    </summary>
                    <div className="px-3 pb-3 pt-0.5 space-y-4">
                        <div>
                            <div className="flex items-center">
                                <label htmlFor="course-landing-url" className="text-sm text-slate-300">{t('landingUrlLabel')}</label>
                                <Tooltip text={t('landingUrlHint')} />
                            </div>
                            <input
                                id="course-landing-url"
                                type="url"
                                className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-white placeholder:text-slate-500"
                                placeholder={t('landingUrlPlaceholder')}
                                value={(formData.metadata?.landingUrl as string) || ''}
                                onChange={(e) => onChange({
                                    ...formData,
                                    metadata: { ...formData.metadata, landingUrl: e.target.value || undefined },
                                })}
                            />
                        </div>

                        {/* Pricing — loaded from payments plugin */}
                        <PricingSection formData={formData} onChange={onChange} t={t} />
                    </div>
                </details>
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


/** Pricing section — loads PricingFields from payments plugin */
function PricingSection({ formData, onChange, t }: {
    formData: Omit<Course, 'id'>;
    onChange: (data: Omit<Course, 'id'>) => void;
    t: (key: string) => string;
}) {
    const [Fields, setFields] = useState<React.ComponentType<any> | null>(null);
    useEffect(() => {
        import(`@payments/web/components/PricingFields`)
            .then(mod => setFields(() => mod.PricingFields))
            .catch(() => {});
    }, []);

    if (!Fields) return null;

    const pricing = (formData.metadata?.pricing as any) || {};

    return (
        <div className="border-t border-slate-700/50 pt-4">
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center">
                    <label className="text-sm font-medium text-slate-300">{t('pricingSection')}</label>
                    <Tooltip text={t('enablePricingHint')} />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-xs text-slate-400">{t('enablePricing')}</span>
                    <input
                        type="checkbox"
                        checked={pricing.enabled || false}
                        onChange={(e) => onChange({
                            ...formData,
                            metadata: {
                                ...formData.metadata,
                                pricing: { ...pricing, enabled: e.target.checked },
                            },
                        })}
                    />
                </label>
            </div>
            {pricing.enabled && (
                <Fields
                    pricing={pricing}
                    onUpdate={(updates: Record<string, any>) => onChange({
                        ...formData,
                        metadata: { ...formData.metadata, pricing: { ...pricing, ...updates } },
                    })}
                    t={t}
                />
            )}
        </div>
    );
}

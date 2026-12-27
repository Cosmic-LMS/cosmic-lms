'use client';

import React, { useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface DeleteConfirmModalProps {
    isOpen: boolean;
    title: string;
    itemName: string;
    coursesCount?: number;
    sectionsCount?: number;
    lessonsCount?: number;
    onConfirm: (cascade: boolean) => void;
    onCancel: () => void;
    isDeleting?: boolean;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
    isOpen,
    title,
    itemName,
    coursesCount = 0,
    sectionsCount = 0,
    lessonsCount = 0,
    onConfirm,
    onCancel,
    isDeleting = false,
}) => {
    const t = useTranslations('editor');
    const [cascadeConfirmed, setCascadeConfirmed] = useState(false);

    const hasLinkedItems = coursesCount > 0 || sectionsCount > 0 || lessonsCount > 0;

    if (!isOpen) return null;

    const handleConfirm = () => {
        if (hasLinkedItems && !cascadeConfirmed) {
            return;
        }
        onConfirm(cascadeConfirmed);
    };

    const handleClose = () => {
        setCascadeConfirmed(false);
        onCancel();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div data-testid="delete-confirm-modal" className="w-full max-w-md rounded-2xl bg-[var(--cosmic-bg-card)] p-6 shadow-2xl border border-slate-700/50">
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-full bg-red-500/20">
                            <AlertTriangle className="w-5 h-5 text-red-400" />
                        </div>
                        <h3 className="text-lg font-semibold text-white">{title}</h3>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={isDeleting}
                        className="text-slate-400 hover:text-white transition"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="space-y-4">
                    <p className="text-slate-300">
                        {t('deleteConfirmMessage', { name: itemName })}
                    </p>

                    {hasLinkedItems && (
                        <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30">
                            <p className="text-amber-300 text-sm mb-3">
                                {t('linkedItemsWarning')}
                            </p>
                            <ul className="text-sm text-slate-300 space-y-1 mb-4">
                                {coursesCount > 0 && (
                                    <li>• {t('coursesToDelete', { count: coursesCount })}</li>
                                )}
                                {sectionsCount > 0 && (
                                    <li>• {t('sectionsToDelete', { count: sectionsCount })}</li>
                                )}
                                {lessonsCount > 0 && (
                                    <li>• {t('lessonsToDelete', { count: lessonsCount })}</li>
                                )}
                            </ul>
                            <label className="flex items-start gap-3 cursor-pointer group">
                                <input
                                    type="checkbox"
                                    checked={cascadeConfirmed}
                                    onChange={(e) => setCascadeConfirmed(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-slate-800 text-red-500 focus:ring-red-500 focus:ring-offset-slate-900"
                                />
                                <span className="text-sm text-slate-300 group-hover:text-white transition">
                                    {t('confirmCascadeDelete')}
                                </span>
                            </label>
                        </div>
                    )}

                    <div className="flex gap-3 pt-2">
                        <button
                            type="button"
                            onClick={handleClose}
                            disabled={isDeleting}
                            className="flex-1 px-4 py-2 rounded-lg bg-slate-700 text-white hover:bg-slate-600 transition disabled:opacity-50"
                        >
                            {t('cancel')}
                        </button>
                        <button
                            type="button"
                            onClick={handleConfirm}
                            disabled={isDeleting || (hasLinkedItems && !cascadeConfirmed)}
                            className="flex-1 px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-500 transition disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isDeleting ? t('deleting') : t('delete')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

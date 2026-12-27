import React from 'react';
import { X } from 'lucide-react';

interface EditorModalProps {
    title: string;
    onClose: () => void;
    isSaving: boolean;
    children: React.ReactNode;
}

export const EditorModal: React.FC<EditorModalProps> = ({ title, onClose, isSaving, children }) => {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-xl rounded-2xl bg-[var(--cosmic-bg-card)] p-6 shadow-2xl border border-slate-700/50">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold text-white">{title}</h3>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSaving}
                        className="text-slate-400 hover:text-white transition"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
};

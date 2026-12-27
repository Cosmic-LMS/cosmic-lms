'use client';

import { Loader2, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface ProcessingPlaceholderProps {
  onDelete: () => void;
}

export function ProcessingPlaceholder({ onDelete }: ProcessingPlaceholderProps) {
  const t = useTranslations('editor');

  return (
    <div className="mt-4 rounded-lg bg-slate-800 border border-slate-700 p-8 text-center relative group">
      <Loader2 className="w-12 h-12 mx-auto mb-4 text-purple-400 animate-spin" />
      <p className="text-slate-300 mb-2">{t('videoUpload.processingTitle')}</p>
      <p className="text-slate-500 text-sm">{t('videoUpload.processingHint')}</p>

      {/* Delete button - cancel processing */}
      <button
        type="button"
        onClick={onDelete}
        className="absolute top-2 right-2 p-2 bg-red-500/80 hover:bg-red-500 rounded-lg text-white opacity-0 group-hover:opacity-100 transition-opacity"
        title={t('videoUpload.delete')}
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
}

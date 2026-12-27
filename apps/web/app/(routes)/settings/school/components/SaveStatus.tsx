'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Check, AlertCircle } from 'lucide-react';

interface SaveStatusProps {
  status: 'idle' | 'saving' | 'saved' | 'error';
}

export function SaveStatus({ status }: SaveStatusProps) {
  const tSettings = useTranslations('settings');

  if (status === 'idle') return null;

  return (
    <div
      className={`flex items-center gap-2 px-4 py-2 rounded-lg ${
        status === 'saving'
          ? 'bg-slate-800 text-slate-300'
          : status === 'saved'
          ? 'bg-emerald-900/50 text-emerald-400'
          : 'bg-red-900/50 text-red-400'
      }`}
    >
      {status === 'saving' && <Loader2 className="w-4 h-4 animate-spin" />}
      {status === 'saved' && <Check className="w-4 h-4" />}
      {status === 'error' && <AlertCircle className="w-4 h-4" />}
      <span className="text-sm">
        {status === 'saving' && tSettings('school.saving')}
        {status === 'saved' && tSettings('school.saved')}
        {status === 'error' && tSettings('school.error')}
      </span>
    </div>
  );
}

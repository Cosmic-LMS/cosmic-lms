'use client';

import React, { useRef, useCallback } from 'react';
import { Video } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface UploadDropzoneProps {
  onFileSelect: (file: File) => void;
  disabled?: boolean;
}

export function UploadDropzone({ onFileSelect, disabled }: UploadDropzoneProps) {
  const t = useTranslations('editor');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        onFileSelect(file);
      }
    },
    [onFileSelect]
  );

  const handleClick = useCallback(() => {
    if (!disabled) {
      fileInputRef.current?.click();
    }
  }, [disabled]);

  return (
    <div
      onClick={handleClick}
      className={`border-2 border-dashed border-slate-700 rounded-lg p-8 text-center transition-colors ${
        disabled
          ? 'opacity-50 cursor-not-allowed'
          : 'cursor-pointer hover:border-indigo-500/50 hover:bg-slate-800/50'
      }`}
    >
      <Video className="w-12 h-12 mx-auto mb-4 text-slate-500" />
      <p className="text-slate-300 mb-2">{t('videoUpload.dropzone')}</p>
      <p className="text-slate-500 text-sm">{t('videoUpload.formats')}</p>
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleChange}
        className="hidden"
        disabled={disabled}
      />
    </div>
  );
}

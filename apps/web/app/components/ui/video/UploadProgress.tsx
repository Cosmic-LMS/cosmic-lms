'use client';

import { Loader2, CheckCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';

export type UploadState = 'idle' | 'creating' | 'uploading' | 'encoding' | 'complete' | 'error';

interface UploadProgressProps {
  uploadState: UploadState;
  uploadProgress: number;
  onCancel: () => void;
}

export function UploadProgress({
  uploadState,
  uploadProgress,
  onCancel,
}: UploadProgressProps) {
  const t = useTranslations('editor');

  if (uploadState === 'idle' || uploadState === 'error') return null;

  return (
    <div className="mt-4 space-y-2">
      {/* Progress bar */}
      <div className="w-full h-2 bg-slate-700 rounded-full overflow-hidden">
        {uploadState === 'encoding' ? (
          // Animated indeterminate progress for encoding (Bunny doesn't give accurate %)
          <div className="h-full bg-purple-500 animate-pulse w-full" />
        ) : (
          <div
            className={`h-full transition-all duration-300 ${
              uploadState === 'complete' ? 'bg-green-500' : 'bg-indigo-500'
            }`}
            style={{ width: `${uploadProgress}%` }}
          />
        )}
      </div>

      {/* Status text */}
      <div className="flex items-center justify-between text-sm">
        <span className="text-slate-400 flex items-center gap-2">
          {uploadState === 'creating' && (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {t('videoUpload.creating')}
            </>
          )}
          {uploadState === 'uploading' && (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {t('videoUpload.uploading')} {uploadProgress}%
            </>
          )}
          {uploadState === 'encoding' && (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="flex flex-col">
                <span>{t('videoUpload.encoding')}</span>
                <span className="text-xs text-slate-500">{t('videoUpload.canLeave')}</span>
              </span>
            </>
          )}
          {uploadState === 'complete' && (
            <>
              <CheckCircle className="w-4 h-4 text-green-500" />
              {t('videoUpload.complete')}
            </>
          )}
        </span>

        {(uploadState === 'uploading' || uploadState === 'creating') && (
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-white"
          >
            {t('videoUpload.cancel')}
          </button>
        )}
      </div>
    </div>
  );
}

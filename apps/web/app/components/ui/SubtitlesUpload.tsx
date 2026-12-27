'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { planLimitMessage } from '@/app/lib/plan-limit-error';
import {
  Subtitles,
  Upload,
  X,
  Loader2,
  Check,
  AlertCircle,
  FileText,
  Link2,
} from 'lucide-react';
import { uploadFile, deleteFile, getUploadStatus } from '@/app/api/upload';

interface SubtitlesUploadProps {
  lessonId: number;
  currentSubtitlesUrl?: string;
  onSubtitlesChange: (url: string | undefined) => void;
  className?: string;
}

type Mode = 'upload' | 'url';

export function SubtitlesUpload({
  lessonId,
  currentSubtitlesUrl,
  onSubtitlesChange,
  className = '',
}: SubtitlesUploadProps) {
  const t = useTranslations('editor');

  const [storageConfigured, setStorageConfigured] = useState<boolean | null>(null);
  const [mode, setMode] = useState<Mode>('upload');
  const [urlInput, setUrlInput] = useState(currentSubtitlesUrl || '');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [uploadedFileId, setUploadedFileId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Check if storage is configured
  useEffect(() => {
    getUploadStatus()
      .then((status) => {
        setStorageConfigured(status.configured);
        // If storage not configured, default to URL mode
        if (!status.configured) {
          setMode('url');
        }
      })
      .catch(() => setStorageConfigured(false));
  }, []);

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      // Validate file type
      const validTypes = ['.vtt', '.srt', 'text/vtt', 'application/x-subrip'];
      const isValid =
        validTypes.some((type) => file.name.toLowerCase().endsWith(type)) ||
        validTypes.includes(file.type);

      if (!isValid) {
        setError(t('subtitles.invalidType'));
        return;
      }

      // Validate file size (1MB max for subtitles)
      if (file.size > 1 * 1024 * 1024) {
        setError(t('subtitles.tooLarge'));
        return;
      }

      setError(null);
      setUploading(true);
      setUploadProgress(0);

      try {
        const result = await uploadFile(
          file,
          'lesson',
          String(lessonId),
          'subtitles',
          (progress) => setUploadProgress(progress)
        );

        setUploadedFileId(result.file.id);
        onSubtitlesChange(result.file.url);
        setUrlInput(result.file.url);
      } catch (err) {
        console.error('Subtitles upload error:', err);
        setError(planLimitMessage(err, t) ?? (err instanceof Error ? err.message : t('subtitles.uploadError')));
      } finally {
        setUploading(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [lessonId, onSubtitlesChange, t]
  );

  const handleUrlChange = useCallback(
    (url: string) => {
      setUrlInput(url);
      onSubtitlesChange(url || undefined);
    },
    [onSubtitlesChange]
  );

  const handleRemove = useCallback(async () => {
    // If we uploaded the file, delete it from storage
    if (uploadedFileId) {
      try {
        await deleteFile(uploadedFileId);
      } catch (err) {
        console.warn('Failed to delete subtitles file:', err);
      }
      setUploadedFileId(null);
    }

    setUrlInput('');
    onSubtitlesChange(undefined);
    setError(null);
  }, [uploadedFileId, onSubtitlesChange]);

  const hasSubtitles = Boolean(urlInput || currentSubtitlesUrl);

  return (
    <div className={className}>
      <label className="block text-sm font-medium text-slate-300 mb-2 flex items-center gap-2">
        <Subtitles className="w-4 h-4" />
        {t('subtitles.label')}
      </label>

      {/* Current subtitles display */}
      {hasSubtitles && !uploading ? (
        <div className="flex items-center gap-2 p-3 bg-slate-800/50 border border-slate-700 rounded-lg">
          <FileText className="w-5 h-5 text-indigo-400 flex-shrink-0" />
          <span className="flex-1 text-sm text-slate-300 truncate">
            {urlInput || currentSubtitlesUrl}
          </span>
          <Check className="w-4 h-4 text-green-500 flex-shrink-0" />
          <button
            type="button"
            onClick={handleRemove}
            className="p-1 text-slate-400 hover:text-red-400 transition-colors"
            title={t('subtitles.remove')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
          {/* Mode toggle - only show if storage is configured */}
          {storageConfigured && (
            <div className="flex gap-2 mb-3">
              <button
                type="button"
                onClick={() => setMode('upload')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm transition-colors ${
                  mode === 'upload'
                    ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/50'
                    : 'bg-slate-800 text-slate-400 border border-slate-700 hover:border-slate-600'
                }`}
              >
                <Upload className="w-4 h-4" />
                {t('subtitles.uploadTab')}
              </button>
              <button
                type="button"
                onClick={() => setMode('url')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm transition-colors ${
                  mode === 'url'
                    ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/50'
                    : 'bg-slate-800 text-slate-400 border border-slate-700 hover:border-slate-600'
                }`}
              >
                <Link2 className="w-4 h-4" />
                {t('subtitles.urlTab')}
              </button>
            </div>
          )}

          {/* Upload mode */}
          {mode === 'upload' && storageConfigured && (
            <>
              {uploading ? (
                <div className="p-4 bg-slate-800/50 border border-slate-700 rounded-lg">
                  <div className="flex items-center gap-3 mb-2">
                    <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
                    <span className="text-sm text-slate-300">
                      {t('subtitles.uploading')} {uploadProgress}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border border-dashed border-slate-700 rounded-lg p-4 text-center cursor-pointer hover:border-indigo-500/50 hover:bg-slate-800/30 transition-colors"
                >
                  <Upload className="w-6 h-6 mx-auto mb-2 text-slate-500" />
                  <p className="text-sm text-slate-400">{t('subtitles.dropzone')}</p>
                  <p className="text-xs text-slate-500 mt-1">{t('subtitles.formats')}</p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".vtt,.srt,text/vtt"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </div>
              )}
            </>
          )}

          {/* URL mode (or fallback when storage not configured) */}
          {(mode === 'url' || !storageConfigured) && (
            <input
              type="text"
              value={urlInput}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder={t('subtitles.urlPlaceholder')}
              className="w-full px-4 py-3 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none text-sm"
            />
          )}

          {/* Loading state for storage check */}
          {storageConfigured === null && (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
            </div>
          )}
        </>
      )}

      {/* Error message */}
      {error && (
        <div className="mt-2 flex items-center gap-2 text-red-400 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

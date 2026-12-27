'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { planLimitMessage } from '@/app/lib/plan-limit-error';
import {
  Image as ImageIcon,
  Upload,
  X,
  Loader2,
  AlertCircle,
  Link2,
} from 'lucide-react';
import { uploadFile, deleteFile, getUploadStatus } from '@/app/api/upload';

interface ImageUploadProps {
  label?: string;
  entityType: string;
  entityId: string;
  field: string;
  currentImageUrl?: string;
  onImageChange: (url: string | undefined) => void;
  className?: string;
  maxSizeMB?: number;
}

type Mode = 'upload' | 'url';

export function ImageUpload({
  label,
  entityType,
  entityId,
  field,
  currentImageUrl,
  onImageChange,
  className = '',
  maxSizeMB = 5,
}: ImageUploadProps) {
  const t = useTranslations('editor');

  const [storageConfigured, setStorageConfigured] = useState<boolean | null>(null);
  const [mode, setMode] = useState<Mode>('upload');
  const [urlInput, setUrlInput] = useState(currentImageUrl || '');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [uploadedFileId, setUploadedFileId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(currentImageUrl || null);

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

  // Sync preview with prop changes
  useEffect(() => {
    if (currentImageUrl) {
      setPreviewUrl(currentImageUrl);
      setUrlInput(currentImageUrl);
    }
  }, [currentImageUrl]);

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      // Validate file type
      if (!file.type.startsWith('image/')) {
        setError(t('invalidFileType'));
        return;
      }

      // Validate file size
      const maxSize = maxSizeMB * 1024 * 1024;
      if (file.size > maxSize) {
        setError(t('fileTooLarge', { maxSize: maxSizeMB }));
        return;
      }

      setError(null);
      setUploading(true);
      setUploadProgress(0);

      // Create local preview
      const localPreview = URL.createObjectURL(file);
      setPreviewUrl(localPreview);

      try {
        const result = await uploadFile(
          file,
          entityType,
          entityId,
          field,
          (progress) => setUploadProgress(progress)
        );

        setUploadedFileId(result.file.id);
        onImageChange(result.file.url);
        setUrlInput(result.file.url);
        setPreviewUrl(result.file.url);

        // Revoke local preview
        URL.revokeObjectURL(localPreview);
      } catch (err) {
        console.error('Image upload error:', err);
        setError(planLimitMessage(err, t) ?? (err instanceof Error ? err.message : t('uploadFailed')));
        setPreviewUrl(currentImageUrl || null);
        URL.revokeObjectURL(localPreview);
      } finally {
        setUploading(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [entityType, entityId, field, maxSizeMB, currentImageUrl, onImageChange, t]
  );

  const handleUrlChange = useCallback(
    (url: string) => {
      setUrlInput(url);
      setPreviewUrl(url || null);
      onImageChange(url || undefined);
    },
    [onImageChange]
  );

  const handleRemove = useCallback(async () => {
    // If we uploaded the file, delete it from storage
    if (uploadedFileId) {
      try {
        await deleteFile(uploadedFileId);
      } catch (err) {
        console.warn('Failed to delete image file:', err);
      }
      setUploadedFileId(null);
    }

    setUrlInput('');
    setPreviewUrl(null);
    onImageChange(undefined);
    setError(null);
  }, [uploadedFileId, onImageChange]);

  const hasImage = Boolean(previewUrl);

  return (
    <div className={className}>
      {label && (
        <label className="block text-sm font-medium text-slate-300 mb-2 flex items-center gap-2">
          <ImageIcon className="w-4 h-4" />
          {label}
        </label>
      )}

      {/* Current image preview */}
      {hasImage && !uploading ? (
        <div className="relative group rounded-lg overflow-hidden bg-slate-800 border border-slate-700">
          <img
            src={previewUrl!}
            alt="Preview"
            className="w-full h-32 object-cover"
            onError={() => setPreviewUrl(null)}
          />
          <button
            type="button"
            onClick={handleRemove}
            className="absolute top-2 right-2 p-1.5 bg-red-500/80 hover:bg-red-500 rounded-lg text-white opacity-0 group-hover:opacity-100 transition-opacity"
            title={t('imageUpload.remove')}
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
                {t('uploadFile')}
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
                {t('pasteUrl')}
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
                      {t('uploading')} {uploadProgress}%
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
                  <ImageIcon className="w-6 h-6 mx-auto mb-2 text-slate-500" />
                  <p className="text-sm text-slate-400">{t('dragDropImage')}</p>
                  <p className="text-xs text-slate-500 mt-1">{t('maxFileSize', { size: maxSizeMB })}</p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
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
              placeholder={t('imageUrlPlaceholder')}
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

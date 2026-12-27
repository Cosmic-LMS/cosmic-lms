'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { planLimitMessage } from '@/app/lib/plan-limit-error';
import {
  Upload,
  Link,
  X,
  Loader2,
  Image as ImageIcon,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import { getUploadStatus, uploadFile, UploadStatus } from '@/app/api/upload';

interface ImageUploadInputProps {
  value: string;
  onChange: (url: string) => void;
  entityType: string;
  entityId: string;
  field: string;
  placeholder?: string;
  className?: string;
  showPreview?: boolean;
  compact?: boolean;
}

type InputMode = 'upload' | 'url';

export const ImageUploadInput: React.FC<ImageUploadInputProps> = ({
  value,
  onChange,
  entityType,
  entityId,
  field,
  placeholder,
  className = '',
  showPreview = true,
  compact = false,
}) => {
  const t = useTranslations('editor');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<InputMode>('upload');
  const [uploadStatus, setUploadStatus] = useState<UploadStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [urlInput, setUrlInput] = useState(value || '');
  const [justUploaded, setJustUploaded] = useState(false);

  // Check upload status on mount
  useEffect(() => {
    getUploadStatus()
      .then(status => {
        if (process.env.NODE_ENV === 'development') {
          console.log('[ImageUpload] Status:', status);
        }
        setUploadStatus(status);
        if (!status.configured) {
          if (process.env.NODE_ENV === 'development') {
            console.warn('[ImageUpload] Storage not configured');
          }
          setMode('url');
        }
      })
      .catch((error) => {
        console.error('[ImageUpload] Failed to check status:', error);
        setUploadStatus({ configured: false });
        setMode('url');
      })
      .finally(() => setIsLoading(false));
  }, []);

  // Sync urlInput with value prop
  useEffect(() => {
    setUrlInput(value || '');
  }, [value]);

  const handleFileSelect = useCallback(async (file: File) => {
    if (!uploadStatus?.configured) {
      setError(t('storageNotConfigured'));
      return;
    }

    // Validate file type
    const allowedTypes = uploadStatus.allowedTypes?.image || [];
    if (!allowedTypes.includes(file.type)) {
      setError(t('invalidFileType'));
      return;
    }

    // Validate file size
    const maxSize = uploadStatus.maxFileSizes?.image || 10 * 1024 * 1024;
    if (file.size > maxSize) {
      setError(t('fileTooLarge', { maxSize: Math.round(maxSize / 1024 / 1024) }));
      return;
    }

    setError(null);
    setIsUploading(true);
    setUploadProgress(0);
    setJustUploaded(false);

    try {
      const result = await uploadFile(
        file,
        entityType,
        entityId,
        field,
        (progress) => setUploadProgress(progress)
      );
      onChange(result.file.url);
      setUrlInput(result.file.url);
      setJustUploaded(true);

      // Hide success message after 5 seconds
      setTimeout(() => setJustUploaded(false), 5000);
    } catch (err) {
      setError(planLimitMessage(err, t) ?? (err instanceof Error ? err.message : t('uploadFailed')));
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  }, [uploadStatus, entityType, entityId, field, onChange, t]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  const handleUrlSubmit = useCallback(() => {
    if (urlInput.trim()) {
      onChange(urlInput.trim());
    }
  }, [urlInput, onChange]);

  const handleClear = useCallback(() => {
    onChange('');
    setUrlInput('');
    setError(null);
  }, [onChange]);

  if (isLoading) {
    return (
      <div className={`flex items-center justify-center p-4 rounded-lg bg-slate-800/50 border border-slate-700 ${className}`}>
        <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
      </div>
    );
  }

  const storageConfigured = uploadStatus?.configured ?? false;
  const hasValue = !!value;
  // Show input fields when there's no value, OR when showPreview is false (allowing replacement)
  const showInputFields = !hasValue || !showPreview;

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Mode Tabs - only show when storage is configured (both options available) */}
      {showInputFields && storageConfigured && (
      <div className="flex gap-1 p-1 bg-slate-800/50 rounded-lg">
        <button
          type="button"
          onClick={() => setMode('upload')}
          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-all
            ${mode === 'upload'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
            }`}
        >
          <Upload className="w-4 h-4" />
          {t('uploadFile')}
        </button>
        <button
          type="button"
          onClick={() => setMode('url')}
          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-all
            ${mode === 'url'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
            }`}
        >
          <Link className="w-4 h-4" />
          {t('pasteUrl')}
        </button>
      </div>
      )}

      {/* Storage not configured hint - only show URL input label */}
      {showInputFields && !storageConfigured && (
        <p className="text-xs text-slate-500">{t('pasteUrlHint')}</p>
      )}

      {/* Upload Mode - show when input fields are visible */}
      {showInputFields && mode === 'upload' && storageConfigured && (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => !isUploading && fileInputRef.current?.click()}
          className={`relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed transition-all cursor-pointer
            ${compact ? 'p-3' : 'p-6'}
            ${isDragOver
              ? 'border-indigo-500 bg-indigo-500/10'
              : 'border-slate-700 bg-slate-800/30 hover:border-slate-600 hover:bg-slate-800/50'
            }
            ${isUploading ? 'pointer-events-none' : ''}
          `}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileInputChange}
            className="hidden"
          />

          {isUploading ? (
            <div className={`flex items-center gap-3 w-full ${compact ? 'flex-row justify-center' : 'flex-col'}`}>
              <div className={`relative ${compact ? 'w-8 h-8' : 'w-12 h-12'}`}>
                <svg className={`${compact ? 'w-8 h-8' : 'w-12 h-12'} transform -rotate-90`}>
                  <circle
                    cx={compact ? '16' : '24'}
                    cy={compact ? '16' : '24'}
                    r={compact ? '12' : '20'}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={compact ? '3' : '4'}
                    className="text-slate-700"
                  />
                  <circle
                    cx={compact ? '16' : '24'}
                    cy={compact ? '16' : '24'}
                    r={compact ? '12' : '20'}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={compact ? '3' : '4'}
                    strokeDasharray={compact ? 75.4 : 125.6}
                    strokeDashoffset={(compact ? 75.4 : 125.6) - ((compact ? 75.4 : 125.6) * uploadProgress) / 100}
                    className="text-indigo-500 transition-all duration-300"
                  />
                </svg>
                <span className={`absolute inset-0 flex items-center justify-center font-medium text-white ${compact ? 'text-[10px]' : 'text-xs'}`}>
                  {uploadProgress}%
                </span>
              </div>
              <p className={`text-slate-400 ${compact ? 'text-xs' : 'text-sm'}`}>{t('uploading')}</p>
            </div>
          ) : compact ? (
            <div className="flex items-center gap-2 text-slate-400">
              <ImageIcon className="w-4 h-4" />
              <span className="text-xs">{t('dragDropImage')}</span>
            </div>
          ) : (
            <>
              <div className="p-3 rounded-full bg-slate-700/50 mb-3">
                <ImageIcon className="w-6 h-6 text-slate-400" />
              </div>
              <p className="text-sm text-slate-300 font-medium">{t('dragDropImage')}</p>
              <p className="text-xs text-slate-500 mt-1">{t('orClickToSelect')}</p>
              <p className="text-xs text-slate-600 mt-2">
                {t('maxFileSize', { size: Math.round((uploadStatus?.maxFileSizes?.image || 10485760) / 1024 / 1024) })}
              </p>
            </>
          )}
        </div>
      )}

      {/* URL Mode - show when input fields are visible */}
      {showInputFields && mode === 'url' && (
        <div className="flex gap-2">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onBlur={handleUrlSubmit}
            onKeyDown={(e) => e.key === 'Enter' && handleUrlSubmit()}
            className="flex-1 px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
            placeholder={placeholder || t('imageUrlPlaceholder')}
          />
          {urlInput && (
            <button
              type="button"
              onClick={handleClear}
              className="p-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-500/50 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="flex items-center gap-2 p-2 rounded-lg bg-red-500/10 border border-red-500/30">
          <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      {/* Success indicator for upload */}
      {justUploaded && !isUploading && !error && (
        <div className="flex items-center gap-2 p-2 rounded-lg bg-green-500/10 border border-green-500/30">
          <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
          <p className="text-sm text-green-400 truncate">{t('imageUploaded')}</p>
        </div>
      )}

      {/* Preview */}
      {showPreview && value && (
        <div className={`relative rounded-lg overflow-hidden bg-slate-800/50 ${compact ? 'h-16 w-fit max-w-full' : 'w-full'}`}>
          <img
            src={value}
            alt=""
            className={compact ? 'h-full w-auto object-contain' : 'w-full h-auto object-contain'}
            onError={(e) => {
              e.currentTarget.src = '';
              e.currentTarget.alt = t('imageLoadError');
            }}
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleClear();
            }}
            className="absolute top-1 right-1 p-1 rounded-md bg-[var(--cosmic-bg-card)]/80 text-slate-400 hover:text-red-400 transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};

export default ImageUploadInput;

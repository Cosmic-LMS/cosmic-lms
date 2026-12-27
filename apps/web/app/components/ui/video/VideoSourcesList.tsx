'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Star, StarOff, Trash2, Link2, Upload, Loader2, Plus, AlertCircle } from 'lucide-react';
import {
  type VideoSource,
  addS3VideoSource,
  addExternalVideoSource,
  removeVideoSource,
  reorderVideoSources,
} from '@/app/api/video';
import { DirectUploadError, uploadVideoDirect } from '@/lib/direct-video-upload';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

interface VideoSourcesListProps {
  lessonId: number;
  sources: VideoSource[];
  onChange: (sources: VideoSource[]) => void;
}

function kindLabel(kind: VideoSource['kind']): string {
  switch (kind) {
    case 'bunny': return 'Bunny';
    case 's3': return 'S3';
    case 'youtube': return 'YouTube';
    case 'vimeo': return 'Vimeo';
    default: return 'URL';
  }
}

export function VideoSourcesList({ lessonId, sources, onChange }: VideoSourcesListProps) {
  const t = useTranslations('editor.videoSources');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [urlDraft, setUrlDraft] = useState('');
  const [labelDraft, setLabelDraft] = useState('');

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => uploadAbortRef.current?.abort(), []);

  /** Old path: whole file through the API. Only for storage without multipart. */
  const uploadViaApi = useCallback(async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('entityType', 'lesson');
    fd.append('entityId', String(lessonId));
    fd.append('field', 'videoMirror');

    const { authFetch } = await import('@/lib/auth-fetch');
    const res = await authFetch(`${API_URL}/upload`, {
      method: 'POST',
      body: fd,
      timeoutMs: 0,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Upload failed');
    }
    const { file: uploaded } = await res.json();
    return addS3VideoSource({
      lessonId,
      url: uploaded.url,
      storageFileId: uploaded.id,
      label: file.name,
    });
  }, [lessonId]);

  const handleAddS3 = useCallback(async (file: File) => {
    setError(null);
    setBusy('s3');
    setUploadProgress(0);
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    try {
      let result: { sources: VideoSource[] };
      try {
        // Straight to the bucket in parts: no API size cap, works for GB files.
        result = await uploadVideoDirect(lessonId, file, {
          label: file.name,
          signal: controller.signal,
          onProgress: (f) => setUploadProgress(f),
        });
      } catch (e) {
        if (e instanceof DirectUploadError && e.code === 'unsupported') {
          setUploadProgress(null);
          result = await uploadViaApi(file);
        } else {
          throw e;
        }
      }
      onChange(result.sources);
    } catch (e) {
      if (!(e instanceof DirectUploadError && e.code === 'aborted')) {
        setError(e instanceof Error ? e.message : 'Failed to add source');
      }
    } finally {
      uploadAbortRef.current = null;
      setBusy(null);
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [lessonId, onChange, uploadViaApi]);

  const handleAddUrl = useCallback(async () => {
    if (!urlDraft.trim()) return;
    setError(null);
    setBusy('url');
    try {
      const result = await addExternalVideoSource({
        lessonId,
        url: urlDraft.trim(),
        label: labelDraft.trim() || undefined,
      });
      onChange(result.sources);
      setUrlDraft('');
      setLabelDraft('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add source');
    } finally {
      setBusy(null);
    }
  }, [labelDraft, lessonId, onChange, urlDraft]);

  const handleRemove = useCallback(async (sourceId: string) => {
    setError(null);
    setBusy(sourceId);
    try {
      const result = await removeVideoSource(lessonId, sourceId);
      onChange(result.sources);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove source');
    } finally {
      setBusy(null);
    }
  }, [lessonId, onChange]);

  const handleMakePrimary = useCallback(async (sourceId: string) => {
    setError(null);
    setBusy(sourceId);
    try {
      const ids = [sourceId, ...sources.filter(s => s.id !== sourceId).map(s => s.id)];
      const result = await reorderVideoSources(lessonId, ids);
      onChange(result.sources);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to reorder');
    } finally {
      setBusy(null);
    }
  }, [lessonId, onChange, sources]);

  return (
    <div className="mt-6 p-4 rounded-lg border border-slate-700/60 bg-slate-900/40">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-medium text-slate-200">{t('title')}</h4>
        <span className="text-[11px] text-slate-500">{t('hint')}</span>
      </div>

      {sources.length === 0 ? (
        <p className="text-xs text-slate-500 mb-3">{t('empty')}</p>
      ) : (
        <ul className="space-y-1.5 mb-4">
          {sources.map((s, i) => (
            <li
              key={s.id}
              className="flex items-center gap-2 px-3 py-2 rounded-md bg-slate-800/60 border border-slate-700/60"
            >
              <div className="flex-shrink-0">
                {i === 0 ? (
                  <Star className="w-4 h-4 text-amber-400" fill="currentColor" />
                ) : (
                  <button
                    type="button"
                    onClick={() => handleMakePrimary(s.id)}
                    disabled={busy === s.id}
                    title={t('makePrimary')}
                    className="text-slate-500 hover:text-amber-400 transition-colors"
                  >
                    <StarOff className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-slate-200 truncate">
                  <span className="text-slate-400 mr-1.5">[{kindLabel(s.kind)}]</span>
                  {s.label || s.url}
                </div>
                {s.label && (
                  <div className="text-[10px] text-slate-500 truncate">{s.url}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleRemove(s.id)}
                disabled={busy === s.id}
                title={t('remove')}
                className="p-1 text-slate-500 hover:text-red-400 transition-colors disabled:opacity-50"
              >
                {busy === s.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm,video/ogg"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleAddS3(file);
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy === 's3'}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium transition-colors disabled:opacity-50"
        >
          {busy === 's3' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Upload className="w-4 h-4" />
          )}
          {t('addS3')}
          {uploadProgress !== null && (
            <span className="tabular-nums text-slate-400">{Math.round(uploadProgress * 100)}%</span>
          )}
        </button>
        {busy === 's3' && uploadProgress !== null && (
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-indigo-500 transition-[width] duration-200"
                style={{ width: `${Math.round(uploadProgress * 100)}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => uploadAbortRef.current?.abort()}
              className="text-[11px] text-slate-400 hover:text-red-400"
            >
              {t('cancelUpload')}
            </button>
          </div>
        )}

        <div className="flex gap-2">
          <input
            type="text"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder={t('urlPlaceholder')}
            className="flex-1 px-3 py-2 rounded-md bg-slate-800 border border-slate-700 text-white text-xs placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="text"
            value={labelDraft}
            onChange={(e) => setLabelDraft(e.target.value)}
            placeholder={t('labelPlaceholder')}
            className="w-32 px-3 py-2 rounded-md bg-slate-800 border border-slate-700 text-white text-xs placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddUrl}
            disabled={busy === 'url' || !urlDraft.trim()}
            className="px-3 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50 transition-colors flex items-center gap-1"
          >
            {busy === 'url' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            {t('addUrl')}
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-3 p-2 rounded-md bg-red-500/10 border border-red-500/30 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-red-400 text-xs">{error}</p>
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { planLimitMessage } from '@/app/lib/plan-limit-error';
import { Upload, Link2, AlertCircle, Loader2, Clock, Calculator } from 'lucide-react';
import {
  getVideoHostingStatus,
  createVideoUpload,
  getVideoStatus,
  deleteVideo,
  completeVideoUpload,
  type VideoMeta,
} from '@/app/api/video';
import {
  UploadProgress,
  ProcessingPlaceholder,
  VideoPreviewWithDelete,
  UploadDropzone,
  VideoSourcesList,
  type UploadState,
} from './video';

interface VideoUploadInputProps {
  lessonId: number;
  currentVideoUrl?: string;
  currentVideoMeta?: VideoMeta;
  onVideoChange: (url: string, meta: VideoMeta) => void;
  onVideoUploaded?: (videoId: string, meta: VideoMeta) => void;
  className?: string;
  // Duration controls (shown inline in URL mode)
  durationMin?: number | null;
  onDurationChange?: (duration: number | null) => void;
  onCalculateDuration?: () => void;
  calculatingDuration?: boolean;
}

type Mode = 'url' | 'upload';

// Max polling time: 2 hours (2400 attempts * 3 seconds)
const MAX_POLL_ATTEMPTS = 2400;

export function VideoUploadInput({
  lessonId,
  currentVideoUrl,
  currentVideoMeta,
  onVideoChange,
  onVideoUploaded,
  className = '',
  durationMin,
  onDurationChange,
  onCalculateDuration,
  calculatingDuration,
}: VideoUploadInputProps) {
  const t = useTranslations('editor');

  // State
  const [mode, setMode] = useState<Mode>(
    currentVideoMeta?.isHosted ? 'upload' : 'url'
  );
  const [hostingConfigured, setHostingConfigured] = useState<boolean | null>(null);
  const [urlInput, setUrlInput] = useState(
    currentVideoMeta?.isHosted ? '' : currentVideoUrl || ''
  );
  const [uploadState, setUploadState] = useState<UploadState>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentVideoId, setCurrentVideoId] = useState<string | null>(
    currentVideoMeta?.bunnyVideoId || null
  );

  const tusUploadRef = useRef<any>(null);
  const cancelPollingRef = useRef<boolean>(false);
  const deletedVideoIdRef = useRef<string | null>(null);
  const pollCountRef = useRef<number>(0);

  // Sync currentVideoId from props when they change
  useEffect(() => {
    if (deletedVideoIdRef.current && currentVideoMeta?.bunnyVideoId === deletedVideoIdRef.current) {
      return;
    }

    if (currentVideoMeta?.bunnyVideoId) {
      setCurrentVideoId(currentVideoMeta.bunnyVideoId);
      deletedVideoIdRef.current = null;
    } else if (!currentVideoMeta?.isHosted) {
      setCurrentVideoId(null);
      deletedVideoIdRef.current = null;
    }
  }, [currentVideoMeta?.bunnyVideoId, currentVideoMeta?.isHosted]);

  // Check if video hosting is configured
  useEffect(() => {
    getVideoHostingStatus()
      .then((status) => setHostingConfigured(status.configured))
      .catch(() => setHostingConfigured(false));
  }, []);

  // Check if video is still processing and update status if encoding completed
  useEffect(() => {
    const checkVideoStatus = async () => {
      if (
        currentVideoMeta?.bunnyVideoId &&
        currentVideoMeta?.encodingStatus === 'processing' &&
        currentVideoMeta?.isHosted
      ) {
        try {
          const status = await getVideoStatus(currentVideoMeta.bunnyVideoId);
          if (status.status === 'finished') {
            const result = await completeVideoUpload(
              currentVideoMeta.bunnyVideoId,
              lessonId
            );
            onVideoChange(result.hlsUrl, {
              ...currentVideoMeta,
              encodingStatus: 'ready',
              duration: status.duration,
              poster: result.thumbnailUrl,
              storageSize: status.storageSize,
            });
          }
        } catch (error) {
          console.warn('Failed to check video status:', error);
        }
      }
    };

    checkVideoStatus();
  }, [currentVideoMeta?.bunnyVideoId, currentVideoMeta?.encodingStatus, currentVideoMeta?.isHosted, lessonId, onVideoChange]);

  // Handle URL input change
  const handleUrlChange = useCallback(
    (url: string) => {
      setUrlInput(url);
      if (url) {
        onVideoChange(url, { ...currentVideoMeta, isHosted: false });
      }
    },
    [currentVideoMeta, onVideoChange]
  );

  // Handle file selection
  const handleFileSelect = useCallback(
    async (file: File) => {
      // Validate file type
      if (!file.type.startsWith('video/')) {
        setErrorMessage(t('videoUpload.invalidType'));
        return;
      }

      // Validate file size (10GB max)
      const maxSize = 10 * 1024 * 1024 * 1024;
      if (file.size > maxSize) {
        setErrorMessage(t('videoUpload.tooLarge'));
        return;
      }

      setErrorMessage(null);
      setUploadState('creating');

      try {
        // Delete old Bunny video if exists
        const oldVideoId = currentVideoMeta?.bunnyVideoId;
        if (oldVideoId && currentVideoMeta?.isHosted) {
          try {
            await deleteVideo(oldVideoId, lessonId);
          } catch (err) {
            console.warn('Failed to delete old video:', err);
          }
        }

        // Create video placeholder and get TUS endpoint
        const { videoId, tusEndpoint, tusHeaders } = await createVideoUpload(
          file.name,
          lessonId
        );

        setCurrentVideoId(videoId);
        setUploadState('uploading');

        // Dynamic import of tus-js-client
        const { Upload } = await import('tus-js-client');

        // Create TUS upload
        const upload = new Upload(file, {
          endpoint: tusEndpoint,
          headers: tusHeaders,
          metadata: {
            filename: file.name,
            filetype: file.type,
          },
          chunkSize: 5 * 1024 * 1024,
          retryDelays: [0, 1000, 3000, 5000],
          onError: (error) => {
            console.error('Upload error:', error);
            setErrorMessage(error.message || t('videoUpload.uploadError'));
            setUploadState('error');
          },
          onProgress: (bytesUploaded, bytesTotal) => {
            const percentage = Math.round((bytesUploaded / bytesTotal) * 100);
            setUploadProgress(percentage);
          },
          onSuccess: async () => {
            setUploadState('encoding');
            setUploadProgress(100);

            const processingMeta: VideoMeta = {
              bunnyVideoId: videoId,
              isHosted: true,
              encodingStatus: 'processing',
            };
            onVideoChange('', processingMeta);

            if (onVideoUploaded) {
              onVideoUploaded(videoId, processingMeta);
            }

            cancelPollingRef.current = false;
            pollCountRef.current = 0;

            const pollEncoding = async () => {
              if (cancelPollingRef.current) return;

              pollCountRef.current += 1;
              if (pollCountRef.current > MAX_POLL_ATTEMPTS) {
                console.error('Encoding polling timeout after', MAX_POLL_ATTEMPTS, 'attempts');
                setErrorMessage(t('videoUpload.encodingTimeout'));
                setUploadState('error');
                return;
              }

              try {
                const status = await getVideoStatus(videoId);
                if (cancelPollingRef.current) return;

                if (status.status === 'finished') {
                  const result = await completeVideoUpload(videoId, lessonId);
                  setUploadState('complete');
                  onVideoChange(result.hlsUrl, {
                    bunnyVideoId: videoId,
                    isHosted: true,
                    encodingStatus: 'ready',
                    duration: status.duration,
                    poster: result.thumbnailUrl,
                    storageSize: status.storageSize,
                  });
                } else if (status.status === 'failed') {
                  setErrorMessage(t('videoUpload.encodingError'));
                  setUploadState('error');
                } else {
                  setTimeout(pollEncoding, 3000);
                }
              } catch (error) {
                if (!cancelPollingRef.current) {
                  console.error('Encoding poll error:', error);
                  setErrorMessage(t('videoUpload.encodingError'));
                  setUploadState('error');
                }
              }
            };

            pollEncoding();
          },
        });

        tusUploadRef.current = upload;
        upload.start();
      } catch (error) {
        console.error('Video creation error:', error);
        setErrorMessage(
          planLimitMessage(error, t) ??
            (error instanceof Error ? error.message : t('videoUpload.createError'))
        );
        setUploadState('error');
      }
    },
    [lessonId, currentVideoMeta, onVideoChange, onVideoUploaded, t]
  );

  // Handle video deletion
  const handleDelete = useCallback(async () => {
    const videoIdToDelete = currentVideoId || currentVideoMeta?.bunnyVideoId;
    if (!videoIdToDelete) return;

    cancelPollingRef.current = true;
    const deletingVideoId = videoIdToDelete;
    deletedVideoIdRef.current = deletingVideoId;

    setCurrentVideoId(null);
    setUploadState('idle');
    setUploadProgress(0);
    setErrorMessage(null);

    try {
      await deleteVideo(deletingVideoId, lessonId);
      onVideoChange('', {});
    } catch (error) {
      console.error('Delete error:', error);
      if (deletedVideoIdRef.current === deletingVideoId) {
        deletedVideoIdRef.current = null;
        setCurrentVideoId(deletingVideoId);
        setErrorMessage(
          error instanceof Error ? error.message : t('videoUpload.deleteError')
        );
      }
    }
  }, [currentVideoId, currentVideoMeta?.bunnyVideoId, lessonId, onVideoChange, t]);

  // Cancel upload
  const handleCancel = useCallback(() => {
    if (tusUploadRef.current) {
      tusUploadRef.current.abort();
      tusUploadRef.current = null;
    }
    setUploadState('idle');
    setUploadProgress(0);
    setErrorMessage(null);
  }, []);

  // Determine if we should show processing placeholder
  const videoIdForProcessing = currentVideoId || currentVideoMeta?.bunnyVideoId;
  const isDeleted = deletedVideoIdRef.current === videoIdForProcessing;
  const isProcessing = !isDeleted && (
    uploadState === 'encoding' ||
    (currentVideoMeta?.encodingStatus === 'processing' && videoIdForProcessing)
  );

  // Determine if we should show the dropzone
  const showDropzone =
    uploadState === 'idle' &&
    !currentVideoId &&
    (!currentVideoMeta?.isHosted ||
      deletedVideoIdRef.current === currentVideoMeta?.bunnyVideoId);

  // Once user has at least one source, the sources list becomes the single
  // source of truth for URLs. Hide the legacy top URL/upload affordance to
  // avoid the "two URL fields, primary dupes first source" confusion.
  const hasSources = (currentVideoMeta?.sources?.length ?? 0) > 0;

  const durationControls = onDurationChange ? (
    <div className="flex items-center gap-2">
      <div className="relative">
        <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <input
          type="number"
          min="1"
          value={durationMin || ''}
          onChange={(e) => onDurationChange(e.target.value ? parseInt(e.target.value) : null)}
          placeholder="0"
          title={t('durationMinutes')}
          className="w-24 pl-9 pr-3 py-3 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
        />
      </div>
      {onCalculateDuration && (
        <button
          type="button"
          onClick={onCalculateDuration}
          disabled={calculatingDuration || (!urlInput && !currentVideoUrl)}
          title={t('calculate')}
          className="p-3 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 hover:text-white hover:border-slate-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {calculatingDuration ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Calculator className="w-5 h-5" />
          )}
        </button>
      )}
    </div>
  ) : null;

  return (
    <div className={className}>
      {/* Mode toggle (only show if hosting is configured AND no sources yet) */}
      {hostingConfigured && !hasSources && (
        <div className="flex gap-2 mb-4">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg transition-colors ${
              mode === 'upload'
                ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/50'
                : 'bg-slate-800 text-slate-400 border border-slate-700 hover:border-slate-600'
            }`}
          >
            <Upload className="w-4 h-4" />
            {t('videoUpload.uploadTab')}
          </button>
          <button
            type="button"
            onClick={() => setMode('url')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg transition-colors ${
              mode === 'url'
                ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/50'
                : 'bg-slate-800 text-slate-400 border border-slate-700 hover:border-slate-600'
            }`}
          >
            <Link2 className="w-4 h-4" />
            {t('videoUpload.urlTab')}
          </button>
        </div>
      )}

      {/* URL input mode (only when no sources yet) */}
      {mode === 'url' && !hasSources && (
        <div>
          <div className="flex gap-3">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder={t('videoUpload.urlPlaceholder')}
              className="flex-1 px-4 py-3 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            {durationControls}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {t('videoUpload.urlHint')}
          </p>
        </div>
      )}

      {/* Duration row when sources exist (top URL input is hidden) */}
      {hasSources && durationControls && (
        <div className="flex justify-end mb-3">{durationControls}</div>
      )}

      {/* Upload mode */}
      {mode === 'upload' && hostingConfigured && !hasSources && (
        <div>
          {/* File dropzone */}
          {showDropzone && (
            <UploadDropzone onFileSelect={handleFileSelect} />
          )}

          {/* Upload progress */}
          <UploadProgress
            uploadState={uploadState}
            uploadProgress={uploadProgress}
            onCancel={handleCancel}
          />

          {/* Error message */}
          {errorMessage && (
            <div className="mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-red-400 text-sm">{errorMessage}</p>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setUploadState('idle');
                  }}
                  className="text-red-400 text-sm underline hover:no-underline mt-1"
                >
                  {t('videoUpload.tryAgain')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Not configured message */}
      {mode === 'upload' && hostingConfigured === false && !hasSources && (
        <div className="p-4 bg-slate-800/50 border border-slate-700 rounded-lg">
          <p className="text-slate-400 text-sm">
            {t('videoUpload.notConfigured')}
          </p>
        </div>
      )}

      {/* Loading state */}
      {hostingConfigured === null && mode === 'upload' && !hasSources && (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-slate-500" />
        </div>
      )}

      {/* Video preview - Processing or Ready */}
      {isProcessing ? (
        <ProcessingPlaceholder onDelete={handleDelete} />
      ) : (
        <VideoPreviewWithDelete
          videoUrl={hasSources ? currentVideoUrl || '' : mode === 'url' ? urlInput : currentVideoUrl || ''}
          videoMeta={currentVideoMeta}
          showDeleteButton={!!(currentVideoMeta?.isHosted && currentVideoId && !hasSources)}
          onDelete={handleDelete}
        />
      )}

      {/* Mirror sources (for fallback playback when primary is blocked) */}
      <VideoSourcesList
        lessonId={lessonId}
        sources={currentVideoMeta?.sources ?? []}
        onChange={(sources) => {
          const primaryUrl = sources[0]?.url ?? currentVideoUrl ?? '';
          onVideoChange(primaryUrl, { ...(currentVideoMeta ?? {}), sources });
        }}
      />
    </div>
  );
}

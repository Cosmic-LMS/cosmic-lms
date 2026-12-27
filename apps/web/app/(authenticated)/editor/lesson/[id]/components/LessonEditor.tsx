'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import {
  ArrowLeft,
  Eye,
  Save,
  Loader2,
  Video,
  ChevronDown,
} from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { ContentBlock, Lesson } from '@/app/types';
import { getLessonDetails, updateLesson, saveContentBlocks } from '@/app/api/editor';
import { getCourseStructure, CourseStructure, getLessonRelationships, LessonRelationshipsData } from '@/app/api/lessons';
import ContentBlocksList from './ContentBlocksList';
import CourseContent from '@/app/(routes)/lesson/[id]/components/CourseContent';
import { VideoUploadInput } from '@/app/components/ui/VideoUploadInput';
import { SubtitlesUpload } from '@/app/components/ui/SubtitlesUpload';
import { ImageUpload } from '@/app/components/ui/ImageUpload';
import { type VideoMeta } from '@/app/api/video';

interface LessonEditorProps {
  lessonId: number;
}

export default function LessonEditor({ lessonId }: LessonEditorProps) {
  const t = useTranslations('editor');
  const router = useRouter();
  const contentBlocksRef = useRef<{ getBlocks: () => ContentBlock[] } | null>(null);

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [contentBlocks, setContentBlocks] = useState<ContentBlock[]>([]);
  const [initialContentBlocks, setInitialContentBlocks] = useState<ContentBlock[]>([]);
  const [courseStructure, setCourseStructure] = useState<CourseStructure | null>(null);
  const [relationships, setRelationships] = useState<LessonRelationshipsData | null>(null);

  const [title, setTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoMeta, setVideoMeta] = useState<VideoMeta>({} as VideoMeta);
  const [durationMin, setDurationMin] = useState<number | null>(null);
  const [showAdvancedVideo, setShowAdvancedVideo] = useState(false);

  // Initial values for change detection
  const [initialTitle, setInitialTitle] = useState('');
  const [initialVideoUrl, setInitialVideoUrl] = useState('');
  const [initialVideoMeta, setInitialVideoMeta] = useState<VideoMeta>({} as VideoMeta);
  const [initialDurationMin, setInitialDurationMin] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [calculatingDuration, setCalculatingDuration] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check if there are unsaved changes
  const hasChanges = useMemo(() => {
    if (!lesson) return false;
    if (title !== initialTitle) return true;
    if (videoUrl !== initialVideoUrl) return true;
    if (durationMin !== initialDurationMin) return true;
    if (JSON.stringify(videoMeta) !== JSON.stringify(initialVideoMeta)) return true;
    if (JSON.stringify(contentBlocks) !== JSON.stringify(initialContentBlocks)) return true;
    return false;
  }, [lesson, title, initialTitle, videoUrl, initialVideoUrl, durationMin, initialDurationMin, videoMeta, initialVideoMeta, contentBlocks, initialContentBlocks]);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);
        
        const [lessonData, structureData, relationshipsData] = await Promise.all([
          getLessonDetails(lessonId),
          getCourseStructure(lessonId),
          getLessonRelationships(lessonId)
        ]);

        setLesson(lessonData.lesson);
        setContentBlocks(lessonData.contentBlocks);
        setInitialContentBlocks(lessonData.contentBlocks);
        setCourseStructure(structureData);
        setRelationships(relationshipsData);

        const loadedTitle = lessonData.lesson.title;
        const loadedVideoUrl = lessonData.lesson.videoUrl || '';
        const loadedVideoMeta = (lessonData.lesson as any).videoMeta || {};
        const loadedDurationMin = lessonData.lesson.durationSec ? Math.ceil(lessonData.lesson.durationSec / 60) : null;

        setTitle(loadedTitle);
        setVideoUrl(loadedVideoUrl);
        setVideoMeta(loadedVideoMeta);
        setDurationMin(loadedDurationMin);

        // Set initial values for change detection
        setInitialTitle(loadedTitle);
        setInitialVideoUrl(loadedVideoUrl);
        setInitialVideoMeta(loadedVideoMeta);
        setInitialDurationMin(loadedDurationMin);
      } catch (err: any) {
        console.error('Failed to load lesson:', err);
        setError(err.message || 'Failed to load lesson');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [lessonId]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    const toast = document.createElement('div');
    toast.className = `fixed bottom-4 right-4 px-6 py-3 rounded-lg shadow-lg z-50 ${
      type === 'success' ? 'bg-green-600' : 'bg-red-600'
    } text-white animate-fade-in`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3000);
  };

  const handleCalculateDuration = async () => {
    if (!videoUrl) {
      showToast(t('enterVideoUrl'), 'error');
      return;
    }

    setCalculatingDuration(true);
    try {
      // Try to get duration from video metadata
      const video = document.createElement('video');
      video.preload = 'metadata';
      
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => {
          const seconds = video.duration;
          if (seconds && !isNaN(seconds)) {
            setDurationMin(Math.ceil(seconds / 60));
            showToast(t('durationCalculated'));
          } else {
            showToast(t('durationCalculationFailed'), 'error');
          }
          resolve();
        };
        video.onerror = () => {
          reject(new Error('Failed to load video'));
        };
        video.src = videoUrl;
      });
    } catch (err) {
      console.error('Error calculating duration:', err);
      showToast(t('durationCalculationFailed'), 'error');
    } finally {
      setCalculatingDuration(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      
      // Save lesson info
      // Include videoMeta if it has any meaningful data (bunny upload or manual settings)
      const hasVideoMeta = videoMeta && (
        videoMeta.poster ||
        videoMeta.subtitlesUrl ||
        videoMeta.bunnyVideoId ||
        videoMeta.isHosted
      );

      await updateLesson(lessonId, {
        title,
        videoUrl: videoUrl || undefined,
        videoMeta: hasVideoMeta ? videoMeta : undefined,
        durationSec: durationMin ? durationMin * 60 : undefined,
      } as any);
      
      // Save content blocks (always call to sync deletions)
      const blocks = contentBlocksRef.current?.getBlocks() || contentBlocks;
      await saveContentBlocks(lessonId, blocks);

      // Update initial values after successful save
      setInitialTitle(title);
      setInitialVideoUrl(videoUrl);
      setInitialVideoMeta(videoMeta);
      setInitialDurationMin(durationMin);
      setInitialContentBlocks(blocks);

      showToast(t('lessonSaved'));
    } catch (err: any) {
      console.error('Failed to save lesson:', err);
      showToast(err.message || t('saveFailed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-red-400">
        <p className="text-xl mb-4">{error}</p>
        <Button variant="outline" onClick={() => router.push('/editor')}>
          {t('backToEditor')}
        </Button>
      </div>
    );
  }

  if (!lesson) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            href="/editor"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-white">{t('editLesson')}</h1>
            <p className="text-slate-400 text-sm">{lesson.title}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href={`/lesson/${lessonId}`}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors text-white"
          >
            <Eye className="w-4 h-4" />
            {t('preview')}
          </Link>
          <Button
            variant={hasChanges ? "primary" : "secondary"}
            onClick={handleSave}
            disabled={saving || !hasChanges}
            className="flex items-center gap-2"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {saving ? t('saving') : t('save')}
          </Button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Main Content */}
        <div className="flex-1 min-w-0 space-y-6">
          {/* Video Section */}
          <div className="rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)]/60 p-6 shadow-lg backdrop-blur-xl">
            <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <Video className="w-5 h-5 text-indigo-400" />
              {t('videoSettings')}
            </h2>
            
            <div className="space-y-4">
              {/* Video Upload / URL Input */}
              <VideoUploadInput
                lessonId={lessonId}
                currentVideoUrl={videoUrl}
                currentVideoMeta={videoMeta}
                onVideoChange={(url, meta) => {
                  setVideoUrl(url);
                  setVideoMeta((prev) => ({ ...prev, ...meta }));
                  // Auto-set duration if provided by hosted video
                  if (meta.duration) {
                    setDurationMin(Math.ceil(meta.duration / 60));
                  }
                }}
                onVideoUploaded={async (videoId, meta) => {
                  // Auto-save lesson when video upload completes (before encoding)
                  try {
                    await updateLesson(lessonId, {
                      videoUrl: '', // Will be set after encoding
                      videoMeta: meta,
                    } as any);
                    showToast(t('videoUpload.canLeave'));
                  } catch (err) {
                    console.error('Failed to auto-save video:', err);
                  }
                }}
                durationMin={durationMin}
                onDurationChange={setDurationMin}
                onCalculateDuration={handleCalculateDuration}
                calculatingDuration={calculatingDuration}
              />

              {/* Advanced Settings Spoiler */}
              <details
                className="group"
                open={showAdvancedVideo}
                onToggle={(e) => setShowAdvancedVideo((e.target as HTMLDetailsElement).open)}
              >
                <summary className="cursor-pointer list-none text-slate-400 hover:text-white transition-colors inline-flex items-center text-sm py-2">
                  <ChevronDown className={`w-4 h-4 mr-2 transition-transform ${showAdvancedVideo ? 'rotate-180' : ''}`} />
                  {t('advancedSettings')}
                </summary>
                <div className="mt-3 space-y-4 pl-6 border-l border-slate-700">
                  {/* Poster Image */}
                  <ImageUpload
                    label={t('videoPoster')}
                    entityType="lesson"
                    entityId={String(lessonId)}
                    field="poster"
                    currentImageUrl={videoMeta.poster}
                    onImageChange={(url) => setVideoMeta({ ...videoMeta, poster: url })}
                  />

                  {/* Subtitles Upload */}
                  <SubtitlesUpload
                    lessonId={lessonId}
                    currentSubtitlesUrl={videoMeta.subtitlesUrl}
                    onSubtitlesChange={(url) => setVideoMeta({ ...videoMeta, subtitlesUrl: url })}
                  />
                </div>
              </details>

            </div>
          </div>

          {/* Title Section */}
          <div className="rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)]/60 p-6 shadow-lg backdrop-blur-xl">
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {t('lessonTitle')}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-3 rounded-lg bg-slate-800 border border-slate-700 text-white text-xl font-semibold placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
            />
          </div>

          {/* Content Blocks */}
          <ContentBlocksList
            ref={contentBlocksRef}
            lessonId={lessonId}
            initialBlocks={contentBlocks}
            onBlocksChange={setContentBlocks}
            professionId={courseStructure?.course.professionId}
          />
        </div>

        {/* Sidebar */}
        <aside className="w-full lg:w-[360px] flex-shrink-0">
          <div className="rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)]/60 p-6 shadow-lg backdrop-blur-xl sticky top-6">
            {courseStructure && (
              <CourseContent
                courseTitle={courseStructure.course.title}
                courseId={courseStructure.course.id}
                sections={courseStructure.sections}
                currentLessonId={String(lessonId)}
                editMode={true}
                relationships={relationships}
              />
            )}
          </div>
        </aside>
      </div>

      {/* Floating Save Button */}
      <Button
        variant={hasChanges ? "primary" : "secondary"}
        onClick={handleSave}
        disabled={saving || !hasChanges}
        className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 transition-all ${
          hasChanges
            ? 'shadow-lg shadow-indigo-500/25'
            : 'opacity-60'
        }`}
      >
        {saving ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Save className="w-4 h-4" />
        )}
        {saving ? t('saving') : t('save')}
      </Button>
    </div>
  );
}

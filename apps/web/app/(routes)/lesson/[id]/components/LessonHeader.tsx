'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import { VideoPlayer } from '@/app/components/ui/VideoPlayer';
import { type VideoMeta } from '@/app/api/video';

interface LessonHeaderProps {
  title: string;
  videoUrl?: string;
  videoPoster?: string;
  videoMeta?: VideoMeta;
  videoSubtitles?: {
    src: string;
    label: string;
    language: string;
    default?: boolean;
  }[];
  position?: number;
  tLesson: (key: string) => string;
}

/**
 * Lesson header with video player
 */
export function LessonHeader({
  title,
  videoUrl,
  videoPoster,
  videoMeta,
  videoSubtitles,
  position,
  tLesson
}: LessonHeaderProps) {
  // Check if video is processing
  const isProcessing = videoMeta?.encodingStatus === 'processing';

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)]/60 shadow-[0_24px_60px_-32px_rgba(79,70,229,0.3)] backdrop-blur-xl mb-6">
      {isProcessing ? (
        <div className="bg-slate-800 p-12 text-center">
          <Loader2 className="w-16 h-16 mx-auto mb-4 text-purple-400 animate-spin" />
          <p className="text-slate-300 text-lg mb-2">{tLesson('videoProcessing')}</p>
          <p className="text-slate-500 text-sm">{tLesson('videoProcessingHint')}</p>
        </div>
      ) : videoUrl ? (
        <div className="bg-black">
          <VideoPlayer
            src={videoUrl}
            sources={videoMeta?.sources}
            poster={videoPoster}
            subtitles={videoSubtitles}
            className="rounded-none"
          />
        </div>
      ) : null}

      <div className="p-6 sm:p-8 border-t border-white/5">
        <h1 className="text-2xl sm:text-3xl font-bold text-white mb-2">{title}</h1>
        <p className="text-slate-400">
          {tLesson('type.lessonType')} {position !== undefined ? position + 1 : ''}
        </p>
      </div>
    </div>
  );
}

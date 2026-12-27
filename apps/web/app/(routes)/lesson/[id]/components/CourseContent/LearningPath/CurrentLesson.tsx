'use client';

import { useTranslations } from 'next-intl';
import { Clock, FileText } from 'lucide-react';
import { VideoIcon } from '@/app/components/icons/VideoIcon';
import { CurrentLessonProps } from './types';

const formatDurationMinutes = (seconds?: number) => {
  if (!seconds) return 0;
  return Math.round(seconds / 60);
};

export function CurrentLesson({
  title,
  type,
  durationSec,
  hasIncoming,
  hasOutgoing,
  incomingType,
}: CurrentLessonProps) {
  const t = useTranslations('lesson.courseContent');

  const incomingLineColor = incomingType === 'branch'
    ? 'bg-amber-500'
    : incomingType === 'optional'
      ? 'bg-emerald-500'
      : incomingType === 'nextCourse'
        ? 'bg-violet-500'
        : 'bg-slate-600';

  return (
    <div className="relative flex items-stretch">
      {/* Vertical line */}
      <div className="relative w-5 flex-shrink-0 flex justify-center">
        {hasIncoming && (
          <div className={`absolute top-0 w-0.5 h-1/2 ${incomingLineColor}`} />
        )}
        {hasOutgoing && (
          <div className="absolute bottom-0 w-0.5 h-1/2 bg-slate-600" />
        )}
        <div className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-indigo-500 ring-2 ring-indigo-400/50" />
      </div>

      {/* Current lesson card */}
      <div className="flex-1 flex flex-wrap items-center gap-x-3 gap-y-1 py-2 px-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
        <div className="w-6 h-6 rounded-md bg-indigo-500/20 flex items-center justify-center flex-shrink-0">
          {type === 'video' ? (
            <VideoIcon className="w-3.5 h-3.5 text-indigo-400" />
          ) : (
            <FileText className="w-3.5 h-3.5 text-indigo-400" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white">{title}</p>
        </div>

        {durationSec && (
          <span className="flex items-center text-[10px] text-slate-500">
            <Clock className="w-3 h-3 mr-0.5 flex-shrink-0" />
            {t('duration', { minutes: formatDurationMinutes(durationSec) })}
          </span>
        )}
      </div>
    </div>
  );
}

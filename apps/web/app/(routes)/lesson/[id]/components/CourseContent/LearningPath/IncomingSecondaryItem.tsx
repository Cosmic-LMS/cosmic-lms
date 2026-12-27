'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { CheckCircle, ArrowRight, Lock } from 'lucide-react';
import { IncomingSecondaryItemProps, INCOMING_PATH_CONFIGS } from './types';

export function IncomingSecondaryItem({
  lesson,
  href,
  type,
  courseTitle,
  locked,
}: IncomingSecondaryItemProps) {
  const t = useTranslations('lesson.relationships');
  const config = INCOMING_PATH_CONFIGS[type];

  return (
    <div className="relative flex items-stretch">
      {/* Vertical line with branch coming in */}
      <div className="relative w-5 flex-shrink-0 flex justify-center">
        {/* Horizontal connector from left */}
        <div className={`absolute top-1/2 right-1/2 w-3 h-0.5 ${config.lineColor}`} />
        {/* Vertical line going down to current */}
        <div className={`absolute bottom-0 w-0.5 h-1/2 ${config.lineColor}`} />
      </div>

      {/* Parent lesson */}
      <div className="relative flex items-center flex-1">
        <div className={`w-2 h-2 rounded-full ${config.dotColor} flex-shrink-0 -ml-0.5`} />

        <Link
          href={href}
          className="flex-1 min-w-0 flex items-center gap-2 py-1.5 px-2 rounded-lg hover:bg-white/5 transition-colors group text-left ml-1"
        >
          <ArrowRight className={`w-3.5 h-3.5 flex-shrink-0 ${config.iconColor}`} />
          <div className="flex-1 min-w-0">
            <span className={`text-sm block ${locked ? 'text-slate-500 group-hover:text-slate-300' : config.textColor}`}>
              {lesson.lessonTitle}
            </span>
            {courseTitle ? (
              <span className={`text-[10px] inline-flex items-center gap-1 ${config.labelColor}`}>
                <span>{courseTitle}</span>
                {locked && <span className="text-slate-500">· {t('locked')}</span>}
              </span>
            ) : (
              <span className={`text-[10px] ${config.labelColor}`}>
                {t(config.label)}
              </span>
            )}
          </div>
          {locked ? (
            <Lock className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
          ) : lesson.isCompleted && (
            <CheckCircle className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
          )}
        </Link>
      </div>
    </div>
  );
}

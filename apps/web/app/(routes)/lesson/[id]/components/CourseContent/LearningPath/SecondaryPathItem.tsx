'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { CheckCircle, GitBranch, Sparkles, GraduationCap, Lock } from 'lucide-react';
import { SecondaryPathItemProps, PATH_CONFIGS } from './types';

const ICONS = {
  branch: GitBranch,
  optional: Sparkles,
  nextCourse: GraduationCap,
};

export function SecondaryPathItem({
  lesson,
  href,
  type,
  isLast,
  courseTitle,
  locked,
}: SecondaryPathItemProps) {
  const t = useTranslations('lesson.relationships');
  const config = PATH_CONFIGS[type];
  const Icon = ICONS[type];

  return (
    <div className="relative flex items-stretch">
      {/* Main vertical line continuing + horizontal branch */}
      <div className="relative w-5 flex-shrink-0 flex justify-center">
        {/* Vertical line (main path continuation) */}
        <div className="absolute top-0 w-0.5 h-1/2 bg-slate-600" />
        {!isLast && (
          <div className="absolute bottom-0 w-0.5 h-1/2 bg-slate-600" />
        )}
        {/* Horizontal connector to the branch */}
        <div className={`absolute top-1/2 left-1/2 w-3 h-0.5 ${config.lineColor}`} />
      </div>

      {/* Branch dot and content */}
      <div className="relative flex items-center flex-1">
        <div className={`w-2 h-2 rounded-full ${config.dotColor} flex-shrink-0 -ml-0.5`} />

        <Link
          href={href}
          className="flex-1 min-w-0 flex items-center gap-2 py-1.5 px-2 rounded-lg hover:bg-white/5 transition-colors group text-left ml-1"
        >
          <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${config.iconColor}`} />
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

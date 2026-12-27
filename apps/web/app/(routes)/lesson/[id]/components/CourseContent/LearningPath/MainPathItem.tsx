'use client';

import Link from 'next/link';
import { CheckCircle, Lock } from 'lucide-react';
import { MainPathItemProps } from './types';

export function MainPathItem({
  lesson,
  href,
  showTopLine,
  showBottomLine,
  locked,
}: MainPathItemProps) {
  return (
    <div className="relative flex items-stretch">
      {/* Vertical line */}
      <div className="relative w-5 flex-shrink-0 flex justify-center">
        {showTopLine && (
          <div className="absolute top-0 w-0.5 h-1/2 bg-slate-600" />
        )}
        {showBottomLine && (
          <div className="absolute bottom-0 w-0.5 h-1/2 bg-slate-600" />
        )}
        <div className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-slate-500" />
      </div>

      <Link
        href={href}
        className="flex-1 min-w-0 flex items-center gap-2 py-2 px-2 rounded-lg hover:bg-white/5 transition-colors group text-left"
      >
        <span className={`text-sm flex-1 ${locked ? 'text-slate-500 group-hover:text-slate-300' : 'text-slate-200 group-hover:text-white'}`}>
          {lesson.lessonTitle}
        </span>
        {locked ? (
          <Lock className="w-4 h-4 text-slate-500 flex-shrink-0" />
        ) : lesson.isCompleted && (
          <CheckCircle className="w-4 h-4 text-emerald-500 flex-shrink-0" />
        )}
      </Link>
    </div>
  );
}

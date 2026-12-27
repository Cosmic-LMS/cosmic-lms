import React from 'react';
import { useTranslations } from 'next-intl';
import { BookOpen, Layers, Clock } from 'lucide-react';

interface CourseStatsProps {
  lessonsCount?: number;
  completedLessonsCount?: number;
  sectionsCount?: number;
  totalDuration?: string;
  isEnrolled?: boolean;
  showProgress?: boolean;
  className?: string;
  size?: 'sm' | 'md';
}

export const CourseStats: React.FC<CourseStatsProps> = ({
  lessonsCount = 0,
  completedLessonsCount,
  sectionsCount = 0,
  totalDuration,
  isEnrolled = true,
  showProgress = true,
  className = '',
  size = 'sm',
}) => {
  const t = useTranslations('common');

  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const textSize = size === 'sm' ? 'text-xs' : 'text-sm';
  const iconMargin = size === 'sm' ? 'mr-1.5' : 'mr-2';

  return (
    <div className={`flex items-center ${textSize} text-slate-500 ${className}`}>
      {totalDuration && (
        <span className="flex items-center">
          <Clock className={`${iconSize} ${iconMargin}`} />
          {totalDuration}
        </span>
      )}
      <span className="flex items-center">
        <BookOpen className={`${iconSize} ${iconMargin} text-slate-600`} />
        {showProgress && isEnrolled && completedLessonsCount !== undefined
          ? t('lessonsProgress', { completed: completedLessonsCount, total: lessonsCount })
          : t('lessonsCount', { count: lessonsCount })
        }
      </span>
      <span className="flex items-center">
        <Layers className={`${iconSize} ${iconMargin} text-slate-600`} />
        {t('sectionsCount', { count: sectionsCount })}
      </span>
    </div>
  );
};

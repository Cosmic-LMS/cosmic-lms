import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Course } from '@/app/types';
import { Play, Award, Lock, FileCheck, Loader2, ExternalLink } from 'lucide-react';
import { Button } from '../ui/Button';
import { CoverImage } from '../ui/CoverImage';
import { CourseStats } from './CourseStats';

interface CourseCardProps {
  course: Course;
  onStart: (courseId: number) => void;
  onLockedClick?: (course: Course) => void;
  certificateEligible?: boolean;
  certificateExists?: boolean;
  onGenerateCertificate?: (courseId: number) => void;
  isGeneratingCertificate?: boolean;
}

export const CourseCard: React.FC<CourseCardProps> = ({
  course,
  onStart,
  onLockedClick,
  certificateEligible,
  certificateExists,
  onGenerateCertificate,
  isGeneratingCertificate
}) => {
  const t = useTranslations('common');
  const tProfile = useTranslations('profile');
  const progress = course.progress || 0;
  const isEnrolled = course.isEnrolled;
  const landingUrl = (course.metadata as Record<string, unknown> | undefined)?.landingUrl as string | undefined;
  const hasLockedAction = !isEnrolled && onLockedClick;
  // Show button for all eligible courses (even if certificate exists - for re-download)
  const showCertificateButton = isEnrolled && certificateEligible && onGenerateCertificate;

  return (
    <div className={`group relative bg-[var(--cosmic-bg-card)]/40 backdrop-blur-sm rounded-xl border border-slate-800 overflow-hidden transition-all duration-300 flex flex-col ${isEnrolled ? 'hover:border-indigo-500/50 hover:shadow-[0_0_40px_-10px_rgba(79,70,229,0.2)]' : 'opacity-75'}`}>
      {/* Image Placeholder / Thumbnail */}
      {isEnrolled && course.resumeLessonId ? (
        <Link href={course.slug && course.resumeLessonSlug ? `/course/${course.slug}/lesson/${course.resumeLessonSlug}` : `/lesson/${course.resumeLessonId}`} className="relative h-44 bg-[var(--cosmic-bg)] overflow-hidden block">
          <CoverImage
            src={course.logoUrl}
            alt={course.title}
            className="w-full h-full object-cover transition-all duration-500 opacity-90 group-hover:scale-105 group-hover:opacity-100"
            fallback={
              <div className="w-full h-full bg-gradient-to-br from-indigo-950 to-purple-950 flex items-center justify-center">
                <Award className="w-16 h-16 text-indigo-400/20" />
              </div>
            }
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/20 to-transparent" />
        </Link>
      ) : (
        <div
          className={`relative h-44 bg-[var(--cosmic-bg)] overflow-hidden ${hasLockedAction ? 'cursor-pointer' : ''}`}
          onClick={hasLockedAction ? () => onLockedClick(course) : undefined}
        >
          <CoverImage
            src={course.logoUrl}
            alt={course.title}
            className="w-full h-full object-cover transition-all duration-500 opacity-50 grayscale group-hover:opacity-70 group-hover:grayscale-0"
            fallback={
              <div className="w-full h-full bg-gradient-to-br from-indigo-950 to-purple-950 flex items-center justify-center grayscale opacity-50">
                <Award className="w-16 h-16 text-indigo-400/20" />
              </div>
            }
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/20 to-transparent" />
          <div className="absolute inset-0 flex items-center justify-center bg-[var(--cosmic-bg)]/40 backdrop-blur-[2px]">
            <div className="bg-[var(--cosmic-bg-card)]/90 border border-slate-700 p-2 rounded-full shadow-xl">
              <Lock className="w-6 h-6 text-slate-400" />
            </div>
          </div>
        </div>
      )}

      <div className="p-4 flex flex-col relative">
        {/* Subtle gradient overlay for content area */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-slate-900/50 pointer-events-none" />

        <div className="relative z-10 flex flex-col">
          {isEnrolled && course.resumeLessonId ? (
            <Link href={course.slug && course.resumeLessonSlug ? `/course/${course.slug}/lesson/${course.resumeLessonSlug}` : `/lesson/${course.resumeLessonId}`}>
              <h3 className="text-base font-medium mb-1 line-clamp-2 h-[2.75rem] transition-colors text-slate-100 hover:text-indigo-400">
                {course.title}
              </h3>
            </Link>
          ) : (
            <h3 className="text-base font-medium mb-1 line-clamp-2 h-[2.75rem] transition-colors text-slate-400">
              {course.title}
            </h3>
          )}
          <p className="text-slate-400 text-sm mb-3 font-light leading-relaxed line-clamp-4 h-[5.5rem]">
            {course.description}
          </p>

          {/* Progress Bar */}
          <div className="mb-3">
            <div className="flex justify-between text-xs text-slate-500 mb-1.5 font-medium">
              <span>{tProfile('courseProgress')}</span>
              <span className={progress > 0 ? "text-indigo-400" : "text-slate-600"}>{progress}%</span>
            </div>
            <div className="w-full bg-slate-800/50 rounded-full h-1.5 border border-slate-700/30">
              <div
                className={`h-1.5 rounded-full transition-all duration-500 shadow-[0_0_10px_rgba(99,102,241,0.4)] ${isEnrolled ? 'bg-gradient-to-r from-indigo-500 to-purple-500' : 'bg-slate-700'}`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <CourseStats
            lessonsCount={course.lessonsCount}
            completedLessonsCount={course.completedLessonsCount}
            sectionsCount={course.sectionsCount}
            isEnrolled={isEnrolled}
            className="justify-between mb-4 border-t border-slate-800/50 pt-3 gap-4"
          />

          <div className="flex gap-2">
            {hasLockedAction ? (
              <Button
                onClick={() => onLockedClick(course)}
                className="flex-1 justify-center shadow-lg shadow-indigo-500/10 hover:shadow-indigo-500/20"
                variant="primary"
              >
                {t('purchase')}
              </Button>
            ) : !isEnrolled && landingUrl ? (
              <a href={landingUrl} target="_blank" rel="noopener noreferrer" className="flex-1">
                <Button
                  className="w-full justify-center"
                  variant="outline"
                  icon={<ExternalLink className="w-4 h-4" />}
                >
                  {t('learnMore')}
                </Button>
              </a>
            ) : (
              <Button
                onClick={() => isEnrolled && onStart(course.id)}
                className="flex-1 justify-center shadow-lg shadow-indigo-500/10 hover:shadow-indigo-500/20"
                variant={isEnrolled ? (progress > 0 ? 'primary' : 'outline') : 'ghost'}
                icon={isEnrolled ? (progress > 0 ? <Play className="w-4 h-4" /> : <Award className="w-4 h-4" />) : <Lock className="w-4 h-4" />}
                disabled={!isEnrolled}
              >
                {isEnrolled ? (progress >= 100 ? t('reviewMaterial') : progress > 0 ? t('continueLearning') : t('startCourse')) : t('notEnrolled')}
              </Button>
            )}
            {showCertificateButton && (
              <button
                onClick={() => onGenerateCertificate(course.id)}
                disabled={isGeneratingCertificate}
                className="p-2.5 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-lg transition-colors disabled:opacity-50"
                title={t('getCertificate')}
              >
                {isGeneratingCertificate ? (
                  <Loader2 className="w-5 h-5 text-amber-400 animate-spin" />
                ) : (
                  <FileCheck className="w-5 h-5 text-amber-400" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

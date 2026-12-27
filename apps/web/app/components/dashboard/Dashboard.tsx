'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Course, Profession } from '@/app/types';
import { CoursesByProfession } from '../courses/CoursesByProfession';
import { Button } from '../ui/Button';
import { PlayCircle } from 'lucide-react';
import { LearningProgress } from './LearningProgress';
import { CourseStats } from '../courses/CourseStats';
import { CoverImage } from '../ui/CoverImage';
import { OnboardingChecklist } from '../onboarding/OnboardingChecklist';
import { OnboardingProgressData } from '@/app/api/settings';
import { StaffDashboardEmptyState, StaffNoCoursesEmptyState, StudentNoCoursesEmptyState, StudentNoActiveCourseEmptyState } from './DashboardEmptyStates';

interface DashboardProps {
  courses: Course[];
  professions: Profession[];
  onStartCourse: (id: number) => void;
  onLockedCourseClick?: (course: Course) => void;
  onNavigateToLibrary: () => void;
  onNavigateToEditor?: () => void;
  onboardingProgress?: OnboardingProgressData | null;
  onDismissOnboarding?: () => void;
  isStaff?: boolean;
  /** Certificate generation */
  certificateSettings?: {
    enabled: boolean;
    minProgressPercent: number;
    allowStudentGeneration: boolean;
  };
  existingCertificates?: Set<number>;
  onGenerateCertificate?: (courseId: number) => void;
  generatingCertificateFor?: number | null;
}

export const Dashboard: React.FC<DashboardProps> = ({
  courses,
  professions,
  onStartCourse,
  onLockedCourseClick,
  onNavigateToLibrary,
  onNavigateToEditor,
  onboardingProgress,
  onDismissOnboarding,
  isStaff = false,
  certificateSettings,
  existingCertificates,
  onGenerateCertificate,
  generatingCertificateFor,
}) => {
  const t = useTranslations();

  // Find the course with the most recent progress (lastAccessedAt)
  // Only consider courses the user is enrolled in and hasn't completed
  const activeCourse = React.useMemo(() => {
    // Filter courses with progress (started but not completed)
    const inProgressEnrolled = courses.filter(c =>
      c.isEnrolled && (c.progress || 0) > 0 && (c.progress || 0) < 100
    );

    // Sort by lastAccessedAt (most recent first)
    const sortedByAccess = [...inProgressEnrolled].sort((a, b) => {
      if (!a.lastAccessedAt && !b.lastAccessedAt) return 0;
      if (!a.lastAccessedAt) return 1;
      if (!b.lastAccessedAt) return -1;
      return new Date(b.lastAccessedAt).getTime() - new Date(a.lastAccessedAt).getTime();
    });

    // Return the most recently accessed in-progress course
    // If no in-progress courses, check for enrolled but not started courses
    if (sortedByAccess.length > 0) return sortedByAccess[0];

    const notStartedEnrolled = courses.filter(c => c.isEnrolled && (c.progress || 0) === 0);
    return notStartedEnrolled[0];
  }, [courses]);

  return (
    <div className="space-y-10 pb-10">

      {/* Onboarding Checklist for Admins */}
      {onboardingProgress && !onboardingProgress.isDismissed && onDismissOnboarding && (
        <OnboardingChecklist
          progress={onboardingProgress}
          onDismiss={onDismissOnboarding}
        />
      )}

      {/* Welcome Section */}
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold text-white tracking-tight">
          {t('dashboard.title')}
        </h1>
        <p className="text-slate-400">{t('dashboard.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">

        {/* Left Column: Main Focus */}
        <div className="lg:col-span-2">

          {/* Hero: Active Course */}
          {activeCourse ? (
            <div className="group relative bg-[var(--cosmic-bg-card)] rounded-2xl border border-slate-800 p-6 sm:p-8 overflow-hidden shadow-2xl h-full">
              <div className="absolute top-0 right-0 w-full h-full bg-gradient-to-l from-indigo-900/20 to-transparent pointer-events-none" />
              <div className="relative z-10 flex flex-col sm:flex-row gap-6 items-start sm:items-center justify-between">
                <div className="space-y-4 flex-1">
                  <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
                    </span>
                    <span>{t('dashboard.inProgress')}</span>
                  </div>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">{activeCourse.title}</h2>
                    <p className="text-slate-400 line-clamp-2 max-w-xl">{activeCourse.description}</p>
                  </div>
                  <CourseStats
                    lessonsCount={activeCourse.lessonsCount}
                    completedLessonsCount={activeCourse.completedLessonsCount}
                    sectionsCount={activeCourse.sectionsCount}
                    isEnrolled={true}
                    size="md"
                    className="gap-6"
                  />

                  <div className="space-y-2 max-w-md">
                    <div className="flex justify-between text-xs font-medium text-slate-400">
                      <span>{t('dashboard.progress')}</span>
                      <span className="text-white">{activeCourse.progress || 0}%</span>
                    </div>
                    <div className="w-full bg-slate-800 rounded-full h-2">
                      <div className="bg-indigo-500 h-2 rounded-full transition-all duration-500" style={{ width: `${activeCourse.progress || 0}%` }}></div>
                    </div>
                  </div>

                  <div className="pt-2">
                    <Button onClick={() => onStartCourse(activeCourse.id)} size="lg" icon={<PlayCircle className="w-5 h-5" />}>
                      {t('dashboard.resumeLearning')}
                    </Button>
                  </div>
                </div>

                {/* Decorative Thumbnail */}
                {activeCourse.logoUrl && (
                  <div className="hidden sm:block w-48 h-32 rounded-lg overflow-hidden shadow-lg border border-slate-700/50 rotate-2 group-hover:rotate-0 transition-transform duration-500">
                    <CoverImage
                      src={activeCourse.logoUrl}
                      alt=""
                      className="w-full h-full object-cover opacity-80"
                      fallback={<div className="w-full h-full bg-gradient-to-br from-indigo-950 to-purple-950" />}
                    />
                  </div>
                )}
              </div>
            </div>
          ) : isStaff ? (
            <StaffDashboardEmptyState onAction={onNavigateToEditor} />
          ) : courses.length > 0 ? (
            <StudentNoActiveCourseEmptyState />
          ) : (
            <StudentNoCoursesEmptyState />
          )}
        </div>

        {/* Right Column: Stats & Quick Actions */}
        <div className="space-y-6">
          {/* Learning Progress with Gamification */}
          <LearningProgress
            courses={courses}
            professions={professions}
            defaultProfessionId={activeCourse?.professionId ?? null}
          />

        </div>
      </div>

      {/* My Courses by Profession */}
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">{t('dashboard.myCourses')}</h2>
          <button
            onClick={onNavigateToLibrary}
            className="text-sm text-indigo-400 hover:text-indigo-300 transition-colors"
          >
            {t('dashboard.viewAll')}
          </button>
        </div>

        <CoursesByProfession
          courses={courses}
          onStartCourse={onStartCourse}
          onLockedCourseClick={onLockedCourseClick}
          showCollapseButtons={false}
          professionTitleSize="lg"
          smallProfessionThreshold={2}
          certificateSettings={certificateSettings}
          existingCertificates={existingCertificates}
          onGenerateCertificate={onGenerateCertificate}
          generatingCertificateFor={generatingCertificateFor}
          emptyStateComponent={
            isStaff
              ? <StaffNoCoursesEmptyState onAction={onNavigateToEditor} />
              : <StudentNoCoursesEmptyState />
          }
        />
      </div>

    </div>
  );
};

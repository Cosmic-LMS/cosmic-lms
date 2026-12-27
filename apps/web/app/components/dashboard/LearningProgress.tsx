'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { BookOpen, CheckCircle2, BarChart3 } from 'lucide-react';
import { Course, Profession } from '@/app/types';
import { ProfessionSelector } from './ProfessionSelector';

interface LearningProgressProps {
  courses: Course[];
  professions: Profession[];
  defaultProfessionId: number | null;
}

export const LearningProgress: React.FC<LearningProgressProps> = ({
  courses,
  professions,
  defaultProfessionId,
}) => {
  const t = useTranslations('dashboard');
  const [selectedProfessionId, setSelectedProfessionId] = useState<number | null>(defaultProfessionId);

  // Sync selection when defaultProfessionId changes (e.g., active course changes)
  useEffect(() => {
    setSelectedProfessionId(defaultProfessionId);
  }, [defaultProfessionId]);

  // Build profession options - only professions that have courses
  const professionOptions = useMemo(() => {
    const professionIdsInCourses = new Set(courses.map(c => c.professionId));
    return professions
      .filter(p => professionIdsInCourses.has(p.id))
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  }, [courses, professions]);

  // Filter courses by selected profession
  const filteredCourses = useMemo(() => {
    if (selectedProfessionId === null) return courses;
    return courses.filter(c => c.professionId === selectedProfessionId);
  }, [courses, selectedProfessionId]);

  // Calculate stats from filtered courses
  const stats = useMemo(() => {
    const totalCourses = filteredCourses.length;
    const accessibleCourses = filteredCourses.filter(c => c.isEnrolled).length;
    const totalLessons = filteredCourses.reduce((sum, c) => sum + (c.lessonsCount ?? 0), 0);
    const completedLessons = filteredCourses.reduce((sum, c) => sum + (c.completedLessonsCount ?? 0), 0);
    const accessibleLessons = filteredCourses
      .filter(c => c.isEnrolled)
      .reduce((sum, c) => sum + (c.lessonsCount ?? 0), 0);
    const lockedLessons = Math.max(0, totalLessons - accessibleLessons);

    return { totalCourses, accessibleCourses, totalLessons, completedLessons, accessibleLessons, lockedLessons };
  }, [filteredCourses]);

  // Show empty state when there are no courses at all
  if (courses.length === 0) {
    return (
      <div className="bg-[var(--cosmic-bg-card)]/80 border border-slate-800 rounded-xl p-6 h-full flex items-center justify-center">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-slate-800/80 flex items-center justify-center">
            <BarChart3 className="w-6 h-6 text-slate-500" />
          </div>
          <div>
            <h3 className="text-sm font-medium text-slate-300">{t('progressEmptyState.title')}</h3>
            <p className="text-xs text-slate-500 mt-1">{t('progressEmptyState.description')}</p>
          </div>
        </div>
      </div>
    );
  }

  const lessonProgress = stats.totalLessons > 0
    ? Math.round((stats.completedLessons / stats.totalLessons) * 100)
    : 0;

  const accessibleRemainingLessons = Math.max(stats.accessibleLessons - stats.completedLessons, 0);
  const completedPercent = stats.totalLessons > 0 ? (stats.completedLessons / stats.totalLessons) * 100 : 0;
  const accessibleRemainingPercent = stats.totalLessons > 0 ? (accessibleRemainingLessons / stats.totalLessons) * 100 : 0;
  const lockedPercent = stats.totalLessons > 0 ? (stats.lockedLessons / stats.totalLessons) * 100 : 0;

  const lessonStats = [
    {
      key: 'accessibleLessons',
      label: t('accessibleLessons'),
      value: stats.accessibleLessons,
      total: stats.totalLessons,
      icon: BookOpen,
      color: 'text-indigo-200',
      bgColor: 'bg-indigo-500/10',
      borderColor: 'border-indigo-500/20',
      courseText: stats.accessibleCourses > 0 ? t('accessibleCoursesSuffix', { count: stats.accessibleCourses }) : '',
    },
    {
      key: 'completedLessons',
      label: t('completedLessons'),
      value: stats.completedLessons,
      total: Math.max(stats.accessibleLessons, 0),
      icon: CheckCircle2,
      color: 'text-emerald-300',
      bgColor: 'bg-emerald-500/10',
      borderColor: 'border-emerald-500/20',
      courseText: stats.accessibleCourses > 0 ? t('accessibleCoursesSuffix', { count: stats.accessibleCourses }) : '',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header with profession selector */}
      {professionOptions.length > 1 && (
        <div className="flex items-center justify-end">
          <ProfessionSelector
            professions={professionOptions}
            selectedId={selectedProfessionId}
            onChange={setSelectedProfessionId}
          />
        </div>
      )}

      <div className="bg-[var(--cosmic-bg-card)]/80 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <span className="text-sm text-slate-400 block">{t('overallProgressLessons')}</span>
            <span className="text-lg font-semibold text-white">{lessonProgress}%</span>
          </div>
          <div className="text-right text-xs text-slate-500">
            {stats.completedLessons} {t('of')} {stats.totalLessons} {t('lessonsCompletedShort')}
          </div>
        </div>

        <div className="h-3 bg-slate-800 rounded-full overflow-hidden mb-2 flex">
          <div
            className="bg-gradient-to-r from-indigo-500 to-indigo-400"
            style={{ width: `${completedPercent}%` }}
          />
          <div
            className="bg-slate-700"
            style={{ width: `${accessibleRemainingPercent}%` }}
          />
          <div
            className="bg-amber-500/70"
            style={{ width: `${lockedPercent}%` }}
          />
        </div>

        <div className="flex items-center gap-3 text-[10px] text-slate-400 flex-wrap">
          <div className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-full bg-indigo-400" />
            {t('legendCompleted')}
          </div>
          <div className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-full bg-slate-600" />
            {t('legendAvailable')}
          </div>
          <div className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-full bg-amber-400" />
            {t('legendLocked')}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {lessonStats.map((stat) => (
          <div
            key={stat.key}
            className="bg-[var(--cosmic-bg-card)]/60 border border-slate-800 rounded-xl p-3 flex flex-col gap-2"
          >
            <div className={`inline-flex p-1.5 rounded-lg ${stat.bgColor} w-fit`}>
              <stat.icon className={`w-3.5 h-3.5 ${stat.color}`} />
            </div>
            <div>
              <div className="text-xs text-slate-400 uppercase tracking-wide">
                {stat.label}
              </div>
              <div className="text-xl font-semibold text-white leading-tight flex items-baseline gap-1">
                <span>{stat.value}</span>
                {stat.total > 0 && (
                  <span className="text-sm text-slate-400">
                    {t('of')} {stat.total}
                  </span>
                )}
              </div>
              {stat.courseText && (
                <div className="text-xs text-slate-500">
                  {stat.courseText}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

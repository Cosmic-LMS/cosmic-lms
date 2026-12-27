'use client';

import React, { useMemo } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { ActivityResponse } from '@/app/api/courses';

interface ActivityHeatmapProps {
  activityData?: ActivityResponse;
}

export const ActivityHeatmap: React.FC<ActivityHeatmapProps> = ({ activityData }) => {
  const t = useTranslations();
  const locale = useLocale();

  const activity = useMemo(() => activityData?.activity || [], [activityData?.activity]);

  const { weeks, months, maxCount } = useMemo(() => {
    const activityMap = new Map<string, number>();
    let max = 0;
    
    for (const item of activity) {
      activityMap.set(item.date, item.count);
      if (item.count > max) max = item.count;
    }

    const today = new Date();
    const weeksData: { date: Date; count: number }[][] = [];
    const monthsData: { label: string; weekIndex: number }[] = [];
    
    // Start from Sunday of the week 51 weeks ago (52 weeks total including current)
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - today.getDay() - 51 * 7);
    startDate.setHours(0, 0, 0, 0);

    let lastMonth = -1;

    for (let week = 0; week < 52; week++) {
      const weekData: { date: Date; count: number }[] = [];
      
      for (let day = 0; day < 7; day++) {
        const date = new Date(startDate);
        date.setDate(startDate.getDate() + week * 7 + day);
        
        // Track month changes on first day of week
        if (day === 0 && date.getMonth() !== lastMonth) {
          monthsData.push({
            label: date.toLocaleDateString(locale, { month: 'short' }),
            weekIndex: week
          });
          lastMonth = date.getMonth();
        }
        
        // Format date as YYYY-MM-DD for comparison
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const dayNum = String(date.getDate()).padStart(2, '0');
        const dateKey = `${year}-${month}-${dayNum}`;
        
        // Check if date is in the future
        const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        
        if (dateKey > todayKey) {
          weekData.push({ date, count: -1 }); // Future date
        } else {
          const count = activityMap.get(dateKey) || 0;
          weekData.push({ date, count });
        }
      }
      
      weeksData.push(weekData);
    }

    return { weeks: weeksData, months: monthsData, maxCount: max };
  }, [activity, locale]);

  const getIntensityClass = (count: number): string => {
    if (count === -1) return 'bg-transparent';
    if (count === 0) return 'bg-slate-800';
    if (maxCount === 0) return 'bg-slate-800';
    
    const intensity = count / maxCount;
    if (intensity <= 0.25) return 'bg-indigo-900/70';
    if (intensity <= 0.5) return 'bg-indigo-600/80';
    if (intensity <= 0.75) return 'bg-indigo-500';
    return 'bg-indigo-400';
  };

  const formatDate = (date: Date): string => {
    return date.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  // Calculate total activity
  const totalLessons = activity.reduce((sum, item) => sum + item.count, 0);
  const activeDays = activity.filter(item => item.count > 0).length;

  return (
    <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-xl p-6">
      {/* Stats summary */}
      <div className="flex items-center gap-6 mb-4 text-sm text-slate-400">
        <div>{t('profile.lessonsCount', { count: totalLessons })}</div>
        <div>{t('profile.activeDaysCount', { count: activeDays })}</div>
      </div>

      {/* Heatmap container */}
      <div className="w-full overflow-x-auto">
        <div className="min-w-[640px]">
          {/* Month labels */}
          <div className="flex mb-2 text-xs text-slate-500">
            {months.map((month, idx) => {
              const nextMonth = months[idx + 1];
              const weeksSpan = nextMonth
                ? nextMonth.weekIndex - month.weekIndex
                : 52 - month.weekIndex;

              return (
                <div
                  key={idx}
                  style={{ width: `${(weeksSpan / 52) * 100}%` }}
                >
                  {month.label}
                </div>
              );
            })}
          </div>

          {/* Grid - 7 rows (days) x 52 columns (weeks) */}
          <div className="grid grid-flow-col gap-1" style={{ gridTemplateRows: 'repeat(7, 1fr)', gridTemplateColumns: 'repeat(52, 1fr)' }}>
            {weeks.map((week, weekIndex) => (
              week.map((day, dayIndex) => (
                <div
                  key={`${weekIndex}-${dayIndex}`}
                  className={`aspect-square rounded-sm ${getIntensityClass(day.count)} transition-colors hover:ring-1 hover:ring-slate-500 ${day.count >= 0 ? 'cursor-pointer' : ''}`}
                  style={{ gridRow: dayIndex + 1, gridColumn: weekIndex + 1 }}
                  title={day.count >= 0 ? `${formatDate(day.date)}: ${t('profile.lessonsCount', { count: day.count })}` : ''}
                />
              ))
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex justify-end items-center gap-1 mt-4 text-xs text-slate-500">
        <span>{t('profile.less')}</span>
        <div className="w-[10px] h-[10px] rounded-sm bg-slate-800"></div>
        <div className="w-[10px] h-[10px] rounded-sm bg-indigo-900/70"></div>
        <div className="w-[10px] h-[10px] rounded-sm bg-indigo-600/80"></div>
        <div className="w-[10px] h-[10px] rounded-sm bg-indigo-500"></div>
        <div className="w-[10px] h-[10px] rounded-sm bg-indigo-400"></div>
        <span>{t('profile.more')}</span>
      </div>
    </div>
  );
};

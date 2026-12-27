'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Course } from '@/app/types';
import { Book, FileText } from 'lucide-react';
import { CoverImage } from '../ui/CoverImage';
import { ActivityHeatmap } from './ActivityHeatmap';
import { MomentumCard } from './MomentumCard';
import { ActivityResponse } from '@/app/api/courses';

interface ProfileProps {
  courses: Course[];
  userName?: string;
  avatarUrl?: string | null;
  activityData?: ActivityResponse;
  totalCoursesCompleted: number;
  totalLessonsCompleted: number;
}

export const Profile: React.FC<ProfileProps> = ({
  courses,
  userName = 'Commander',
  avatarUrl,
  activityData,
  totalCoursesCompleted,
  totalLessonsCompleted,
}) => {
  const t = useTranslations();

  return (
    <div className="max-w-5xl mx-auto space-y-8">
       {/* Profile Header */}
       <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-4 md:p-8 flex flex-row items-center gap-4 md:gap-8">
          <div className="relative">
              <div className="w-16 h-16 md:w-24 md:h-24 rounded-full bg-gradient-to-tr from-cyan-400 to-blue-600 p-1">
                  <div className="w-full h-full rounded-full bg-[var(--cosmic-bg-card)] overflow-hidden">
                      <img
                        src={avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(userName)}`}
                        alt="Avatar"
                        className="w-full h-full object-cover"
                      />
                  </div>
              </div>
          </div>

          <div className="flex-1">
              <h1 className="text-xl md:text-2xl font-bold text-white">{userName}</h1>
          </div>
       </div>

       {/* Momentum */}
       <MomentumCard />

       {/* Stats Overview */}
       <div className="grid grid-cols-2 gap-4">
           <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 p-5 rounded-xl">
               <div className="flex items-center gap-3 mb-2">
                   <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-400"><Book className="w-5 h-5"/></div>
                   <span className="text-slate-400 text-sm">{t('profile.coursesCompleted')}</span>
               </div>
               <div className="text-2xl font-bold text-white pl-1">{totalCoursesCompleted}</div>
           </div>
           <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 p-5 rounded-xl">
               <div className="flex items-center gap-3 mb-2">
                   <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-400"><FileText className="w-5 h-5"/></div>
                   <span className="text-slate-400 text-sm">{t('profile.lessonsCompleted')}</span>
               </div>
               <div className="text-2xl font-bold text-white pl-1">{totalLessonsCompleted}</div>
           </div>
       </div>

       {/* Learning Heatmap */}
       <div>
           <h2 className="text-lg font-bold text-white mb-4">{t('profile.learningHeatmap')}</h2>
           <ActivityHeatmap activityData={activityData} />
       </div>

       {/* Course Progress */}
       {courses.length > 0 && (
         <div>
             <h2 className="text-lg font-bold text-white mb-4">{t('profile.courseProgress')}</h2>
             <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-xl p-6 space-y-4">
                 {courses.map(course => (
                     <div key={course.id} className="flex items-center gap-4">
                         <div className="w-24 rounded-lg bg-slate-800 flex items-center justify-center flex-shrink-0 overflow-hidden" style={{ aspectRatio: '16/9' }}>
                             <CoverImage
                                 src={course.logoUrl}
                                 alt={course.title}
                                 className="w-full h-full object-cover"
                                 fallback={<Book className="w-6 h-6 text-slate-500" />}
                             />
                         </div>
                         <div className="flex-1 min-w-0">
                             <h3 className="text-sm font-medium text-white truncate">{course.title}</h3>
                             <div className="flex items-center gap-2 mt-1">
                                 <div className="flex-1 bg-slate-800 rounded-full h-1.5">
                                     <div
                                         className="bg-gradient-to-r from-indigo-500 to-purple-500 h-1.5 rounded-full transition-all"
                                         style={{ width: `${course.progress || 0}%` }}
                                     />
                                 </div>
                                 <span className="text-xs text-slate-400 flex-shrink-0">{course.progress || 0}%</span>
                             </div>
                         </div>
                     </div>
                 ))}
             </div>
         </div>
       )}
    </div>
  );
};

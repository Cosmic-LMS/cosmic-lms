'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChevronDown, List, CheckCircle, FileText, Clock, ClipboardCheck } from 'lucide-react';
import { VideoIcon } from '@/app/components/icons/VideoIcon';
import { motion, AnimatePresence } from 'framer-motion';

interface Lesson {
  id: number;
  title: string;
  type: string;
  durationSec?: number;
  isActive?: boolean;
  isCompleted?: boolean;
}

interface Section {
  id: number;
  title: string;
  isActive?: boolean;
  lessons: Lesson[];
}

interface SectionsAccordionProps {
  sections: Section[];
  currentLessonId: number | string;
  editMode: boolean;
  showAllLessons: boolean;
  openSections: number[];
  onToggleAllLessons: () => void;
  onToggleSection: (index: number) => void;
  getLessonHref: (lessonId: number) => string;
}

export function SectionsAccordion({
  sections,
  currentLessonId,
  editMode,
  showAllLessons,
  openSections,
  onToggleAllLessons,
  onToggleSection,
  getLessonHref,
}: SectionsAccordionProps) {
  const t = useTranslations('lesson.courseContent');
  const totalLessons = sections.reduce((total, section) => total + section.lessons.length, 0);

  return (
    <div>
      <button
        onClick={onToggleAllLessons}
        className="w-full flex items-center justify-between px-2 py-2 text-slate-400 hover:text-white transition-colors rounded-lg hover:bg-white/5"
      >
        <div className="flex items-center gap-2">
          <List className="w-4 h-4" />
          <span className="text-sm">{t('allLessons', { count: totalLessons })}</span>
        </div>
        <ChevronDown className={`w-4 h-4 transition-transform ${showAllLessons ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {showAllLessons && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="space-y-2 pt-2">
              {sections.map((section, index) => (
                <div key={section.id} className="rounded-xl border border-white/10 bg-[var(--cosmic-bg-card)]/40 overflow-hidden">
                  <button
                    onClick={() => onToggleSection(index)}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300 truncate">
                      {editMode && section.isActive === false && (
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-600 flex-shrink-0" title={t('inactive')} />
                      )}
                      {section.title}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 transition-transform flex-shrink-0 ${openSections.includes(index) ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {openSections.includes(index) && (
                    <div className="border-t border-white/5 px-1 pb-2 pt-1">
                      {section.lessons.map(lesson => {
                        const isActive = String(lesson.id) === String(currentLessonId);
                        const Icon = lesson.isCompleted && !editMode
                          ? CheckCircle
                          : lesson.type === 'video' ? VideoIcon
                          : lesson.type === 'task' ? ClipboardCheck
                          : FileText;
                        const iconColor = lesson.isCompleted && !editMode
                          ? 'text-emerald-500'
                          : isActive ? 'text-indigo-400' : 'text-slate-500';

                        const isInactive = editMode && lesson.isActive === false;

                        return (
                          <Link
                            key={lesson.id}
                            href={getLessonHref(lesson.id)}
                            className={`w-full text-left flex items-start gap-2 px-2 py-1.5 rounded-lg mx-1 ${
                              isActive ? 'bg-indigo-500/20' : 'hover:bg-white/5'
                            } ${isInactive ? 'opacity-50' : ''}`}
                          >
                            <Icon className={`w-3.5 h-3.5 flex-shrink-0 mt-0.5 ${iconColor}`} />
                            <span className={`flex-1 min-w-0 text-xs ${isActive ? 'text-white font-medium' : 'text-slate-400'}`}>
                              {lesson.title}
                            </span>
                            {lesson.durationSec ? (
                              <span className="flex items-center justify-end text-[10px] text-slate-500 flex-shrink-0 mt-0.5 whitespace-nowrap tabular-nums min-w-[4rem]">
                                <Clock className="w-3 h-3 mr-0.5" />
                                {t('duration', { minutes: Math.round(lesson.durationSec / 60) })}
                              </span>
                            ) : null}
                            {isInactive && (
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-600 flex-shrink-0 mt-1" title={t('inactive')} />
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

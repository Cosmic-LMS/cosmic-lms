'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Circle,
  ChevronDown,
  ChevronUp,
  Palette,
  Briefcase,
  BookOpen,
  Video,
  Users,
  X,
  Rocket,
  ArrowRight,
} from 'lucide-react';
import { OnboardingProgressData, dismissOnboarding } from '@/app/api/settings';
import { useRouter } from 'next/navigation';

const ONBOARDING_COLLAPSED_KEY = 'onboarding_collapsed';

interface OnboardingChecklistProps {
  progress: OnboardingProgressData;
  onDismiss: () => void;
}

const TASKS = [
  {
    id: 'branding',
    icon: Palette,
    link: '/settings/school?tab=general',
    check: (p: OnboardingProgressData) => p.brandingCustomized,
  },
  {
    id: 'profession',
    icon: Briefcase,
    link: '/editor',
    check: (p: OnboardingProgressData) => p.professionsCount > 0,
  },
  {
    id: 'course',
    icon: BookOpen,
    link: '/editor',
    check: (p: OnboardingProgressData) => p.coursesCount > 0,
  },
  {
    id: 'lesson',
    icon: Video,
    link: '/editor',
    check: (p: OnboardingProgressData) => p.lessonsCount > 0,
  },
  {
    id: 'students',
    icon: Users,
    link: '/students',
    check: (p: OnboardingProgressData) => p.studentsCount > 0,
  },
];

export const OnboardingChecklist: React.FC<OnboardingChecklistProps> = ({
  progress,
  onDismiss,
}) => {
  const t = useTranslations('onboarding');
  const router = useRouter();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const [dismissError, setDismissError] = useState<string | null>(null);
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(ONBOARDING_COLLAPSED_KEY);
    // Expand by default on first visit (no stored value)
    setIsExpanded(stored !== 'true');
    setHasHydrated(true);
  }, []);

  useEffect(() => {
    if (hasHydrated) {
      localStorage.setItem(ONBOARDING_COLLAPSED_KEY, (!isExpanded).toString());
    }
  }, [isExpanded, hasHydrated]);

  const completedCount = TASKS.filter((task) => task.check(progress)).length;
  const totalCount = TASKS.length;
  const progressPercent = Math.round((completedCount / totalCount) * 100);
  const isComplete = completedCount === totalCount;

  // Find the first incomplete task (the "current" step)
  const currentTaskIndex = TASKS.findIndex((task) => !task.check(progress));

  const handleDismiss = async () => {
    setIsDismissing(true);
    setDismissError(null);
    try {
      await dismissOnboarding();
      onDismiss();
    } catch (error) {
      console.error('Failed to dismiss onboarding:', error);
      setDismissError(t('checklist.dismissError'));
    } finally {
      setIsDismissing(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-gradient-to-br from-indigo-900/40 via-[var(--cosmic-bg-card)] to-purple-900/20
                 border border-indigo-500/30 rounded-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="p-6 pb-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center">
              <Rocket className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white">
                {t('checklist.title')}
              </h3>
              <p className="text-sm text-slate-400">
                {t('checklist.subtitle', { completed: completedCount, total: totalCount })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-2 text-slate-400 hover:text-white transition-colors"
            >
              {isExpanded ? (
                <ChevronUp className="w-5 h-5" />
              ) : (
                <ChevronDown className="w-5 h-5" />
              )}
            </button>
            {isComplete && (
              <button
                onClick={handleDismiss}
                disabled={isDismissing}
                className="p-2 text-slate-400 hover:text-white transition-colors"
                title={t('checklist.dismiss')}
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-indigo-500 to-purple-500"
              initial={{ width: 0 }}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.5 }}
            />
          </div>
        </div>

        {/* Dismiss Error */}
        {dismissError && (
          <div className="mt-3 px-3 py-2 bg-red-900/20 border border-red-500/30 rounded-lg text-sm text-red-400">
            {dismissError}
          </div>
        )}
      </div>

      {/* Task List */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="border-t border-slate-800"
          >
            <div className="p-4 space-y-1.5">
              {TASKS.map((task, index) => {
                const isCompleted = task.check(progress);
                const isCurrent = index === currentTaskIndex;
                const Icon = task.icon;

                return (
                  <motion.button
                    key={task.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.05 }}
                    onClick={() => !isCompleted && router.push(task.link)}
                    disabled={isCompleted}
                    className={`w-full flex items-center gap-3 rounded-xl transition-all
                      ${
                        isCompleted
                          ? 'p-2.5 bg-teal-900/10 border border-teal-500/15'
                          : isCurrent
                            ? 'p-3.5 bg-indigo-500/10 border border-indigo-500/30 shadow-lg shadow-indigo-500/5 cursor-pointer'
                            : 'p-2.5 bg-slate-800/30 border border-transparent hover:border-slate-700/50 hover:bg-slate-800/50 cursor-pointer opacity-50'
                      }`}
                  >
                    <div
                      className={`rounded-lg flex items-center justify-center flex-shrink-0
                      ${isCompleted
                        ? 'w-7 h-7 bg-teal-500/20'
                        : isCurrent
                          ? 'w-9 h-9 bg-indigo-500/20'
                          : 'w-7 h-7 bg-slate-700/50'
                      }`}
                    >
                      <Icon
                        className={`${isCompleted
                          ? 'w-3.5 h-3.5 text-teal-400'
                          : isCurrent
                            ? 'w-[18px] h-[18px] text-indigo-400'
                            : 'w-3.5 h-3.5 text-slate-500'
                        }`}
                      />
                    </div>
                    <div className="flex-1 text-left">
                      <p className={`font-medium ${
                        isCompleted
                          ? 'text-sm text-teal-300/70'
                          : isCurrent
                            ? 'text-base text-white'
                            : 'text-sm text-slate-400'
                      }`}>
                        {t(`tasks.${task.id}.title`)}
                      </p>
                      {isCurrent && (
                        <p className="text-xs text-slate-400 mt-0.5">
                          {t(`tasks.${task.id}.description`)}
                        </p>
                      )}
                    </div>
                    {isCompleted ? (
                      <CheckCircle2 className="w-4 h-4 text-teal-400/60 flex-shrink-0" />
                    ) : isCurrent ? (
                      <ArrowRight className="w-5 h-5 text-indigo-400 flex-shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-700 flex-shrink-0" />
                    )}
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

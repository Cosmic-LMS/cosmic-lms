'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { motion } from 'framer-motion';
import { BookOpen, GraduationCap, Sparkles, Rocket, Users } from 'lucide-react';
import { Button } from '../ui/Button';

interface EmptyStateProps {
  onAction?: () => void;
}

/**
 * Animated illustration for empty states - Books/Learning theme
 */
const LearningIllustration: React.FC<{ variant: 'staff' | 'student' }> = ({ variant }) => {
  const isStaff = variant === 'staff';

  return (
    <div className="relative w-32 h-32 mb-6">
      {/* Background glow */}
      <div className={`absolute inset-0 rounded-full blur-2xl opacity-20 ${
        isStaff ? 'bg-indigo-500' : 'bg-purple-500'
      }`} />

      {/* Main circle */}
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5 }}
        className={`absolute inset-0 rounded-full border-2 border-dashed ${
          isStaff ? 'border-indigo-500/30' : 'border-purple-500/30'
        }`}
      />

      {/* Inner circle with icon */}
      <motion.div
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className={`absolute inset-4 rounded-full flex items-center justify-center ${
          isStaff
            ? 'bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-indigo-500/30'
            : 'bg-gradient-to-br from-purple-500/20 to-pink-500/20 border border-purple-500/30'
        }`}
      >
        {isStaff ? (
          <BookOpen className="w-10 h-10 text-indigo-400" />
        ) : (
          <GraduationCap className="w-10 h-10 text-purple-400" />
        )}
      </motion.div>

      {/* Floating decorative elements */}
      <motion.div
        animate={{ y: [-3, 3, -3] }}
        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -top-1 right-2"
      >
        <Sparkles className={`w-5 h-5 ${isStaff ? 'text-indigo-400/60' : 'text-purple-400/60'}`} />
      </motion.div>

      <motion.div
        animate={{ y: [3, -3, 3] }}
        transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
        className="absolute bottom-2 -left-1"
      >
        {isStaff ? (
          <Users className="w-4 h-4 text-teal-400/60" />
        ) : (
          <Rocket className="w-4 h-4 text-pink-400/60" />
        )}
      </motion.div>
    </div>
  );
};

/**
 * Empty state for Staff (admin/teacher) when no courses exist
 * Shows a friendly message about creating courses
 */
export const StaffNoCoursesEmptyState: React.FC<EmptyStateProps> = ({ onAction }) => {
  const t = useTranslations('dashboard.emptyStates');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-12 px-8 text-center"
    >
      <LearningIllustration variant="staff" />

      <h3 className="text-lg font-semibold text-white mb-2">
        {t('staff.noCourses.title')}
      </h3>
      <p className="text-slate-400 max-w-md mb-6">
        {t('staff.noCourses.description')}
      </p>

      {onAction && (
        <Button onClick={onAction} variant="secondary">
          {t('staff.noCourses.action')}
        </Button>
      )}
    </motion.div>
  );
};

/**
 * Rocket illustration for hero placeholder
 */
const RocketIllustration: React.FC = () => (
  <div className="relative w-24 h-24">
    <motion.div
      animate={{ y: [-4, 4, -4], rotate: [0, 3, 0, -3, 0] }}
      transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      className="w-full h-full rounded-xl bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 flex items-center justify-center"
    >
      <Rocket className="w-10 h-10 text-indigo-400" />
    </motion.div>
    {/* Trail particles */}
    <motion.div
      animate={{ opacity: [0.3, 0.6, 0.3], scale: [0.8, 1, 0.8] }}
      transition={{ duration: 2, repeat: Infinity }}
      className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-orange-400/30 blur-sm"
    />
  </div>
);

/**
 * Empty state for Staff main dashboard area when no courses
 * Styled to look like a placeholder for the hero course card
 */
export const StaffDashboardEmptyState: React.FC<EmptyStateProps> = ({ onAction }) => {
  const t = useTranslations('dashboard.emptyStates');

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="group relative bg-[var(--cosmic-bg-card)]/30 rounded-2xl border-2 border-dashed border-slate-700/50 p-6 sm:p-8 overflow-hidden h-full"
    >
      {/* Subtle gradient background */}
      <div className="absolute top-0 right-0 w-full h-full bg-gradient-to-l from-indigo-900/5 to-transparent pointer-events-none" />

      <div className="relative z-10 flex flex-col sm:flex-row gap-6 items-center justify-between">
        <div className="space-y-4 flex-1 text-center sm:text-left">
          {/* Placeholder badge */}
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-slate-800/50 border border-slate-700/50 text-slate-400 text-xs font-medium">
            <span className="relative flex h-2 w-2">
              <span className="relative inline-flex rounded-full h-2 w-2 bg-slate-500"></span>
            </span>
            <span>{t('staff.dashboard.badge')}</span>
          </div>

          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-white/80 mb-2">
              {t('staff.dashboard.title')}
            </h2>
            <p className="text-slate-400 max-w-md">
              {t('staff.dashboard.description')}
            </p>
          </div>

          {onAction && (
            <div className="pt-2">
              <Button onClick={onAction} icon={<Rocket className="w-4 h-4" />}>
                {t('staff.dashboard.action')}
              </Button>
            </div>
          )}
        </div>

        {/* Decorative rocket illustration */}
        <div className="hidden sm:block">
          <RocketIllustration />
        </div>
      </div>
    </motion.div>
  );
};

/**
 * Empty state for Students when no courses are available to them
 */
export const StudentNoCoursesEmptyState: React.FC<EmptyStateProps> = ({ onAction }) => {
  const t = useTranslations('dashboard.emptyStates');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-12 px-8 text-center"
    >
      <LearningIllustration variant="student" />

      <h3 className="text-lg font-semibold text-white mb-2">
        {t('student.noCourses.title')}
      </h3>
      <p className="text-slate-400 max-w-md">
        {t('student.noCourses.description')}
      </p>
    </motion.div>
  );
};

/**
 * Empty state for Students when courses exist but they haven't enrolled in any
 */
export const StudentNoActiveCourseEmptyState: React.FC<EmptyStateProps> = ({ onAction }) => {
  const t = useTranslations('dashboard.emptyStates');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-12 px-8 text-center"
    >
      <LearningIllustration variant="student" />

      <h3 className="text-lg font-semibold text-white mb-2">
        {t('student.noActiveCourse.title')}
      </h3>
      <p className="text-slate-400 max-w-md">
        {t('student.noActiveCourse.description')}
      </p>
    </motion.div>
  );
};

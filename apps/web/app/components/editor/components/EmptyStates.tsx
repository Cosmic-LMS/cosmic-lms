'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { motion } from 'framer-motion';
import { Briefcase, BookOpen, Layers, Plus } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';

interface EmptyStateProps {
  onAction: () => void;
}

/**
 * Empty state when no professions exist - shown to new school founders
 */
export const NoProfessionsEmptyState: React.FC<EmptyStateProps> = ({ onAction }) => {
  const t = useTranslations('editor.emptyStates');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-16 px-8 text-center"
    >
      <div className="w-20 h-20 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center mb-6">
        <Briefcase className="w-10 h-10 text-indigo-400" />
      </div>
      <h3 className="text-xl font-semibold text-white mb-2">
        {t('noProfessions.title')}
      </h3>
      <p className="text-slate-400 max-w-md mb-6">
        {t('noProfessions.description')}
      </p>
      <Button onClick={onAction} icon={<Plus className="w-4 h-4" />}>
        {t('noProfessions.action')}
      </Button>

      {/* Hint about hierarchy */}
      <div className="mt-8 p-4 bg-slate-800/50 rounded-xl border border-slate-700 max-w-sm">
        <p className="text-xs text-slate-500">
          {t('noProfessions.hint')}
        </p>
      </div>
    </motion.div>
  );
};

interface NoCoursesEmptyStateProps extends EmptyStateProps {
  professionName: string;
}

/**
 * Empty state when a profession is selected but has no courses
 */
export const NoCoursesEmptyState: React.FC<NoCoursesEmptyStateProps> = ({
  onAction,
  professionName,
}) => {
  const t = useTranslations('editor.emptyStates');

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex flex-col items-center justify-center py-12 px-6 text-center
                 bg-slate-800/30 rounded-xl border border-dashed border-slate-700"
    >
      <div className="w-16 h-16 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center mb-4">
        <BookOpen className="w-8 h-8 text-teal-400" />
      </div>
      <h4 className="text-lg font-medium text-white mb-2">
        {t('noCourses.title')}
      </h4>
      <p className="text-sm text-slate-400 max-w-xs mb-4">
        {t('noCourses.description', { profession: professionName })}
      </p>
      <Button variant="secondary" size="sm" onClick={onAction} icon={<Plus className="w-3 h-3" />}>
        {t('noCourses.action')}
      </Button>
    </motion.div>
  );
};

/**
 * Empty state when a course is expanded but has no sections
 */
export const NoSectionsEmptyState: React.FC<EmptyStateProps> = ({ onAction }) => {
  const t = useTranslations('editor.emptyStates');

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex items-center gap-4 p-4 bg-slate-800/20 rounded-lg border border-dashed border-slate-700"
    >
      <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center">
        <Layers className="w-5 h-5 text-purple-400" />
      </div>
      <div className="flex-1">
        <p className="text-sm text-slate-300">{t('noSections.title')}</p>
        <p className="text-xs text-slate-500">{t('noSections.description')}</p>
      </div>
      <Button variant="ghost" size="sm" onClick={onAction}>
        <Plus className="w-4 h-4" />
      </Button>
    </motion.div>
  );
};

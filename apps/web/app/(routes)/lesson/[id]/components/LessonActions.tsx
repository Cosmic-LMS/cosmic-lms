'use client';

import React, { useState } from 'react';
import { ChevronRight, CheckCircle, RotateCcw, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { motion, AnimatePresence } from 'framer-motion';

interface LessonActionsProps {
  isLessonCompleted: boolean;
  allInteractiveBlocksCompleted: boolean;
  onCompleteLesson: (e?: React.MouseEvent) => void;
  onNext: () => void;
  onResetProgress?: () => Promise<void>;
  tLesson: (key: string) => string;
}

/**
 * Lesson action buttons (complete/next)
 */
export function LessonActions({
  isLessonCompleted,
  allInteractiveBlocksCompleted,
  onCompleteLesson,
  onNext,
  onResetProgress,
  tLesson,
}: LessonActionsProps) {
  const [isResetting, setIsResetting] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);

  const handleReset = async () => {
    if (!onResetProgress || isResetting) return;
    setIsResetting(true);
    try {
      await onResetProgress();
    } finally {
      setIsResetting(false);
    }
  };

  const handleComplete = async (e: React.MouseEvent) => {
    if (isCompleting) return;
    setIsCompleting(true);
    await onCompleteLesson(e);
    // Small delay to show the success animation before state changes
    setTimeout(() => setIsCompleting(false), 300);
  };

  // Don't show anything if conditions are not met
  if (!isLessonCompleted && !allInteractiveBlocksCompleted) {
    return null;
  }

  return (
    <motion.div 
      className="pt-8 mt-8 border-t border-white/5 flex justify-stretch sm:justify-end"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
    >
      <AnimatePresence mode="wait">
        {!isLessonCompleted && allInteractiveBlocksCompleted ? (
          <motion.div
            key="complete-button"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9, y: -10 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
          >
            <Button 
              onClick={handleComplete}
              disabled={isCompleting}
              size="lg" 
              icon={isCompleting ? <Loader2 className="w-5 h-5 animate-spin"/> : <CheckCircle className="w-5 h-5"/>}
              className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 border-0 shadow-lg shadow-indigo-500/25 transition-all duration-300 hover:shadow-xl hover:shadow-indigo-500/30 hover:scale-[1.02]"
              data-testid="complete-lesson-button"
            >
              {isCompleting ? tLesson('completing') : tLesson('completeLesson')}
            </Button>
          </motion.div>
        ) : isLessonCompleted ? (
          <motion.div 
            key="completed-state"
            className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center sm:gap-4"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          >
            {/* Success celebration */}
            <motion.div
              className="flex min-w-0 items-center justify-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-2 sm:justify-start"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.1 }}
            >
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ 
                  type: 'spring', 
                  stiffness: 200, 
                  damping: 15,
                  delay: 0.2 
                }}
              >
                <CheckCircle className="w-5 h-5 text-emerald-400" />
              </motion.div>
              <motion.span 
                className="text-emerald-400 font-medium"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.3 }}
                data-testid="lesson-completed-indicator"
              >
                {tLesson('lessonCompleted')}
              </motion.span>
              <motion.div
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.4 }}
              >
                <Sparkles className="w-4 h-4 text-emerald-400/60" />
              </motion.div>
            </motion.div>

            {/* Next lesson button */}
            <motion.div
              className="flex items-center gap-3"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.3 }}
            >
              <Button 
                onClick={onNext} 
                size="lg" 
                variant="primary"
                icon={<ChevronRight className="w-5 h-5"/>}
                className="w-full bg-slate-800 hover:bg-slate-700 border-slate-700 transition-all duration-300 hover:scale-[1.02] sm:w-auto"
                data-testid="next-lesson-button"
              >
                {tLesson('nextLesson')}
              </Button>

              {onResetProgress && (
                <motion.button
                  onClick={handleReset}
                  disabled={isResetting}
                  className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-slate-900/35 text-slate-400 transition-all duration-200 hover:bg-slate-800/70 hover:text-slate-200 disabled:opacity-50 sm:h-auto sm:w-auto sm:bg-transparent sm:p-2"
                  title={tLesson('resetProgress')}
                  data-testid="reset-progress-button"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.5 }}
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.95 }}
                >
                  {isResetting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-5 h-5" />
                  )}
                </motion.button>
              )}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}

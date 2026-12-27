'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ModuleProgress } from './types'
import { ChevronRight, ChevronLeft, BookOpen, CheckCircle, Lock } from 'lucide-react'
import { useTranslations } from 'next-intl'

interface ModuleProgressPanelProps {
  modules: ModuleProgress[]
  isDragging?: boolean
}

export function ModuleProgressPanel({ modules, isDragging }: ModuleProgressPanelProps) {
  const t = useTranslations('career')
  const [isCollapsed, setIsCollapsed] = useState(false)

  // Sort modules by position
  const sortedModules = [...modules].sort((a, b) => a.position - b.position)

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="absolute top-28 z-20 left-4 right-4 sm:left-6 sm:right-auto sm:w-72 md:left-8 select-none"
      style={{ pointerEvents: isDragging ? 'none' : 'auto' }}
    >
      <div className="flex items-start gap-2">
        {/* Toggle button */}
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="mt-2 rounded-lg border border-white/10 bg-[var(--cosmic-bg-card)]/80 p-2 text-slate-400 shadow-lg backdrop-blur-xl transition-colors hover:bg-slate-800/80 hover:text-white"
        >
          {isCollapsed ? (
            <ChevronLeft className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </button>

        {/* Panel */}
        <AnimatePresence>
          {!isCollapsed && (
            <motion.div
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={{ opacity: 0, width: 0 }}
              className="overflow-hidden rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)]/80 shadow-xl backdrop-blur-xl"
            >
              <div className="p-4">
                <h3 className="mb-3 text-sm font-semibold text-white">{t('courseProgress')}</h3>
                <div className="space-y-3">
                  {sortedModules.map((module) => {
                    const isLocked = module.isEnrolled === false;
                    return (
                      <div key={module.id} className={`min-w-[200px] ${isLocked ? 'opacity-60' : ''}`}>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span
                            className="text-xs font-medium text-slate-300 line-clamp-2"
                            title={module.name}
                          >
                            {module.name}
                          </span>
                          <span className="text-xs text-slate-500 shrink-0">
                            {isLocked ? '' : `${module.completed}/${module.total}`}
                          </span>
                        </div>

                        {/* Progress bar */}
                        <div className="relative h-2 overflow-hidden rounded-full bg-slate-700/50">
                          {!isLocked && (
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${module.percentage}%` }}
                              transition={{ duration: 0.5, ease: 'easeOut' }}
                              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-indigo-500 to-purple-500"
                            />
                          )}
                        </div>

                        {/* Percentage / Status */}
                        <div className="mt-1 flex items-center justify-between text-[10px]">
                          <span className="flex items-center gap-1 text-slate-500">
                            {isLocked ? (
                              <>
                                <Lock className="h-3 w-3 text-slate-400" />
                                <span className="text-slate-400">{t('notEnrolled')}</span>
                              </>
                            ) : module.percentage === 100 ? (
                              <>
                                <CheckCircle className="h-3 w-3 text-green-400" />
                                <span className="text-green-400">{t('complete')}</span>
                              </>
                            ) : (
                              <>
                                <BookOpen className="h-3 w-3" />
                                <span>{t('inProgress')}</span>
                              </>
                            )}
                          </span>
                          <span className="font-medium text-indigo-400">
                            {isLocked ? '' : `${module.percentage}%`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

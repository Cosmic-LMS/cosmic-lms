"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  Link2,
  X,
  GitMerge,
  LayoutGrid,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useTranslations } from "next-intl";

interface EditorToolbarProps {
  isCreatingConnection: boolean;
  connectionSource: number | null;
  onCancelConnection: () => void;
  lessonTitles: Record<number, string>;
  onOpenCourseEditor?: () => void;
  onRecalculateLayout?: () => void;
  isRecalculating?: boolean;
  isDragging?: boolean;
  missingLessonsCount?: number;
  onRebuild?: () => void;
  isRebuilding?: boolean;
}

export function EditorToolbar({
  isCreatingConnection,
  connectionSource,
  onCancelConnection,
  lessonTitles,
  onOpenCourseEditor,
  onRecalculateLayout,
  isRecalculating = false,
  isDragging,
  missingLessonsCount = 0,
  onRebuild,
  isRebuilding = false,
}: EditorToolbarProps) {
  const t = useTranslations("career.editor");

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="absolute left-6 top-24 z-30 flex flex-col gap-2"
      style={{ pointerEvents: isDragging ? 'none' : 'auto' }}
    >
      {/* Connection creation mode indicator */}
      <AnimatePresence>
        {isCreatingConnection && connectionSource && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="rounded-xl border border-cyan-500/30 bg-[var(--cosmic-bg-card)]/90 px-4 py-3 shadow-lg backdrop-blur-md"
          >
            <div className="flex items-center gap-3">
              <Link2 className="h-5 w-5 text-cyan-400" />
              <div>
                <p className="text-sm font-medium text-white">{t("creatingConnection")}</p>
                <p className="text-xs text-cyan-300">
                  {t("from")} {lessonTitles[connectionSource] || `Lesson ${connectionSource}`}
                </p>
                <p className="mt-1 text-xs text-slate-400">{t("clickTargetNode")}</p>
              </div>
              <button
                onClick={onCancelConnection}
                className="ml-2 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tools panel */}
      {!isCreatingConnection && (
        <>
          <div className="flex flex-col gap-1 rounded-xl border border-white/10 bg-[var(--cosmic-bg-card)]/80 p-1.5 shadow-lg backdrop-blur-md">
            {/* Recalculate Layout button */}
            {onRecalculateLayout && (
              <button
                onClick={onRecalculateLayout}
                disabled={isRecalculating}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                title={t("autoLayoutTitle")}
              >
                {isRecalculating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LayoutGrid className="h-4 w-4" />
                )}
                <span>{t("autoLayout")}</span>
              </button>
            )}

            {/* Course Links button */}
            {onOpenCourseEditor && (
              <button
                onClick={onOpenCourseEditor}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <GitMerge className="h-4 w-4" />
                <span>{t("courseLinks")}</span>
              </button>
            )}

            {/* Rebuild Path button */}
            {onRebuild && (
              <button
                onClick={onRebuild}
                disabled={isRebuilding}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                title={t("rebuildPathTitle")}
              >
                {isRebuilding ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                <span>{isRebuilding ? t("rebuilding") : t("rebuildPath")}</span>
              </button>
            )}
          </div>

          {/* Missing lessons badge */}
          {missingLessonsCount > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 shadow-lg backdrop-blur-md">
              <p className="text-sm text-amber-300">
                {t("missingLessons", { count: missingLessonsCount })}
              </p>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}

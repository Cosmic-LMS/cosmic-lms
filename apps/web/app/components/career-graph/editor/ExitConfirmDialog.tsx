"use client";

import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, X, Save, LogOut } from "lucide-react";
import { useTranslations } from "next-intl";

interface ExitConfirmDialogProps {
  isOpen: boolean;
  onSaveAndExit: () => void;
  onExitWithoutSaving: () => void;
  onCancel: () => void;
  isSaving?: boolean;
}

export function ExitConfirmDialog({
  isOpen,
  onSaveAndExit,
  onExitWithoutSaving,
  onCancel,
  isSaving = false,
}: ExitConfirmDialogProps) {
  const t = useTranslations("career.editor");

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4"
          onClick={onCancel}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.15 }}
            className="w-full max-w-md rounded-2xl border border-slate-700/50 bg-[var(--cosmic-bg-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-full bg-amber-500/20 p-2">
                  <AlertTriangle className="h-5 w-5 text-amber-400" />
                </div>
                <h3 className="text-base font-semibold text-white">
                  {t("unsavedChangesTitle")}
                </h3>
              </div>
              <button
                type="button"
                onClick={onCancel}
                disabled={isSaving}
                className="text-slate-400 transition hover:text-white disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-5 text-sm text-slate-300">
              {t("unsavedChangesMessage")}
            </p>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onSaveAndExit}
                disabled={isSaving}
                className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {isSaving ? t("saving") : t("saveAndExit")}
              </button>
              <button
                type="button"
                onClick={onExitWithoutSaving}
                disabled={isSaving}
                className="flex items-center justify-center gap-2 rounded-lg bg-slate-700 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-600 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                {t("exitWithoutSaving")}
              </button>
              <button
                type="button"
                onClick={onCancel}
                disabled={isSaving}
                className="rounded-lg px-4 py-2 text-sm text-slate-400 transition hover:text-white disabled:opacity-50"
              >
                {t("cancel")}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

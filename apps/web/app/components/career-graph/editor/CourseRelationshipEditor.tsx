"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Loader2, ArrowRight, Trash2, Plus, GitMerge } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  getCourseRelationships,
  createCourseRelationship,
  deleteCourseRelationship,
  CourseRelationshipData,
} from "@/app/api/career-graph";

interface CourseRelationshipEditorProps {
  professionId: number;
  isOpen: boolean;
  onClose: () => void;
  onDataChange: () => void;
}

export function CourseRelationshipEditor({
  professionId,
  isOpen,
  onClose,
  onDataChange,
}: CourseRelationshipEditorProps) {
  const t = useTranslations("career.editor");
  const [data, setData] = useState<CourseRelationshipData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedSource, setSelectedSource] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    const result = await getCourseRelationships(professionId);
    setData(result);
    setIsLoading(false);
  }, [professionId]);

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen, loadData]);

  const handleAddRelationship = async (targetCourseId: number) => {
    if (!selectedSource) return;

    setIsSaving(true);
    const success = await createCourseRelationship(selectedSource, targetCourseId);
    setIsSaving(false);

    if (success) {
      await loadData();
      onDataChange();
      setSelectedSource(null);
    }
  };

  const handleRemoveRelationship = async (
    sourceCourseId: number,
    targetCourseId: number
  ) => {
    if (!window.confirm(t("confirmRemoveCourseConnection"))) return;

    setIsSaving(true);
    const success = await deleteCourseRelationship(sourceCourseId, targetCourseId);
    setIsSaving(false);

    if (success) {
      await loadData();
      onDataChange();
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)] shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20">
                <GitMerge className="h-5 w-5 text-indigo-400" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-white">{t("courseConnections")}</h2>
                <p className="text-xs text-slate-400">{t("courseConnectionsDescription")}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Content */}
          <div className="max-h-[60vh] overflow-y-auto p-6">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
              </div>
            ) : data ? (
              <div className="space-y-6">
                {/* Existing relationships */}
                <div>
                  <h3 className="mb-3 text-sm font-medium uppercase tracking-wider text-slate-400">
                    {t("currentConnections")}
                  </h3>
                  {data.relationships.length === 0 ? (
                    <p className="text-sm text-slate-500">{t("noConnections")}</p>
                  ) : (
                    <div className="space-y-2">
                      {data.relationships.map((rel) => (
                        <div
                          key={`${rel.sourceCourseId}-${rel.targetCourseId}`}
                          className="flex items-center justify-between rounded-xl border border-white/5 bg-slate-800/50 px-4 py-3"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-medium text-white">
                              {rel.sourceCourseName}
                            </span>
                            <ArrowRight className="h-4 w-4 text-indigo-400" />
                            <span className="text-sm font-medium text-white">
                              {rel.targetCourseName}
                            </span>
                          </div>
                          <button
                            onClick={() =>
                              handleRemoveRelationship(rel.sourceCourseId, rel.targetCourseId)
                            }
                            disabled={isSaving}
                            className="rounded-lg p-1.5 text-red-400 transition-colors hover:bg-red-500/20"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Add new relationship */}
                <div>
                  <h3 className="mb-3 text-sm font-medium uppercase tracking-wider text-slate-400">
                    {t("addConnection")}
                  </h3>
                  <div className="rounded-xl border border-white/5 bg-slate-800/30 p-4">
                    {selectedSource ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="text-slate-400">{t("from")}</span>
                          <span className="font-medium text-white">
                            {data.courses.find((c) => c.id === selectedSource)?.title}
                          </span>
                          <button
                            onClick={() => setSelectedSource(null)}
                            className="ml-auto text-xs text-slate-500 hover:text-white"
                          >
                            {t("cancel")}
                          </button>
                        </div>
                        <p className="text-xs text-slate-500">{t("selectTargetCourse")}</p>
                        <div className="grid grid-cols-2 gap-2">
                          {data.courses
                            .filter((c) => c.id !== selectedSource)
                            .filter(
                              (c) =>
                                !data.relationships.some(
                                  (r) =>
                                    r.sourceCourseId === selectedSource &&
                                    r.targetCourseId === c.id
                                )
                            )
                            .map((course) => (
                              <button
                                key={course.id}
                                onClick={() => handleAddRelationship(course.id)}
                                disabled={isSaving}
                                className="flex items-center gap-2 rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-left text-sm text-white transition-colors hover:border-indigo-500/50 hover:bg-indigo-500/10"
                              >
                                <ArrowRight className="h-3 w-3 text-indigo-400" />
                                {course.title}
                              </button>
                            ))}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <p className="mb-3 text-xs text-slate-500">{t("selectSourceCourse")}</p>
                        <div className="grid grid-cols-2 gap-2">
                          {data.courses.map((course) => (
                            <button
                              key={course.id}
                              onClick={() => setSelectedSource(course.id)}
                              className="flex items-center gap-2 rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-left text-sm text-white transition-colors hover:border-indigo-500/50 hover:bg-indigo-500/10"
                            >
                              <Plus className="h-3 w-3 text-slate-400" />
                              {course.title}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Help text */}
                <div className="rounded-xl bg-slate-800/30 p-4">
                  <p className="text-xs leading-relaxed text-slate-400">
                    <strong className="text-slate-300">{t("howItWorks")}</strong> {t("howItWorksText")}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-center text-sm text-red-400">{t("failedToLoadData")}</p>
            )}
          </div>

          {/* Footer */}
          <div className="flex justify-end border-t border-white/10 px-6 py-4">
            <button
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-700"
            >
              {t("done")}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

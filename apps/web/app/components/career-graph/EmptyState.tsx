"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Sparkles, Loader2, AlertCircle, BookOpen, ArrowRight } from "lucide-react";
import { generateCareerPath, previewCareerPath } from "@/app/api/career-graph";
import { useTranslations } from "next-intl";

interface EmptyStateProps {
  professionId: number;
  onGenerate: () => void;
  canEdit?: boolean;
}

export function EmptyState({ professionId, onGenerate, canEdit = false }: EmptyStateProps) {
  const t = useTranslations("career");
  const router = useRouter();
  const [isGenerating, setIsGenerating] = useState(false);
  const [isCheckingLessons, setIsCheckingLessons] = useState(true);
  const [hasLessons, setHasLessons] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Check if there are lessons available for this profession
  useEffect(() => {
    const checkLessons = async () => {
      try {
        setIsCheckingLessons(true);
        const preview = await previewCareerPath(professionId);
        setHasLessons(preview !== null && preview.totalLessons > 0);
      } catch (err) {
        console.error("Error checking lessons:", err);
        setHasLessons(false);
      } finally {
        setIsCheckingLessons(false);
      }
    };

    checkLessons();
  }, [professionId]);

  const handleGenerate = async () => {
    try {
      setIsGenerating(true);
      setError(null);

      const result = await generateCareerPath(professionId);

      if (result) {
        // Refresh the graph data
        onGenerate();
      } else {
        setError("Failed to generate career path. Please try again.");
      }
    } catch (err) {
      setError("An error occurred while generating the career path.");
      console.error(err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGoToEditor = () => {
    router.push("/editor");
  };

  // Loading state while checking lessons
  if (isCheckingLessons) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--cosmic-bg)]/70">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          <p className="text-sm text-slate-400">{t("checkingLessons")}</p>
        </div>
      </div>
    );
  }

  // No lessons available - show message to create content first
  if (hasLessons === false) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--cosmic-bg)]/70">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-48 left-1/2 -z-10 h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-gradient-to-br from-amber-500/20 via-orange-500/15 to-transparent blur-3xl"
        />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md text-center"
        >
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10">
            <BookOpen className="h-10 w-10 text-amber-400" />
          </div>

          <h2 className="mb-3 text-2xl font-bold text-white">
            {t("noLessonsTitle")}
          </h2>
          <p className="mb-6 text-slate-400">{t("noLessonsDescription")}</p>

          <button
            onClick={handleGoToEditor}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-3 font-medium text-white shadow-lg shadow-amber-500/25 transition-all hover:shadow-xl hover:shadow-amber-500/30"
          >
            <ArrowRight className="h-5 w-5" />
            {t("goToEditor")}
          </button>
        </motion.div>
      </div>
    );
  }

  // Student view - no generate button, different message
  if (!canEdit) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--cosmic-bg)]/70">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-48 left-1/2 -z-10 h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-gradient-to-br from-slate-500/20 via-slate-400/15 to-transparent blur-3xl"
        />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md text-center"
        >
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl border border-slate-500/30 bg-slate-500/10">
            <Sparkles className="h-10 w-10 text-slate-400" />
          </div>

          <h2 className="mb-3 text-2xl font-bold text-white">
            {t("noPathGeneratedStudent")}
          </h2>
          <p className="text-slate-400">{t("noPathDescriptionStudent")}</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center bg-[var(--cosmic-bg)]/70">
      {/* Background gradients */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-48 left-1/2 -z-10 h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-gradient-to-br from-indigo-500/20 via-purple-500/15 to-transparent blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md text-center"
      >
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/10">
          <Sparkles className="h-10 w-10 text-indigo-400" />
        </div>

        <h2 className="mb-3 text-2xl font-bold text-white">
          {t("noPathGenerated")}
        </h2>
        <p className="mb-6 text-slate-400">{t("generatePathDescription")}</p>

        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 flex items-center justify-center gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
          >
            <AlertCircle className="h-4 w-4" />
            {error}
          </motion.div>
        )}

        <button
          onClick={handleGenerate}
          disabled={isGenerating}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-500 px-6 py-3 font-medium text-white shadow-lg shadow-indigo-500/25 transition-all hover:shadow-xl hover:shadow-indigo-500/30 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              {t("loading")}
            </>
          ) : (
            <>
              <Sparkles className="h-5 w-5" />
              {t("generatePath")}
            </>
          )}
        </button>

        <p className="mt-4 text-xs text-slate-500">{t("generatingNote")}</p>
      </motion.div>
    </div>
  );
}

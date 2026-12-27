"use client";

import { motion } from "framer-motion";
import { ArrowRight, GitBranch, Sparkles, X } from "lucide-react";
import { RelationshipType } from "@/app/api/career-graph";
import { useTranslations } from "next-intl";

interface ConnectionTypeSelectorProps {
  position: { x: number; y: number };
  onSelect: (type: RelationshipType) => void;
  onCancel: () => void;
}

export function ConnectionTypeSelector({
  position,
  onSelect,
  onCancel,
}: ConnectionTypeSelectorProps) {
  const t = useTranslations("career.editor");

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      className="fixed z-50 rounded-xl border border-white/20 bg-[var(--cosmic-bg-card)]/95 p-2 shadow-2xl backdrop-blur-md"
      style={{
        left: position.x,
        top: position.y,
        transform: "translate(-50%, -50%)",
      }}
    >
      <div className="mb-2 flex items-center justify-between px-2">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
          {t("connectionType")}
        </p>
        <button
          onClick={onCancel}
          className="rounded p-0.5 text-slate-500 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex flex-col gap-0.5">
        <button
          onClick={() => onSelect("next")}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-indigo-500/20"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20">
            <ArrowRight className="h-4 w-4 text-indigo-400" />
          </div>
          <div>
            <p className="text-sm font-medium text-white">{t("mainPath")}</p>
            <p className="text-xs text-slate-400">{t("requiredProgression")}</p>
          </div>
        </button>

        <button
          onClick={() => onSelect("branch")}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-amber-500/20"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/20">
            <GitBranch className="h-4 w-4 text-amber-400" />
          </div>
          <div>
            <p className="text-sm font-medium text-white">{t("deepDive")}</p>
            <p className="text-xs text-slate-400">{t("deepDiveDescription")}</p>
          </div>
        </button>

        <button
          onClick={() => onSelect("optional")}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-emerald-500/20"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20">
            <Sparkles className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <p className="text-sm font-medium text-white">{t("bonus")}</p>
            <p className="text-xs text-slate-400">{t("bonusDescription")}</p>
          </div>
        </button>
      </div>
    </motion.div>
  );
}

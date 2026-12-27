"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Course, GlossaryTerm } from "@/app/types";
import RichTextEditor from "@/app/(authenticated)/editor/lesson/[id]/components/RichTextEditor";
import { slugify } from "./slugify";

const SHORT_DEF_MAX = 300;

export interface GlossaryFormValues {
  title: string;
  slug: string;
  shortDefinition: string;
  content: string | null;
  linkedCourseIds: number[];
  isActive: boolean;
}

interface Props {
  isOpen: boolean;
  isSaving: boolean;
  initial: GlossaryTerm | null;
  courses: Course[];
  onClose: () => void;
  onSubmit: (values: GlossaryFormValues) => Promise<void> | void;
  error?: string | null;
}

export const GlossaryTermFormModal: React.FC<Props> = ({
  isOpen,
  isSaving,
  initial,
  courses,
  onClose,
  onSubmit,
  error,
}) => {
  const t = useTranslations("editor.glossary.form");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugDirty, setSlugDirty] = useState(false);
  const [shortDefinition, setShortDefinition] = useState("");
  const [linkedCourseIds, setLinkedCourseIds] = useState<number[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [content, setContent] = useState<string>("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initial) {
      setTitle(initial.title);
      setSlug(initial.slug);
      setSlugDirty(true);
      setShortDefinition(initial.shortDefinition);
      setLinkedCourseIds(initial.linkedCourseIds);
      setIsActive(initial.isActive ?? true);
      setContent(typeof initial.content === "string" ? initial.content : "");
    } else {
      setTitle("");
      setSlug("");
      setSlugDirty(false);
      setShortDefinition("");
      setLinkedCourseIds([]);
      setIsActive(true);
      setContent("");
    }
    setLocalError(null);
  }, [isOpen, initial]);

  useEffect(() => {
    if (!slugDirty) setSlug(slugify(title));
  }, [title, slugDirty]);

  const shortDefinitionTooLong = shortDefinition.length > SHORT_DEF_MAX;

  const courseToggleHandler = useMemo(
    () => (courseId: number) =>
      setLinkedCourseIds((prev) =>
        prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId],
      ),
    [],
  );

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !shortDefinition.trim()) {
      setLocalError(t("requiredError"));
      return;
    }
    if (shortDefinitionTooLong) {
      setLocalError(t("shortDefinitionTooLong"));
      return;
    }
    setLocalError(null);
    await onSubmit({
      title: title.trim(),
      slug: slug.trim(),
      shortDefinition: shortDefinition.trim(),
      content: content && content.trim().length > 0 ? content : null,
      linkedCourseIds,
      isActive,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-[var(--cosmic-bg-card)] p-6 shadow-2xl border border-slate-700/50 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white">
            {initial ? t("editTitle") : t("createTitle")}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-slate-300 mb-1">{t("titleLabel")}</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("titlePlaceholder")}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-indigo-400 focus:outline-none"
              required
              disabled={isSaving}
            />
          </div>

          <div>
            <label className="block text-sm text-slate-300 mb-1">{t("slugLabel")}</label>
            <input
              type="text"
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
                setSlugDirty(true);
              }}
              placeholder={t("slugPlaceholder")}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-indigo-400 focus:outline-none font-mono"
              disabled={isSaving}
            />
            <p className="text-xs text-slate-500 mt-1">{t("slugHint")}</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm text-slate-300">{t("shortDefinitionLabel")}</label>
              <span
                className={`text-xs ${
                  shortDefinitionTooLong ? "text-rose-400" : "text-slate-500"
                }`}
              >
                {t("shortDefinitionCounter", { count: shortDefinition.length, max: SHORT_DEF_MAX })}
              </span>
            </div>
            <textarea
              value={shortDefinition}
              onChange={(e) => setShortDefinition(e.target.value)}
              placeholder={t("shortDefinitionPlaceholder")}
              rows={3}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-indigo-400 focus:outline-none"
              required
              disabled={isSaving}
            />
          </div>

          <div>
            <label className="block text-sm text-slate-300 mb-1">{t("linkedCoursesLabel")}</label>
            <p className="text-xs text-slate-500 mb-2">{t("linkedCoursesHint")}</p>
            {courses.length === 0 ? (
              <p className="text-xs text-slate-400 italic">{t("linkedCoursesEmpty")}</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 max-h-48 overflow-y-auto rounded-lg border border-slate-700 bg-slate-900 p-2">
                {courses.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm text-slate-200">
                    <input
                      type="checkbox"
                      checked={linkedCourseIds.includes(c.id)}
                      onChange={() => courseToggleHandler(c.id)}
                      disabled={isSaving}
                      className="rounded border-slate-600"
                    />
                    <span className="truncate">{c.title}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm text-slate-300 mb-1">{t("contentLabel")}</label>
            <p className="text-xs text-slate-500 mb-2">{t("contentHint")}</p>
            <div className="rounded-lg border border-slate-700 bg-slate-900">
              <RichTextEditor initialContent={content} onChange={setContent} />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              disabled={isSaving}
              className="rounded border-slate-600"
            />
            <span>{t("isActiveLabel")}</span>
          </label>

          {(localError || error) && (
            <div className="text-sm text-rose-400">{localError || error}</div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              {t("cancel")}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              {isSaving ? t("saving") : t("save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

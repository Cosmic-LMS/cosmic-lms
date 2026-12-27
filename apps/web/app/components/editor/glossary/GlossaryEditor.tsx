"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import {
  getEditorGlossaryTerms,
  createGlossaryTerm,
  updateGlossaryTerm,
  deleteGlossaryTerm,
  GlossaryTermInUseError,
  GlossaryTermUsage,
  getCourses,
} from "@/app/api/editor";
import { Course, GlossaryTerm, Profession } from "@/app/types";
import { GlossaryTermFormModal, GlossaryFormValues } from "./GlossaryTermFormModal";

interface Props {
  professions: Profession[];
  selectedProfessionId: number | null;
  onProfessionChange: (id: number) => void;
}

export const GlossaryEditor: React.FC<Props> = ({
  professions,
  selectedProfessionId,
  onProfessionChange,
}) => {
  const t = useTranslations("editor.glossary");
  const tNav = useTranslations("editor");

  const [courses, setCourses] = useState<Course[]>([]);
  const [terms, setTerms] = useState<GlossaryTerm[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GlossaryTerm | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GlossaryTerm | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [inUse, setInUse] = useState<{ title: string; usage: GlossaryTermUsage } | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProfessionId) return;
    let cancelled = false;
    setIsLoading(true);
    Promise.all([
      getCourses(selectedProfessionId),
      getEditorGlossaryTerms(selectedProfessionId),
    ])
      .then(([profCourses, profTerms]) => {
        if (cancelled) return;
        setCourses(profCourses);
        setTerms(profTerms);
      })
      .catch((err) => console.error("[glossary editor] load failed", err))
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProfessionId]);

  const filteredTerms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return terms;
    return terms.filter((term) => term.title.toLowerCase().includes(q));
  }, [terms, search]);

  const openCreate = () => {
    setEditing(null);
    setSaveError(null);
    setModalOpen(true);
  };

  const openEdit = (term: GlossaryTerm) => {
    setEditing(term);
    setSaveError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (values: GlossaryFormValues) => {
    if (!selectedProfessionId) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      if (editing) {
        const updated = await updateGlossaryTerm(editing.id, {
          title: values.title,
          slug: values.slug || undefined,
          shortDefinition: values.shortDefinition,
          content: values.content,
          linkedCourseIds: values.linkedCourseIds,
          isActive: values.isActive,
        });
        setTerms((prev) => prev.map((tm) => (tm.id === updated.id ? updated : tm)));
      } else {
        const created = await createGlossaryTerm({
          professionId: selectedProfessionId,
          title: values.title,
          slug: values.slug || undefined,
          shortDefinition: values.shortDefinition,
          content: values.content,
          linkedCourseIds: values.linkedCourseIds,
          isActive: values.isActive,
        });
        setTerms((prev) => [...prev, created]);
      }
      setModalOpen(false);
      setEditing(null);
    } catch (err) {
      console.error("[glossary editor] save failed", err);
      setSaveError(err instanceof Error ? err.message : t("saveError"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (term: GlossaryTerm) => {
    setTogglingId(term.id);
    try {
      const updated = await updateGlossaryTerm(term.id, { isActive: !term.isActive });
      setTerms((prev) => prev.map((tm) => (tm.id === updated.id ? updated : tm)));
    } catch (err) {
      console.error("[glossary editor] toggle failed", err);
      alert(t("toggleError"));
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteGlossaryTerm(deleteTarget.id);
      setTerms((prev) => prev.filter((tm) => tm.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      if (err instanceof GlossaryTermInUseError) {
        setInUse({ title: deleteTarget.title, usage: err.usage });
        setDeleteTarget(null);
        return;
      }
      console.error("[glossary editor] delete failed", err);
      alert(t("deleteError"));
    } finally {
      setIsDeleting(false);
    }
  };

  if (!selectedProfessionId) {
    return <p className="text-sm text-slate-400">{t("noProfessions")}</p>;
  }

  return (
    <div>
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-white">{t("pageTitle")}</h2>
          <p className="mt-1 text-sm text-slate-400">{t("pageSubtitle")}</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          <Plus className="w-4 h-4" />
          {t("addTerm")}
        </button>
      </header>

      {professions.length > 1 && (
        <div className="mb-4">
          <label className="mb-1 block text-xs font-medium text-slate-400">
            {t("selectProfession")}
          </label>
          <select
            value={selectedProfessionId}
            onChange={(e) => onProfessionChange(Number(e.target.value))}
            className="w-full max-w-xs rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-indigo-400 focus:outline-none"
          >
            {professions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mb-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("searchPlaceholder")}
          className="w-full max-w-md rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
        />
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-slate-500">…</div>
      ) : filteredTerms.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-700 bg-slate-900/40 px-6 py-12 text-center text-sm text-slate-400">
          {terms.length === 0 ? t("empty") : t("emptyFiltered")}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-700 bg-slate-900/60">
          <table className="w-full text-sm">
            <thead className="bg-slate-900 text-left text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">{t("table.title")}</th>
                <th className="px-4 py-3">{t("table.shortDefinition")}</th>
                <th className="px-4 py-3">{t("table.linkedCourses")}</th>
                <th className="px-4 py-3">{t("table.active")}</th>
                <th className="px-4 py-3 text-right">{t("table.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {filteredTerms.map((term) => (
                <tr key={term.id} className="hover:bg-slate-900/80">
                  <td className="px-4 py-3 font-medium text-white">
                    {term.title}
                    <div className="font-mono text-xs text-slate-500">{term.slug}</div>
                  </td>
                  <td className="max-w-md px-4 py-3 text-slate-400">
                    <div className="line-clamp-2">{term.shortDefinition}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-400">
                    {term.linkedCourseIds.length === 0
                      ? "—"
                      : term.linkedCourseIds
                          .map((id) => courses.find((c) => c.id === id)?.title)
                          .filter(Boolean)
                          .join(", ") || `${term.linkedCourseIds.length}`}
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={term.isActive ?? true}
                      onChange={() => handleToggleActive(term)}
                      disabled={togglingId === term.id}
                      className="rounded border-slate-600 cursor-pointer"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(term)}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-indigo-300"
                        title={tNav("edit")}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(term)}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                        title={tNav("delete")}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <GlossaryTermFormModal
        isOpen={modalOpen}
        isSaving={isSaving}
        initial={editing}
        courses={courses}
        onClose={() => {
          if (isSaving) return;
          setModalOpen(false);
          setEditing(null);
        }}
        onSubmit={handleSubmit}
        error={saveError}
      />

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700/50 bg-[var(--cosmic-bg-card)] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">{t("delete.title")}</h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-300 mb-6">
              {t("delete.message", { title: deleteTarget.title })}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
              >
                {t("delete.cancel")}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500 disabled:opacity-60"
              >
                {t("delete.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {inUse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700/50 bg-[var(--cosmic-bg-card)] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">{t("delete.inUseTitle")}</h3>
              <button
                type="button"
                onClick={() => setInUse(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-300 mb-4">
              {t("delete.inUseMessage", { title: inUse.title })}
            </p>
            {inUse.usage.lessons.length > 0 && (
              <div className="mb-4">
                <div className="text-xs uppercase tracking-wide text-slate-500 mb-1">
                  {t("delete.inUseLessons")}
                </div>
                <ul className="space-y-1 text-sm">
                  {inUse.usage.lessons.map((lesson) => (
                    <li key={lesson.id}>
                      <Link
                        href={`/editor/lesson/${lesson.id}`}
                        target="_blank"
                        className="text-indigo-300 hover:text-indigo-200"
                      >
                        {lesson.title}
                      </Link>
                      <span className="text-slate-500"> · {lesson.courseTitle}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {inUse.usage.terms.length > 0 && (
              <div className="mb-4">
                <div className="text-xs uppercase tracking-wide text-slate-500 mb-1">
                  {t("delete.inUseTerms")}
                </div>
                <ul className="space-y-1 text-sm text-slate-300">
                  {inUse.usage.terms.map((term) => (
                    <li key={term.id}>{term.title}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInUse(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
              >
                {t("delete.close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

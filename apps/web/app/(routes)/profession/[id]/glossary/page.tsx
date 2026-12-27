"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { MainLayout } from "@/app/components/layout/MainLayout";
import { useProtectedPage } from "@/app/hooks/useProtectedPage";
import Loader from "@/app/components/Loader";
import { getCoursesByProfession, getProfessions } from "@/app/api/courses";
import { getGlossaryTerms } from "@/app/api/glossary";
import { Course, GlossaryTerm, Profession, ViewState } from "@/app/types";

export default function GlossaryListPage() {
  const t = useTranslations("glossary");
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const professionId = Number(params?.id);

  const {
    userDetails,
    handleLogout,
    isLoading: isProtectedLoading,
    canRender,
  } = useProtectedPage();

  const [professions, setProfessions] = useState<Profession[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [terms, setTerms] = useState<GlossaryTerm[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState<number | "all">("all");

  const handleNavigate = useCallback(
    (view: ViewState) => {
      if (view === ViewState.EDITOR) {
        router.push("/editor");
      } else if (view === ViewState.SCHOOL_SETTINGS) {
        router.push("/settings/school");
      } else if (view === ViewState.DASHBOARD) {
        router.push("/dashboard");
      } else {
        router.push(`/dashboard?view=${view.toLowerCase()}`);
      }
    },
    [router],
  );

  useEffect(() => {
    if (!Number.isFinite(professionId)) return;
    let cancelled = false;
    setIsLoading(true);
    Promise.all([
      getProfessions(),
      getCoursesByProfession(professionId),
      getGlossaryTerms(professionId),
    ])
      .then(([profs, profCourses, profTerms]) => {
        if (cancelled) return;
        setProfessions(profs);
        setCourses(profCourses);
        setTerms(profTerms);
      })
      .catch((err) => console.error("[glossary] load failed", err))
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [professionId]);

  const professionTitle = useMemo(
    () => professions.find((p) => p.id === professionId)?.title ?? "",
    [professions, professionId],
  );

  useEffect(() => {
    const base = t("title");
    document.title = professionTitle ? `${base} — ${professionTitle}` : base;
  }, [t, professionTitle]);

  const handleProfessionChange = useCallback(
    (newId: number) => {
      if (newId === professionId) return;
      router.push(`/profession/${newId}/glossary`);
    },
    [professionId, router],
  );

  const filteredTerms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return terms.filter((term) => {
      if (q && !term.title.toLowerCase().includes(q) && !term.shortDefinition.toLowerCase().includes(q)) {
        return false;
      }
      if (courseFilter !== "all" && !term.linkedCourseIds.includes(courseFilter)) {
        return false;
      }
      return true;
    });
  }, [terms, search, courseFilter]);

  const currentProfession = professions.find((p) => p.id === professionId);

  if (!canRender || isProtectedLoading) {
    return <Loader />;
  }

  return (
    <MainLayout
      onNavigate={handleNavigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails?.firstName || userDetails?.email}
      userEmail={userDetails?.email}
      userRoles={userDetails?.roles || []}
      onLogout={handleLogout}
      contentClassName="flex-1 overflow-auto scroll-smooth"
      contentInnerClassName="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8"
    >
      <header className="mb-8">
        <h1 className="text-3xl font-semibold text-white">{t("title")}</h1>
        <p className="mt-1 text-sm text-slate-400">{t("subtitle")}</p>
      </header>

      {professions.length > 1 && (
        <div className="mb-6">
          <label className="mb-1 block text-xs font-medium text-slate-400">
            {t("selectProfessionLabel")}
          </label>
          <select
            value={professionId}
            onChange={(e) => handleProfessionChange(Number(e.target.value))}
            className="w-full max-w-xs rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white focus:border-indigo-400 focus:outline-none"
          >
            {professions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("searchPlaceholder")}
          className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none sm:max-w-md"
        />
        <span className="text-xs text-slate-500">
          {t("termsCount", { count: filteredTerms.length })}
        </span>
      </div>

      {courses.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCourseFilter("all")}
            className={`rounded-full border px-3 py-1 text-xs transition ${
              courseFilter === "all"
                ? "border-indigo-400 bg-indigo-500/20 text-indigo-200"
                : "border-white/10 bg-slate-900 text-slate-300 hover:border-white/20"
            }`}
          >
            {t("allCourses")}
          </button>
          {courses.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCourseFilter(c.id)}
              className={`rounded-full border px-3 py-1 text-xs transition ${
                courseFilter === c.id
                  ? "border-indigo-400 bg-indigo-500/20 text-indigo-200"
                  : "border-white/10 bg-slate-900 text-slate-300 hover:border-white/20"
              }`}
            >
              {c.title}
            </button>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="py-12 text-center text-slate-500">…</div>
      ) : filteredTerms.length === 0 ? (
        <div className="rounded-lg border border-dashed border-white/10 bg-slate-900/40 px-6 py-12 text-center text-sm text-slate-400">
          {terms.length === 0 ? t("empty") : t("emptyFiltered")}
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {filteredTerms.map((term) => (
            <li key={term.id}>
              <Link
                href={`/profession/${professionId}/glossary/${encodeURIComponent(term.slug)}`}
                className="group block h-full rounded-xl border border-white/10 bg-slate-900/60 p-4 transition hover:border-indigo-400/60 hover:bg-slate-900"
              >
                <h3 className="text-base font-semibold text-white group-hover:text-indigo-200">
                  {term.title}
                </h3>
                <p className="mt-1 line-clamp-3 text-sm text-slate-400">{term.shortDefinition}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {currentProfession && (
        <p className="mt-8 text-xs text-slate-600">
          {t("breadcrumbProfession")}: {currentProfession.title}
        </p>
      )}
    </MainLayout>
  );
}

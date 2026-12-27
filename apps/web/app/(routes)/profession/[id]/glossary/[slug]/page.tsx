"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { MainLayout } from "@/app/components/layout/MainLayout";
import { useProtectedPage } from "@/app/hooks/useProtectedPage";
import Loader from "@/app/components/Loader";
import { LessonTextStyles } from "@/app/(routes)/lesson/[id]/components/LessonTextStyles";
import { getCoursesByProfession, getProfessions } from "@/app/api/courses";
import { getGlossaryTerm } from "@/app/api/glossary";
import { Course, GlossaryTerm, Profession, ViewState } from "@/app/types";
import { createSafeHtml } from "@/app/utils/sanitize";

export default function GlossaryTermPage() {
  const t = useTranslations("glossary");
  const router = useRouter();
  const params = useParams<{ id: string; slug: string }>();
  const professionId = Number(params?.id);
  const slug = params?.slug ? decodeURIComponent(params.slug) : "";

  const {
    userDetails,
    handleLogout,
    isLoading: isProtectedLoading,
    canRender,
  } = useProtectedPage();

  const [term, setTerm] = useState<GlossaryTerm | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [profession, setProfession] = useState<Profession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const handleNavigate = useCallback(
    (view: ViewState) => {
      if (view === ViewState.EDITOR) router.push("/editor");
      else if (view === ViewState.SCHOOL_SETTINGS) router.push("/settings/school");
      else if (view === ViewState.DASHBOARD) router.push("/dashboard");
      else router.push(`/dashboard?view=${view.toLowerCase()}`);
    },
    [router],
  );

  useEffect(() => {
    if (!Number.isFinite(professionId) || !slug) return;
    let cancelled = false;
    setIsLoading(true);
    setNotFound(false);

    Promise.all([
      getGlossaryTerm(professionId, slug),
      getCoursesByProfession(professionId),
      getProfessions(),
    ])
      .then(([fetchedTerm, profCourses, profs]) => {
        if (cancelled) return;
        if (!fetchedTerm) {
          setNotFound(true);
          return;
        }
        setTerm(fetchedTerm);
        setCourses(profCourses);
        setProfession(profs.find((p) => p.id === professionId) || null);
      })
      .catch((err) => console.error("[glossary] term load failed", err))
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [professionId, slug]);

  useEffect(() => {
    const glossary = t("title");
    if (term?.title) {
      document.title = `${term.title} — ${glossary}`;
    } else {
      document.title = glossary;
    }
  }, [t, term?.title]);

  if (!canRender || isProtectedLoading || isLoading) {
    return <Loader />;
  }

  const contentHtml =
    term && typeof term.content === "string" && term.content.trim().length > 0
      ? (term.content as string)
      : null;

  const linkedCourses = term
    ? courses.filter((c) => term.linkedCourseIds.includes(c.id))
    : [];

  return (
    <MainLayout
      onNavigate={handleNavigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails?.firstName || userDetails?.email}
      userEmail={userDetails?.email}
      userRoles={userDetails?.roles || []}
      onLogout={handleLogout}
      contentClassName="flex-1 overflow-auto scroll-smooth"
      contentInnerClassName="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:px-8"
    >
      <LessonTextStyles />
      <nav className="mb-6 flex flex-wrap items-center gap-1 text-xs text-slate-500">
        {profession && (
          <>
            <span>{profession.title}</span>
            <span className="text-slate-700">/</span>
          </>
        )}
        <Link href={`/profession/${professionId}/glossary`} className="hover:text-indigo-300">
          {t("breadcrumbGlossary")}
        </Link>
        {term && (
          <>
            <span className="text-slate-700">/</span>
            <span className="text-slate-300">{term.title}</span>
          </>
        )}
      </nav>

      {notFound || !term ? (
        <div className="rounded-lg border border-dashed border-white/10 bg-slate-900/40 px-6 py-12 text-center text-sm text-slate-400">
          {t("termNotFound")}
        </div>
      ) : (
        <article>
          <h1 className="text-3xl font-semibold text-white">{term.title}</h1>
          <p className="mt-3 text-lg text-slate-300">{term.shortDefinition}</p>

          {contentHtml && (
            <div
              className="text-block-content mt-8"
              // Teacher-authored HTML: sanitize, never render raw (stored XSS)
              dangerouslySetInnerHTML={createSafeHtml(contentHtml)}
            />
          )}

          {linkedCourses.length > 0 && (
            <section className="mt-10 rounded-xl border border-white/10 bg-slate-900/60 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                {t("linkedCoursesTitle")}
              </h2>
              <ul className="mt-3 space-y-2">
                {linkedCourses.map((c) => {
                  // Courses the user isn't enrolled in would 403 on the lesson page,
                  // so point those at the library instead.
                  const href = c.isEnrolled === false
                    ? "/library"
                    : c.firstLessonSlug
                      ? `/course/${c.slug}/lesson/${c.firstLessonSlug}`
                      : c.firstLessonId
                        ? `/lesson/${c.firstLessonId}`
                        : "/library";
                  return (
                    <li key={c.id}>
                      <Link
                        href={href}
                        className="text-sm text-indigo-300 hover:text-indigo-200"
                      >
                        {c.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </article>
      )}

      <div className="mt-10">
        <Link
          href={`/profession/${professionId}/glossary`}
          className="text-sm text-slate-400 hover:text-indigo-300"
        >
          {t("back")}
        </Link>
      </div>
    </MainLayout>
  );
}

"use client";

import { useState, useEffect, useCallback } from "react";
import { CareerGraph } from "@/app/components/career-graph";
import { getProfessions, getLastActiveProfessionId } from "@/app/api/courses";
import { Profession, ViewState } from "@/app/types";
import { MainLayout } from "@/app/components/layout/MainLayout";
import { useTranslations } from "next-intl";
import { useProtectedPage } from "@/app/hooks/useProtectedPage";
import Loader from "@/app/components/Loader";
import { useRouter } from "next/navigation";

export default function CareerPage() {
  const t = useTranslations("career");
  const router = useRouter();
  const {
    userDetails,
    handleLogout,
    isLoading: isProtectedLoading,
    canRender,
  } = useProtectedPage();
  const [professions, setProfessions] = useState<Profession[]>([]);
  const [selectedProfession, setSelectedProfession] =
    useState<Profession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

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
    const loadProfessions = async () => {
      try {
        setIsLoading(true);
        const [data, lastActiveProfessionId] = await Promise.all([
          getProfessions(),
          getLastActiveProfessionId(),
        ]);
        setProfessions(data);

        // Auto-select profession with latest progress, or first profession as fallback
        if (data.length > 0) {
          const lastActiveProfession = lastActiveProfessionId
            ? data.find((p) => p.id === lastActiveProfessionId)
            : null;
          setSelectedProfession(lastActiveProfession || data[0] || null);
        }
      } catch (error) {
        console.error("Failed to load professions:", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadProfessions();
  }, []);

  const handleProfessionChange = useCallback((newProfessionId: number) => {
    const profession = professions.find((p) => p.id === newProfessionId);
    if (profession) {
      setSelectedProfession(profession);
    }
  }, [professions]);

  if (!canRender || isProtectedLoading || isLoading) {
    return <Loader />;
  }

  if (professions.length === 0) {
    return (
      <MainLayout
        onNavigate={handleNavigate}
        avatarUrl={userDetails?.avatarUrl}
        userName={userDetails?.firstName || userDetails?.email}
        userEmail={userDetails?.email}
        userRoles={userDetails?.roles || []}
        onLogout={handleLogout}
        contentClassName="flex-1 overflow-hidden scroll-smooth"
        contentInnerClassName="flex h-full w-full items-center justify-center"
      >
        <div className="text-center">
          <p className="text-slate-400">{t("noProfessions")}</p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout
      onNavigate={handleNavigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails?.firstName || userDetails?.email}
      userEmail={userDetails?.email}
      userRoles={userDetails?.roles || []}
      onLogout={handleLogout}
      contentClassName="flex-1 overflow-hidden scroll-smooth"
      contentInnerClassName="h-full w-full"
    >
      <div className="relative h-full w-full overflow-hidden bg-[var(--cosmic-bg)] text-white">
        {/* Career graph */}
        {selectedProfession && (
          <CareerGraph
            professionId={selectedProfession.id}
            professions={professions}
            onProfessionChange={handleProfessionChange}
            readOnly
          />
        )}

        {/* No profession selected */}
        {!selectedProfession && !isLoading && (
          <div className="flex h-full w-full items-center justify-center px-4">
            <div className="rounded-3xl border border-white/10 bg-[var(--cosmic-bg)]/70 px-8 py-6 text-center shadow-lg backdrop-blur-xl">
              <p className="text-sm text-indigo-100/80">
                {t("pleaseSelectProfession")}
              </p>
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  );
}

'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { List, GitBranch, BookOpen } from 'lucide-react';
import { MainLayout } from '@/app/components/layout/MainLayout';
import { CurriculumEditor } from '@/app/components/editor/CurriculumEditor';
import { CareerGraph } from '@/app/components/career-graph';
import { GlossaryEditor } from '@/app/components/editor/glossary/GlossaryEditor';
import { ViewState, Profession } from '@/app/types';
import { useProtectedPage } from '@/app/hooks/useProtectedPage';
import { useViewNavigation } from '@/app/hooks/useViewNavigation';
import { getProfessions, getLastActiveProfessionId } from '@/app/api/courses';
import Loader from '@/app/components/Loader';

type EditorTab = 'editor' | 'map' | 'glossary';

export default function EditorPage() {
  const t = useTranslations('editor');
  const { userDetails, handleLogout, isLoading, canRender } = useProtectedPage({
    allowedRoles: ['admin', 'teacher'],
    redirectTo: '/login',
    unauthorizedRedirect: '/',
  });
  const { navigate } = useViewNavigation();

  const [activeTab, setActiveTab] = useState<EditorTab>('editor');

  // Profession state (shared by map + glossary tabs, loaded lazily)
  const [professions, setProfessions] = useState<Profession[]>([]);
  const [selectedProfession, setSelectedProfession] = useState<Profession | null>(null);
  const [isMapLoading, setIsMapLoading] = useState(false);
  const [mapDataLoaded, setMapDataLoaded] = useState(false);

  useEffect(() => {
    if ((activeTab !== 'map' && activeTab !== 'glossary') || mapDataLoaded) return;

    const loadProfessions = async () => {
      try {
        setIsMapLoading(true);
        const [data, lastActiveProfessionId] = await Promise.all([
          getProfessions(),
          getLastActiveProfessionId(),
        ]);
        setProfessions(data);

        if (data.length > 0) {
          const lastActiveProfession = lastActiveProfessionId
            ? data.find((p) => p.id === lastActiveProfessionId)
            : null;
          setSelectedProfession(lastActiveProfession || data[0] || null);
        }
        setMapDataLoaded(true);
      } catch (error) {
        console.error('Failed to load professions:', error);
      } finally {
        setIsMapLoading(false);
      }
    };

    loadProfessions();
  }, [activeTab, mapDataLoaded]);

  const handleProfessionChange = useCallback((newProfessionId: number) => {
    const profession = professions.find((p) => p.id === newProfessionId);
    if (profession) {
      setSelectedProfession(profession);
    }
  }, [professions]);

  if (isLoading) {
    return <Loader />;
  }

  if (!canRender || !userDetails) {
    return null;
  }

  return (
    <MainLayout
      currentView={ViewState.EDITOR}
      onNavigate={navigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails.firstName || userDetails.email}
      userEmail={userDetails.email}
      userRoles={userDetails.roles || []}
      onLogout={handleLogout}
      contentClassName="flex-1 flex flex-col overflow-hidden"
      contentInnerClassName="flex-1 flex flex-col overflow-hidden"
    >
      {/* Tab switcher */}
      <div className="border-b border-slate-800 flex-shrink-0">
        <nav className="flex gap-1 px-4" aria-label="Editor mode">
          <button
            onClick={() => setActiveTab('editor')}
            className={`
              flex items-center gap-2 px-4 py-3 text-sm font-medium rounded-t-lg transition-colors
              ${activeTab === 'editor'
                ? 'text-indigo-400 bg-slate-800/50 border-b-2 border-indigo-500 -mb-px'
                : 'text-slate-400 hover:text-slate-300 hover:bg-slate-800/30'
              }
            `}
          >
            <List className="w-4 h-4" />
            <span>{t('tabs.linearEditor')}</span>
          </button>
          <button
            onClick={() => setActiveTab('map')}
            className={`
              flex items-center gap-2 px-4 py-3 text-sm font-medium rounded-t-lg transition-colors
              ${activeTab === 'map'
                ? 'text-indigo-400 bg-slate-800/50 border-b-2 border-indigo-500 -mb-px'
                : 'text-slate-400 hover:text-slate-300 hover:bg-slate-800/30'
              }
            `}
          >
            <GitBranch className="w-4 h-4" />
            <span>{t('tabs.professionMap')}</span>
          </button>
          <button
            onClick={() => setActiveTab('glossary')}
            className={`
              flex items-center gap-2 px-4 py-3 text-sm font-medium rounded-t-lg transition-colors
              ${activeTab === 'glossary'
                ? 'text-indigo-400 bg-slate-800/50 border-b-2 border-indigo-500 -mb-px'
                : 'text-slate-400 hover:text-slate-300 hover:bg-slate-800/30'
              }
            `}
          >
            <BookOpen className="w-4 h-4" />
            <span>{t('tabs.glossary')}</span>
          </button>
        </nav>
      </div>

      {/* Tab content */}
      {activeTab === 'editor' && (
        <div className="flex-1 overflow-y-auto p-4 md:p-8 scroll-smooth">
          <div className="max-w-7xl mx-auto w-full">
            <CurriculumEditor />
          </div>
        </div>
      )}

      {activeTab === 'map' && (
        <div className="relative flex-1 overflow-hidden bg-[var(--cosmic-bg)] text-white">
          {isMapLoading && <Loader />}
          {!isMapLoading && selectedProfession && (
            <CareerGraph
              professionId={selectedProfession.id}
              professions={professions}
              onProfessionChange={handleProfessionChange}
            />
          )}
          {!isMapLoading && !selectedProfession && mapDataLoaded && (
            <div className="flex h-full w-full items-center justify-center px-4">
              <div className="rounded-3xl border border-white/10 bg-[var(--cosmic-bg)]/70 px-8 py-6 text-center shadow-lg backdrop-blur-xl">
                <p className="text-sm text-indigo-100/80">
                  {t('emptyStates.noProfessions.title')}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'glossary' && (
        <div className="flex-1 overflow-y-auto p-4 md:p-8 scroll-smooth">
          <div className="max-w-7xl mx-auto w-full">
            {isMapLoading && <Loader />}
            {!isMapLoading && (
              <GlossaryEditor
                professions={professions}
                selectedProfessionId={selectedProfession?.id ?? null}
                onProfessionChange={handleProfessionChange}
              />
            )}
          </div>
        </div>
      )}
    </MainLayout>
  );
}

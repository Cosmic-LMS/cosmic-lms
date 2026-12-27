'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import { Loader2, Edit2, PanelRightClose, PanelRightOpen, Lock } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { getLessonContent, getCourseStructure, updateProgress, getProgress, resetProgress, getLessonRelationships, CourseStructure, LessonContent, LessonRelationshipsData } from '@/app/api/lessons';
import { buildLessonUrl } from '@/app/lib/lesson-url';
import { getVideoStatus, completeVideoUpload } from '@/app/api/video';
import { getSubtitleUrl } from '@/app/api/ai';
import { dispatchMomentumEvent } from '@/app/components/layout/MomentumIndicator';
import { ApiError } from '@/lib/auth-fetch';
import { ViewState } from '@/app/types';
import CourseContent from './CourseContent';
import { CourseContentSkeleton } from './CourseContent/CourseContentSkeleton';
import { MainLayout } from '@/app/components/layout/MainLayout';
import { useProtectedPage } from '@/app/hooks/useProtectedPage';
import { useViewNavigation } from '@/app/hooks/useViewNavigation';
import { motion, AnimatePresence } from 'framer-motion';

// Extracted components
import { ContentBlockRenderer } from './ContentBlockRenderer';
import type { TestResult } from './TestBlock';
import { LessonHeader } from './LessonHeader';
import { LessonActions } from './LessonActions';
import { LessonProgressBar } from './LessonProgressBar';
import { LessonRating } from './LessonRating';
import { ModuleFeedbackModal } from './ModuleFeedbackModal';
import { CourseFeedbackModal } from './CourseFeedbackModal';
import { SelectionReportButton } from './SelectionReportButton';
import { getModuleFeedback, getCourseFeedback } from '@/app/api/feedback';
import { useTutorLesson } from '@/app/components/TutorChatContext';
import { PluginSlot } from '@/app/lib/plugin-slots';
import { withReturnUrl } from '@/app/lib/return-url';

interface LessonViewProps {
  lessonId: string;
}

export default function LessonView({ lessonId }: LessonViewProps) {
  const t = useTranslations('common');
  const tLesson = useTranslations('lesson');
  const locale = useLocale();
  const router = useRouter();
  const { userDetails, handleLogout } = useProtectedPage();
  const { navigate } = useViewNavigation();
  const { setLesson } = useTutorLesson();

  const [contentLoading, setContentLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // 'access' errors are terminal — retrying can only produce the same 403,
  // so the screen offers a way out (library) instead of a retry button.
  const [errorKind, setErrorKind] = useState<'access' | 'generic'>('generic');
  const [retryCount, setRetryCount] = useState(0);

  const [structure, setStructure] = useState<CourseStructure | null>(null);
  const [content, setContent] = useState<LessonContent | null>(null);
  const [relationships, setRelationships] = useState<LessonRelationshipsData | null>(null);

  // Set tutor context when lesson is loaded
  useEffect(() => {
    if (structure) {
      const currentLesson = structure.sections
        .flatMap(s => s.lessons)
        .find(l => l.id === Number(lessonId))
      setLesson({
        courseId: structure.course.id,
        lessonId: Number(lessonId),
        courseTitle: structure.course.title,
        lessonTitle: currentLesson?.title,
      })
    }
    return () => setLesson(null)
  }, [structure, lessonId, setLesson])

  // Learning path panel (desktop only, ignored on mobile)
  const [isLearningPathHidden, setIsLearningPathHidden] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('learning-path-hidden');
    if (stored === 'true') setIsLearningPathHidden(true);
  }, []);

  const toggleLearningPath = useCallback(() => {
    setIsLearningPathHidden((prev) => {
      const next = !prev;
      localStorage.setItem('learning-path-hidden', String(next));
      return next;
    });
  }, []);

  // Progress state
  const [completedBlocks, setCompletedBlocks] = useState<Set<string>>(new Set());
  const [blockResults, setBlockResults] = useState<Record<string, TestResult>>({});
  const blockResultsRef = useRef<Record<string, TestResult>>({});
  const completedBlocksRef = useRef<Set<string>>(new Set());
  const lessonContentRef = useRef<HTMLDivElement>(null);
  const [isLessonCompleted, setIsLessonCompleted] = useState(false);
  const [allInteractiveBlocksCompleted, setAllInteractiveBlocksCompleted] = useState(false);

  const progress = useMemo(() => {
    if (isLessonCompleted) return 100;
    if (!content) return 0;

    const interactiveBlocks = content.contentBlocks.filter((b) =>
      ['button', 'quiz', 'test'].includes(b.type)
    );

    if (interactiveBlocks.length === 0) return 100;

    const completedCount = interactiveBlocks.filter((block) =>
      completedBlocks.has(block.id)
    ).length;

    return Math.round((completedCount / interactiveBlocks.length) * 100);
  }, [content, completedBlocks, isLessonCompleted]);

  useEffect(() => {
    if (!lessonId) return;

    const controller = new AbortController();
    const { signal } = controller;

    // --- Content stream: gates the main view (video + content blocks).
    // Only this stream controls `contentLoading` / `error`, so the lesson body
    // renders as soon as getLessonContent returns — it no longer waits on the
    // slower course-structure request.
    const loadContent = async () => {
      setContentLoading(true);
      setError(null);
      try {
        const contentData = await getLessonContent(lessonId, signal);
        if (signal.aborted) return;
        setContent(contentData);

        // Restore completed blocks and test results from saved progress.
        // Awaited before flipping contentLoading off so sequential block reveal
        // starts from the right point (no flash of collapsing blocks).
        // Completed lessons still need this so read-only tests can show saved answers.
        try {
          const { progress: savedProgress } = await getProgress(lessonId);
          const saved = savedProgress?.customInfo as {
            completedBlocks?: string[];
            blockResults?: Record<string, TestResult>;
          } | null;
          if (saved?.completedBlocks?.length) {
            const restoredBlocks = new Set(saved.completedBlocks);
            setCompletedBlocks(restoredBlocks);
            completedBlocksRef.current = restoredBlocks;
          }
          if (saved?.blockResults) {
            setBlockResults(saved.blockResults);
            blockResultsRef.current = saved.blockResults;
          }
        } catch (err) {
          console.warn('Failed to restore saved lesson progress:', err);
        }

        // Fire-and-forget: check video status (non-blocking, runs after page renders)
        const videoMeta = (contentData.lesson as any).videoMeta;
        if (videoMeta?.bunnyVideoId && videoMeta?.encodingStatus === 'processing' && videoMeta?.isHosted) {
          getVideoStatus(videoMeta.bunnyVideoId).then(async (status) => {
            if (status.status === 'finished') {
              try {
                const result = await completeVideoUpload(
                  videoMeta.bunnyVideoId,
                  parseInt(lessonId, 10)
                );
                setContent(prev => {
                  if (!prev) return prev;
                  return {
                    ...prev,
                    lesson: {
                      ...prev.lesson,
                      videoUrl: result.hlsUrl,
                      videoMeta: {
                        ...videoMeta,
                        encodingStatus: 'ready',
                        poster: result.thumbnailUrl,
                      },
                    } as any,
                  };
                });
              } catch (err) {
                console.warn('Failed to complete video upload:', err);
              }
            }
          }).catch((err) => {
            console.warn('Failed to check video status:', err);
          });
        }
      } catch (err: any) {
        if (signal.aborted || err?.name === 'AbortError') return;
        console.error('Failed to load lesson:', err);
        if (err instanceof ApiError && err.type === 'auth') {
          router.push(withReturnUrl('/login?auth_error=1'));
          return;
        }
        // Translate known API error messages
        const errorMessage = err.message || '';
        if (errorMessage.includes('not enrolled')) {
          setErrorKind('access');
          setError(t('errors.notEnrolledInCourse'));
        } else {
          setErrorKind('generic');
          setError(errorMessage || t('error'));
        }
      } finally {
        if (!signal.aborted) setContentLoading(false);
      }
    };

    // --- Structure stream: powers the sidebar, tutor context, next-lesson and
    // the initial isCompleted flag. Loads independently; a failure only degrades
    // the sidebar (skeleton stays), it never blanks the lesson body.
    const loadStructure = async () => {
      try {
        const structData = await getCourseStructure(lessonId, signal);
        if (signal.aborted) return;
        setStructure(structData);

        const currentSection = structData.sections.find(s => s.lessons.some(l => l.id === Number(lessonId)));
        const currentLesson = currentSection?.lessons.find(l => l.id === Number(lessonId));

        if (currentLesson?.isCompleted) {
          setIsLessonCompleted(true);
          setAllInteractiveBlocksCompleted(true);
        }

        // Fire-and-forget: mark lesson as in_progress (non-blocking).
        // No progress row yet means this is the first open — the backend returns
        // `progress: null` in that case, so a missing record is the signal, not
        // an explicit `not_started` status (which nothing ever writes).
        if (currentLesson && !currentLesson.isCompleted && !currentLesson.progress) {
          updateProgress(lessonId, 'in_progress').catch((err) => {
            console.warn('Failed to update progress to in_progress:', err);
          });
        }
      } catch (err: any) {
        if (signal.aborted || err?.name === 'AbortError') return;
        console.warn('Failed to load course structure:', err);
      }
    };

    // --- Relationships stream: lazy, only feeds the "related lessons" block in
    // the sidebar. Already tolerant to failure (empty arrays).
    const loadRelationships = async () => {
      try {
        const data = await getLessonRelationships(lessonId, signal);
        if (signal.aborted) return;
        setRelationships(data);
      } catch (err: any) {
        if (signal.aborted || err?.name === 'AbortError') return;
        console.warn('Failed to load lesson relationships:', err);
        setRelationships({ incoming: [], outgoing: [] });
      }
    };

    loadContent();
    loadStructure();
    loadRelationships();

    return () => controller.abort();
    // `t` and `router` are intentionally omitted: they're only used inside the
    // catch branch for error text / redirect, and including them would refire
    // this effect (and re-fetch) on unrelated re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, retryCount]);

  // Subtitles: <track src> cannot send auth, so ask the API for a short-lived
  // signed URL (tenant + enrollment checked server-side) and use that.
  const [subtitleUrl, setSubtitleUrl] = useState<string | null>(null);
  const hasTranscript = !!(content?.lesson as any)?.hasTranscript;
  useEffect(() => {
    setSubtitleUrl(null);
    if (!hasTranscript) return;
    const controller = new AbortController();
    getSubtitleUrl(Number(lessonId), controller.signal)
      .then(url => { if (!controller.signal.aborted) setSubtitleUrl(url); })
      .catch(() => { /* subtitles are optional; the player works without them */ });
    return () => controller.abort();
  }, [lessonId, hasTranscript]);

  // Check interactive blocks
  useEffect(() => {
    if (!content || isLessonCompleted) return;

    const interactiveBlocks = content.contentBlocks.filter(b =>
      ['button', 'quiz', 'test'].includes(b.type)
    );

    if (interactiveBlocks.length === 0) {
      setAllInteractiveBlocksCompleted(true);
    } else {
      const allCompleted = interactiveBlocks.every(b => completedBlocks.has(b.id));
      setAllInteractiveBlocksCompleted(allCompleted);
    }
  }, [content, completedBlocks, isLessonCompleted]);

  const handleBlockInteraction = useCallback((blockId: string, result?: TestResult) => {
    if (completedBlocksRef.current.has(blockId)) return; // Already completed — no-op

    // Update completed blocks
    const newSet = new Set(completedBlocksRef.current);
    newSet.add(blockId);
    completedBlocksRef.current = newSet;
    setCompletedBlocks(newSet);

    // Store test result if provided
    let updatedResults = blockResultsRef.current;
    if (result) {
      updatedResults = { ...blockResultsRef.current, [blockId]: result };
      blockResultsRef.current = updatedResults;
      setBlockResults(updatedResults);
    }

    // Persist completed blocks + results to backend (fire-and-forget)
    updateProgress(lessonId, 'in_progress', {
      completedBlocks: Array.from(newSet),
      blockResults: updatedResults,
    }).catch(() => {});

    // Scroll to next block after animation completes
    setTimeout(() => {
      const currentBlockEl = document.querySelector(`[data-block-id="${blockId}"]`);
      if (currentBlockEl) {
        const nextBlock = currentBlockEl.nextElementSibling;
        if (nextBlock) {
          nextBlock.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }, 450);
  }, [lessonId]);

  const handleBlockReset = useCallback((blockId: string) => {
    if (!completedBlocksRef.current.has(blockId) && !blockResultsRef.current[blockId] && !isLessonCompleted) {
      return;
    }

    const newSet = new Set(completedBlocksRef.current);
    newSet.delete(blockId);
    completedBlocksRef.current = newSet;
    setCompletedBlocks(newSet);

    const updatedResults = { ...blockResultsRef.current };
    delete updatedResults[blockId];
    blockResultsRef.current = updatedResults;
    setBlockResults(updatedResults);

    setIsLessonCompleted(false);
    setAllInteractiveBlocksCompleted(false);

    updateProgress(lessonId, 'in_progress', {
      completedBlocks: Array.from(newSet),
      blockResults: updatedResults,
    }).catch(() => {});
  }, [isLessonCompleted, lessonId]);

  // Module-feedback trigger: opens after the last lesson of a section is completed
  const [moduleFeedback, setModuleFeedback] = useState<{
    sectionId: number;
    sectionTitle: string;
  } | null>(null);

  // Course-feedback trigger: opens after the last lesson of the whole course is completed
  const [courseFeedback, setCourseFeedback] = useState<{
    courseId: number;
    courseTitle: string;
  } | null>(null);

  const handleCompleteLesson = useCallback(async (e?: React.MouseEvent) => {
    if (isLessonCompleted) return;

    try {
      await updateProgress(lessonId, 'completed');
      setIsLessonCompleted(true);
      if (e) {
        dispatchMomentumEvent({ x: e.clientX, y: e.clientY });
      } else {
        dispatchMomentumEvent();
      }

      // Check if this completion finishes the current section / whole course
      if (structure) {
        const numericId = Number(lessonId);
        const currentSection = structure.sections.find(s =>
          s.lessons.some(l => l.id === numericId)
        );
        if (currentSection) {
          const sectionRemaining = currentSection.lessons.filter(
            l => l.id !== numericId && !l.isCompleted
          );
          const sectionFinished = sectionRemaining.length === 0;

          // Whole-course finished = no incomplete lesson left in any section (excluding the one we just completed)
          const courseRemaining = structure.sections.flatMap(s =>
            s.lessons.filter(l => l.id !== numericId && !l.isCompleted)
          );
          const courseFinished = sectionFinished && courseRemaining.length === 0;

          if (courseFinished) {
            // Show only the course modal — skip the module one to avoid double-popup
            const existing = await getCourseFeedback(structure.course.id).catch(() => null);
            if (!existing) {
              setCourseFeedback({
                courseId: structure.course.id,
                courseTitle: structure.course.title,
              });
            }
          } else if (sectionFinished) {
            // Don't pester if user already gave feedback on this section
            const existing = await getModuleFeedback(currentSection.id).catch(() => null);
            if (!existing) {
              setModuleFeedback({
                sectionId: currentSection.id,
                sectionTitle: currentSection.title,
              });
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to complete lesson:', err);
    }
  }, [isLessonCompleted, lessonId, structure]);

  const handleNext = useCallback(() => {
    if (!structure) return;

    // Find current lesson index
    let currentSectionIndex = -1;
    let currentLessonIndex = -1;

    structure.sections.forEach((section, sIdx) => {
      section.lessons.forEach((lesson, lIdx) => {
        if (lesson.id === Number(lessonId)) {
          currentSectionIndex = sIdx;
          currentLessonIndex = lIdx;
        }
      });
    });

    if (currentSectionIndex === -1) return;

    const currentSection = structure.sections[currentSectionIndex];
    if (!currentSection) return;

    const courseSlug = structure.course.slug;

    // Try next lesson in current section
    if (currentLessonIndex < currentSection.lessons.length - 1) {
      const nextLesson = currentSection.lessons[currentLessonIndex + 1];
      if (nextLesson) {
        router.push(buildLessonUrl(nextLesson.id, courseSlug, nextLesson.slug));
        return;
      }
    }

    // Try next section
    if (currentSectionIndex < structure.sections.length - 1) {
      const nextSection = structure.sections[currentSectionIndex + 1];
      if (nextSection && nextSection.lessons.length > 0 && nextSection.lessons[0]) {
        const firstLesson = nextSection.lessons[0];
        router.push(buildLessonUrl(firstLesson.id, courseSlug, firstLesson.slug));
        return;
      }
    }

    router.push('/dashboard');
  }, [structure, lessonId, router]);

  const handleResetProgress = useCallback(async () => {
    try {
      await resetProgress(lessonId);
      // Reset state instead of full page reload
      completedBlocksRef.current = new Set();
      blockResultsRef.current = {};
      setCompletedBlocks(new Set());
      setBlockResults({});
      setIsLessonCompleted(false);
      setAllInteractiveBlocksCompleted(false);
      // Re-fetch content to get fresh state
      const contentData = await getLessonContent(lessonId);
      setContent(contentData);
    } catch (err) {
      console.error('Failed to reset progress:', err);
    }
  }, [lessonId]);

  // Memoized visible blocks for sequential revealing
  const visibleBlocks = useMemo(() => {
    if (!content) return [];
    if (isLessonCompleted) return content.contentBlocks;

    const blocks = content.contentBlocks;
    let limit = blocks.length;

    for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i];
        if (!block) continue;
        if (['button', 'test', 'quiz'].includes(block.type)) {
            if (!completedBlocks.has(block.id)) {
                limit = i + 1;
                break;
            }
        }
    }
    return blocks.slice(0, limit);
  }, [content, completedBlocks, isLessonCompleted]);

  if (contentLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-[var(--cosmic-bg)] text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin mr-3" />
        <span>{t('loading')}</span>
      </div>
    );
  }

  if (error) {
    const isAccessError = errorKind === 'access';
    return (
      <div className={`flex items-center justify-center h-screen bg-[var(--cosmic-bg)] flex-col px-6 text-center ${isAccessError ? 'text-slate-300' : 'text-red-400'}`}>
        {isAccessError && <Lock className="w-10 h-10 mb-4 text-slate-500" />}
        <p className="text-xl mb-2">{error}</p>
        {isAccessError && (
          <p className="text-sm text-slate-500 mb-4 max-w-md">{tLesson('accessDenied.hint')}</p>
        )}
        {isAccessError ? (
          <Button variant="outline" onClick={() => router.push('/library')}>
            {tLesson('accessDenied.goToLibrary')}
          </Button>
        ) : (
          <Button variant="outline" onClick={() => setRetryCount(c => c + 1)}>{t('retry')}</Button>
        )}
      </div>
    );
  }

  if (!content) return null;

  const currentSection = structure?.sections.find(s => s.lessons.some(l => l.id === Number(lessonId)));

  return (
    <MainLayout
      currentView={ViewState.DASHBOARD}
      onNavigate={navigate}
      avatarUrl={userDetails?.avatarUrl}
      userName={userDetails?.firstName || 'Commander'}
      userEmail={userDetails?.email}
      userRoles={userDetails?.roles || []}
      onLogout={handleLogout}
    >
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 max-w-[1600px] mx-auto w-full">

          {/* Left: Lesson Content */}
          <div className="flex-1 min-w-0 space-y-6">
             {/* Video Player Container */}
             <LessonHeader
               title={content.lesson.title}
               videoUrl={content.lesson.videoUrl}
               videoPoster={(content.lesson as any).videoMeta?.poster}
               videoMeta={(content.lesson as any).videoMeta}
               videoSubtitles={subtitleUrl ? [{
                 src: subtitleUrl,
                 label: tLesson('subtitles'),
                 language: locale,
                 default: false
               }] : undefined}
               position={content.lesson.position}
               tLesson={tLesson}
             />

             {/* Edit Button for Teachers/Admins */}
             {userDetails?.roles?.some(role => ['admin', 'teacher'].includes(role)) && (
               <div className="flex justify-end -mt-2">
                 <Button
                   variant="secondary"
                   size="sm"
                   onClick={() => router.push(`/editor/lesson/${lessonId}`)}
                   className="flex items-center gap-2"
                 >
                   <Edit2 className="w-4 h-4" />
                   {tLesson('editLesson')}
                 </Button>
               </div>
             )}

             {structure && (
               <PluginSlot
                 name="lesson.actions"
                 lessonId={Number(lessonId)}
                 courseId={structure.course.id}
                 sectionId={currentSection?.id}
               />
             )}

             {/* Content Blocks */}
             <div ref={lessonContentRef} className="rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)]/60 p-6 sm:p-8 shadow-lg backdrop-blur-xl">
                <div className="space-y-8">
                    <AnimatePresence mode="sync">
                        {visibleBlocks.map((block) => (
                            <motion.div
                                key={block.id}
                                data-block-id={block.id}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.3 }}
                                className="group relative"
                            >
                                <ContentBlockRenderer
                                    block={block}
                                    onInteract={(result) => handleBlockInteraction(block.id, result)}
                                    onReset={() => handleBlockReset(block.id)}
                                    isCompleted={completedBlocks.has(block.id) || isLessonCompleted}
                                    savedResult={blockResults[block.id]}
                                    tLesson={tLesson}
                                    isStaff={userDetails?.roles?.includes('admin') || userDetails?.roles?.includes('teacher')}
                                />
                            </motion.div>
                        ))}
                    </AnimatePresence>

                    {/* Actions */}
                    <LessonActions
                      isLessonCompleted={isLessonCompleted}
                      allInteractiveBlocksCompleted={allInteractiveBlocksCompleted}
                      onCompleteLesson={handleCompleteLesson}
                      onNext={handleNext}
                      onResetProgress={handleResetProgress}
                      tLesson={tLesson}
                    />
                </div>
             </div>

             {/* Lesson reaction (BSCH-153) — visible after the student finishes the lesson */}
             {isLessonCompleted && <LessonRating lessonId={Number(lessonId)} />}

             {/* Floating "Report a problem" button on text selection inside the lesson */}
             <SelectionReportButton scopeRef={lessonContentRef} lessonId={Number(lessonId)} />
          </div>

          {/* Right: Course Structure */}
          <aside
            className={`flex-shrink-0 pb-20 lg:pb-0 transition-all duration-300 ease-in-out ${
              isLearningPathHidden
                ? "hidden lg:block lg:w-10"
                : "w-full lg:w-[280px] xl:w-[340px] 2xl:w-[380px]"
            }`}
          >
            {isLearningPathHidden ? (
              <div className="lg:sticky lg:top-8">
                <button
                  onClick={toggleLearningPath}
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-slate-800/70 bg-[var(--cosmic-bg-card)]/80 backdrop-blur border border-white/10 transition-colors"
                  title={tLesson('showLearningPath')}
                >
                  <PanelRightOpen className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div className="lg:sticky lg:top-8 lg:max-h-[calc(100vh-112px)] lg:overflow-y-auto lg:overscroll-contain rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)]/60 shadow-lg backdrop-blur-xl sidebar-scroll">
                <div className="hidden lg:flex justify-end p-2 pb-0">
                  <button
                    onClick={toggleLearningPath}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-slate-800/50 transition-colors"
                    title={tLesson('hideLearningPath')}
                  >
                    <PanelRightClose className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-6 pt-2 lg:pt-0">
                  {structure ? (
                    <CourseContent
                      courseTitle={structure.course.title}
                      courseId={structure.course.id}
                      courseSlug={structure.course.slug}
                      sections={structure.sections}
                      currentLessonId={lessonId}
                      relationships={relationships}
                    />
                  ) : (
                    <CourseContentSkeleton />
                  )}
                </div>
              </div>
            )}
          </aside>

        </div>
        <LessonProgressBar progress={progress} />
        {moduleFeedback && (
          <ModuleFeedbackModal
            isOpen
            sectionId={moduleFeedback.sectionId}
            sectionTitle={moduleFeedback.sectionTitle}
            onClose={() => setModuleFeedback(null)}
          />
        )}
        {courseFeedback && (
          <CourseFeedbackModal
            isOpen
            courseId={courseFeedback.courseId}
            courseTitle={courseFeedback.courseTitle}
            onClose={() => setCourseFeedback(null)}
          />
        )}
    </MainLayout>
  );
}

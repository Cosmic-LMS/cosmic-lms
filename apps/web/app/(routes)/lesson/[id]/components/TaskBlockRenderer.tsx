'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { CheckCircle, Send, Loader2, FileText, ExternalLink, Clock, AlertTriangle, XCircle, ArrowRight } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { PluginSlot } from '@/app/lib/plugin-slots';
import { useFeatureFlag, FEATURE_FLAG_KEYS } from '@/app/contexts/FeatureFlagsContext';
import { getProjectsByLesson, submitAssignment, getStudentAssignments } from '@/app/api/assignments';
import { checkAiEnabled } from '@/app/api/ai';
import { Project, Assignment } from '@/app/types';
import { dispatchMomentumEvent } from '@/app/components/layout/MomentumIndicator';
import { TelegramPromoBanner } from '@/app/components/TelegramPromoBanner';
import { withSafeMarkdown } from '@/app/lib/safe-markdown'

const MDPreview = dynamic(() => import('@uiw/react-md-editor').then(mod => withSafeMarkdown(mod.default.Markdown)), {
  ssr: false,
  loading: () => <div className="h-16 bg-slate-800/30 rounded animate-pulse" />
});

interface TaskBlockRendererProps {
  content: {
    projectId?: number;
  };
  lessonId?: number;
  tLesson: (key: string, params?: Record<string, string>) => string;
  isStaff?: boolean;
}

export function TaskBlockRenderer({ content, lessonId, tLesson: _tLesson, isStaff }: TaskBlockRendererProps) {
  const t = useTranslations('assignments');
  const isHomeworkEnabled = useFeatureFlag(FEATURE_FLAG_KEYS.HOMEWORK);
  const [project, setProject] = useState<Project | null>(null);
  const [existingAssignment, setExistingAssignment] = useState<Assignment | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitContent, setSubmitContent] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);

  const projectId = content?.projectId;

  // Load project and check for existing assignment
  useEffect(() => {
    async function loadData() {
      if (!projectId || !lessonId) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        // Load projects for this lesson's course and validate projectId belongs to it
        const { projects } = await getProjectsByLesson(lessonId);
        const validProject = projects.find(p => p.id === projectId);

        if (!validProject) {
          // Project doesn't belong to this course — treat as not configured
          setProject(null);
          setLoading(false);
          return;
        }

        setProject(validProject as Project);

        // Check if AI pre-check is enabled for this project
        checkAiEnabled(validProject.id).then(setAiEnabled).catch(() => {});

        // Check if student already submitted for this project
        try {
          const assignments = await getStudentAssignments();
          const existing = assignments.find(a => a.projectId === projectId);
          if (existing) {
            setExistingAssignment(existing);
          }
        } catch {
          // Student may not be authenticated or API unavailable — proceed without existing assignment
        }
      } catch (err) {
        console.error('Error loading task data:', err);
        setError(t('taskBlock.errorLoadingTask'));
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [projectId, lessonId, t]);

  const handleSubmit = async (contentToSubmit?: string, aiFeedback?: string) => {
    const finalContent = contentToSubmit || submitContent.trim();
    if (!finalContent || !projectId) return;

    try {
      setSubmitting(true);
      setError(null);

      await submitAssignment(projectId, finalContent, aiFeedback);

      setSubmitSuccess(true);
      dispatchMomentumEvent();
      setSubmitContent('');

      // Reload assignments to show the new one
      const assignments = await getStudentAssignments();
      const existing = assignments.find(a => a.projectId === projectId);
      if (existing) {
        setExistingAssignment(existing);
      }
    } catch (err: any) {
      console.error('Error submitting assignment:', err);
      // If already submitted, reload assignments to show existing state
      if (err?.message?.includes('already submitted')) {
        try {
          const assignments = await getStudentAssignments();
          const existing = assignments.find(a => a.projectId === projectId);
          if (existing) {
            setExistingAssignment(existing);
            setError(null);
            return;
          }
        } catch {}
      }
      setError(t('taskBlock.errorSubmitting'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="my-6 p-6 rounded-xl bg-gradient-to-br from-indigo-900/30 to-purple-900/20 border border-indigo-500/30">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-slate-700 rounded w-1/3"></div>
          <div className="h-20 bg-slate-700 rounded"></div>
          <div className="h-10 bg-slate-700 rounded w-1/4"></div>
        </div>
      </div>
    );
  }

  if (!projectId) {
    return (
      <div className="my-6 p-6 rounded-xl bg-[var(--cosmic-bg-card)]/50 border border-slate-700">
        <p className="text-slate-400 text-center">{t('taskBlock.taskNotConfigured')}</p>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="my-6 p-6 rounded-xl bg-[var(--cosmic-bg-card)]/50 border border-slate-700">
        <p className="text-slate-400 text-center">{t('taskBlock.taskNotConfigured')}</p>
      </div>
    );
  }

  // Already submitted - show status state (prechecked = AI check done but not yet submitted)
  if ((existingAssignment && existingAssignment.status !== 'prechecked') || submitSuccess) {
    const status = existingAssignment?.status;
    const score = existingAssignment?.score;
    const hasScore = score !== undefined && score !== null;

    const statusConfig: Record<string, { color: string; bg: string; border: string; glow: string; icon: React.ReactNode; gradient: string }> = {
      waiting: {
        color: 'text-amber-400',
        bg: 'bg-amber-400/10',
        border: 'border-amber-400/30',
        glow: 'shadow-amber-500/5',
        icon: <Clock className="w-4 h-4" />,
        gradient: 'from-amber-900/20 via-transparent to-amber-900/5',
      },
      on_review: {
        color: 'text-blue-400',
        bg: 'bg-blue-400/10',
        border: 'border-blue-400/30',
        glow: 'shadow-blue-500/5',
        icon: <FileText className="w-4 h-4" />,
        gradient: 'from-blue-900/20 via-transparent to-blue-900/5',
      },
      rework: {
        color: 'text-orange-400',
        bg: 'bg-orange-400/10',
        border: 'border-orange-400/30',
        glow: 'shadow-orange-500/5',
        icon: <AlertTriangle className="w-4 h-4" />,
        gradient: 'from-orange-900/20 via-transparent to-orange-900/5',
      },
      passed: {
        color: 'text-emerald-400',
        bg: 'bg-emerald-400/10',
        border: 'border-emerald-400/30',
        glow: 'shadow-emerald-500/5',
        icon: <CheckCircle className="w-4 h-4" />,
        gradient: 'from-emerald-900/20 via-transparent to-emerald-900/5',
      },
      failed: {
        color: 'text-red-400',
        bg: 'bg-red-400/10',
        border: 'border-red-400/30',
        glow: 'shadow-red-500/5',
        icon: <XCircle className="w-4 h-4" />,
        gradient: 'from-red-900/20 via-transparent to-red-900/5',
      },
    };

    const config = statusConfig[status || 'waiting'] ?? statusConfig.waiting!;

    // Score ring SVG
    const ringSize = 72;
    const strokeWidth = 5;
    const radius = (ringSize - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const scorePercent = hasScore ? score : 0;
    const strokeDashoffset = circumference - (scorePercent / 100) * circumference;

    const statusLabel = status === 'waiting' ? t('taskBlock.statusWaiting')
      : status === 'on_review' ? t('taskBlock.statusOnReview')
      : status === 'rework' ? t('taskBlock.statusRework')
      : status === 'passed' ? t('taskBlock.statusPassed')
      : status === 'failed' ? t('taskBlock.statusFailed')
      : '';

    return (
      <div className={`my-6 relative overflow-hidden rounded-2xl border ${config.border} bg-[var(--cosmic-bg-card)]/60 backdrop-blur-sm shadow-lg ${config.glow}`}>
        {/* Background gradient accent */}
        <div className={`absolute inset-0 bg-gradient-to-br ${config.gradient} pointer-events-none`} />

        <div className="relative p-6 space-y-5">
          {/* Header row */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <h3 className="text-lg font-semibold text-white truncate">{project.title}</h3>
              <p className="text-sm text-slate-400 mt-0.5">{t('taskBlock.workSubmitted')}</p>

              {/* Status badge */}
              <div className={`inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 rounded-full text-xs font-medium ${config.bg} ${config.color} ${config.border} border`}>
                {config.icon}
                {statusLabel}
              </div>
            </div>

            {/* Score ring */}
            {hasScore && (
              <div className="relative flex-shrink-0">
                <svg width={ringSize} height={ringSize} className="-rotate-90">
                  {/* Background track */}
                  <circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={strokeWidth}
                    className="text-slate-700/50"
                  />
                  {/* Score arc */}
                  <circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className={`${config.color} transition-all duration-1000 ease-out`}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-lg font-bold text-white">{score}%</span>
                </div>
              </div>
            )}
          </div>

          {/* Link to homework page */}
          {isHomeworkEnabled && existingAssignment && (
            <Link
              href={`/homework/${existingAssignment.id}`}
              className={`group flex items-center justify-between p-3.5 rounded-xl bg-white/[0.03] border border-slate-700/50 hover:border-slate-600 hover:bg-white/[0.06] transition-all duration-200`}
            >
              <div className="flex items-center gap-2.5">
                <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-indigo-400 transition-colors" />
                <span className="text-sm text-slate-300 group-hover:text-white transition-colors">
                  {t('taskBlock.viewInHomework')}
                </span>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all" />
            </Link>
          )}

          <TelegramPromoBanner />
        </div>
      </div>
    );
  }

  // Show submission form
  return (
    <div className="my-6 p-6 rounded-xl bg-gradient-to-br from-indigo-900/30 to-purple-900/20 border border-indigo-500/30 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center">
          <FileText className="w-5 h-5 text-indigo-400" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-white">{project.title}</h3>
          <p className="text-sm text-slate-400">{t('taskBlock.practiceTask')}</p>
        </div>
      </div>

      {/* Description */}
      {project.description && (
        <div className="prose prose-invert prose-sm max-w-none">
          <div className="text-slate-300">
            <MDPreview source={project.description} />
          </div>
        </div>
      )}

      {/* Pass threshold info */}
      <div className="flex items-center gap-2 text-sm text-slate-400">
        <span>{t('taskBlock.passThreshold')}:</span>
        <span className="text-indigo-400 font-medium">{project.passThreshold}%</span>
      </div>

      {/* AI-enabled: AI Chat (or restored prechecked state) */}
      {aiEnabled || existingAssignment?.status === 'prechecked' ? (
        <>
          <PluginSlot
            name="task.precheck"
            projectId={projectId!}
            onSubmitToReviewer={(content: string, aiFeedback?: string) => handleSubmit(content, aiFeedback)}
            submitting={submitting}
            inputPlaceholder={t('taskBlock.submitPlaceholder')}
            precheckedContent={existingAssignment?.status === 'prechecked' ? existingAssignment.content : undefined}
            precheckedFeedback={existingAssignment?.status === 'prechecked' ? existingAssignment.aiFeedback : undefined}
            precheckMessages={existingAssignment?.status === 'prechecked' ? existingAssignment.precheckMessages : undefined}
            precheckRemaining={existingAssignment?.status === 'prechecked' ? existingAssignment.precheckRemaining : undefined}
            canReset={!!isStaff}
          />
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {error}
            </div>
          )}
        </>
      ) : (
        <>
          {/* Standard submission form */}
          <div className="space-y-3">
            <label className="block text-sm text-slate-300">{t('taskBlock.submitYourWork')}</label>
            <textarea
              value={submitContent}
              onChange={(e) => setSubmitContent(e.target.value)}
              placeholder={t('taskBlock.submitPlaceholder')}
              className="w-full min-h-[120px] px-4 py-3 rounded-lg bg-[var(--cosmic-bg-card)]/70 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors resize-y"
              disabled={submitting}
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {error}
            </div>
          )}

          <Button
            onClick={() => handleSubmit()}
            disabled={!submitContent.trim() || submitting}
            className="w-full sm:w-auto"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {t('submitting')}
              </>
            ) : (
              <>
                <Send className="w-4 h-4 mr-2" />
                {t('taskBlock.submitWork')}
              </>
            )}
          </Button>
        </>
      )}
    </div>
  );
}

export default TaskBlockRenderer;

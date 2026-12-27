'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle, ChevronRight, X } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { VideoPlayer } from '@/app/components/ui/VideoPlayer';
import { ContentBlock } from '@/app/types';
import { TestBlock, TestResult } from './TestBlock';
import { LessonTextStyles } from './LessonTextStyles';
import { TaskBlockRenderer } from './TaskBlockRenderer';
import { SqlTaskBlock } from './SqlTaskBlock';
import { createSafeHtml, createSafeCustomHtml } from '@/app/utils/sanitize';

/** Video block content structure */
interface VideoBlockContent {
  url?: string;
  poster?: string;
  thumbnail?: string;
  title?: string;
  caption?: string;
  subtitles?: {
    src: string;
    label: string;
    language: string;
    default?: boolean;
  }[];
}

interface ContentBlockRendererProps {
  block: ContentBlock;
  onInteract: (result?: TestResult) => void;
  onReset?: () => void;
  isCompleted: boolean;
  savedResult?: TestResult;
  tLesson: (key: string, params?: Record<string, string>) => string;
  isStaff?: boolean;
}

// Modal Block Renderer Component
function ModalBlockRenderer({
  content,
  onInteract,
  isCompleted,
  tLesson,
}: {
  content: any;
  onInteract: () => void;
  isCompleted: boolean;
  tLesson: (key: string, params?: Record<string, string>) => string;
}) {
  const isSpoiler = content?.display === 'spoiler';
  const [isOpen, setIsOpen] = useState(false);
  const [animate, setAnimate] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  // Track which SQL task indices have been solved
  const [solvedTaskIndices, setSolvedTaskIndices] = useState<Set<number>>(new Set());

  // Get nested blocks if they exist (old format)
  const nestedBlocks = Array.isArray(content?.blocks) ? content.blocks : [];
  const hasNestedBlocks = nestedBlocks.length > 0;

  // Find indices of SQL task blocks
  const sqlTaskIndices = nestedBlocks
    .map((block: any, index: number) => {
      const blockType = block.block_type || block.type;
      const blockContent = block.content;
      // Check if it's an SQL task (by type or by content structure)
      const isSqlTask = blockType === 'sql-task' ||
        (blockContent?.description && blockContent?.database);
      return isSqlTask ? index : -1;
    })
    .filter((index: number) => index !== -1);

  // Calculate visible blocks: show blocks up to and including the first unsolved SQL task
  const getVisibleBlockCount = () => {
    if (sqlTaskIndices.length === 0) {
      return nestedBlocks.length; // No SQL tasks - show all
    }

    for (const taskIndex of sqlTaskIndices) {
      if (!solvedTaskIndices.has(taskIndex)) {
        // Found first unsolved task - show up to and including it
        return taskIndex + 1;
      }
    }

    // All tasks solved - show all blocks
    return nestedBlocks.length;
  };

  const visibleBlockCount = getVisibleBlockCount();

  const handleTaskSolved = (taskIndex: number) => {
    setSolvedTaskIndices(prev => new Set([...prev, taskIndex]));
  };

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen || isSpoiler) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, isSpoiler]);

  useEffect(() => {
    if (!isOpen || isSpoiler) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSpoiler]);

  const openModal = () => {
    setIsOpen(true);
    requestAnimationFrame(() => setAnimate(true));
    if (!isCompleted) onInteract();
  };

  const closeModal = () => {
    setAnimate(false);
    setTimeout(() => setIsOpen(false), 200);
  };

  // Render a nested block
  const renderNestedBlock = (block: any, blockIndex: number) => {
    const blockContent = block.content;
    const blockType = block.block_type || block.type;
    const isSolved = solvedTaskIndices.has(blockIndex);

    switch (blockType) {
      case 'text':
        return (
          <div className="text-block-content"
            dangerouslySetInnerHTML={createSafeHtml(typeof blockContent === 'string' ? blockContent : blockContent?.text || '')}
          />
        );
      case 'image':
        return (
          <div className="my-4">
            <img
              src={block.media_url || block.mediaUrl || blockContent?.url || blockContent?.src}
              alt={blockContent?.alt || ''}
              className="w-full h-auto rounded-lg"
            />
          </div>
        );
      case 'code':
        return (
          <div className="my-4 rounded-lg overflow-hidden cosmic-night bg-[#0d1117] border border-white/10">
            <pre className="p-4 overflow-x-auto">
              <code className="text-sm font-mono text-indigo-200">
                {typeof blockContent === 'string' ? blockContent : blockContent?.code || ''}
              </code>
            </pre>
          </div>
        );
      case 'sql-task':
        return (
          <SqlTaskBlock
            content={blockContent}
            tLesson={tLesson}
            onSolved={() => handleTaskSolved(blockIndex)}
            isSolved={isSolved}
          />
        );
      default:
        // Try to render as text if content has text property
        if (blockContent?.text) {
          return (
            <div className="text-block-content"
              dangerouslySetInnerHTML={createSafeHtml(blockContent.text)}
            />
          );
        }
        // For sql-task that might be stored differently (without block_type)
        if (blockContent?.description && blockContent?.database) {
          return (
            <SqlTaskBlock
              content={blockContent}
              tLesson={tLesson}
              onSolved={() => handleTaskSolved(blockIndex)}
              isSolved={isSolved}
            />
          );
        }
        return null;
    }
  };

  const body = (
    <>
      <LessonTextStyles />
      <div className="text-white space-y-6">
        {/* New format: modalContent as HTML */}
        {content?.modalContent && (
          <div className="text-block-content" dangerouslySetInnerHTML={createSafeHtml(content.modalContent)} />
        )}

        {/* Old format: nested blocks array - show progressively */}
        {hasNestedBlocks && nestedBlocks.slice(0, visibleBlockCount).map((block: any, index: number) => (
          <div key={block.id || index}>
            {renderNestedBlock(block, index)}
          </div>
        ))}

        {/* Hidden content indicator */}
        {hasNestedBlocks && visibleBlockCount < nestedBlocks.length && (
          <div className="mt-6 p-4 rounded-lg border border-dashed border-slate-600 bg-slate-800/30 text-center">
            <div className="flex items-center justify-center gap-2 text-slate-400">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span className="text-sm">{tLesson('solveTaskToContinue')}</span>
            </div>
          </div>
        )}

        {/* No content */}
        {!content?.modalContent && !hasNestedBlocks && (
          <p className="text-slate-400">{tLesson('noContent')}</p>
        )}
      </div>
    </>
  );

  // Spoiler: same content, expanded in place instead of a popup
  if (isSpoiler) {
    const toggle = () => {
      if (!isOpen && !isCompleted) onInteract();
      setIsOpen(!isOpen);
    };
    return (
      <div className="my-3 rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={isOpen}
          className="w-full flex items-center gap-3 px-4 py-3 text-left text-slate-200 hover:bg-white/5 transition-colors"
        >
          <ChevronRight className={`w-4 h-4 shrink-0 text-indigo-400 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`} />
          <span className="flex-1 font-medium">{content?.triggerText || tLesson('openModal')}</span>
        </button>
        {isOpen && (
          <div className="px-4 pb-4 pt-3 border-t border-white/5">
            {body}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="my-8 flex justify-center">
      <Button
        onClick={openModal}
        variant={isCompleted ? "secondary" : "primary"}
        className={`px-8 py-6 text-lg transition-all duration-300 transform hover:scale-105 ${
          isCompleted
            ? "bg-indigo-500/10 text-indigo-400 border-indigo-500/20 hover:bg-indigo-500/20"
            : "bg-gradient-to-r from-indigo-600 to-purple-600 border-0 shadow-lg shadow-indigo-500/25"
        }`}
      >
        {isCompleted && <CheckCircle className="w-5 h-5 mr-2" />}
        {content?.triggerText || tLesson('openModal')}
      </Button>

      {isMounted && isOpen && createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center px-4 py-8">
          <div
            className={`absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity duration-200 ${animate ? 'opacity-100' : 'opacity-0'}`}
            onClick={closeModal}
          />
          <div
            className={`relative z-[1001] w-full max-w-3xl transform transition-all duration-200 ease-out ${animate ? 'opacity-100 scale-100' : 'opacity-0 scale-95'}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)]/95 shadow-2xl backdrop-blur-xl">
              {/* Close button */}
              <button
                onClick={closeModal}
                className="absolute top-4 right-4 z-10 p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Content */}
              <div className="max-h-[80vh] overflow-auto p-8 pt-14">
                {body}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

/**
 * Renders content blocks depending on their type
 */
export function ContentBlockRenderer({
  block,
  onInteract,
  onReset,
  isCompleted,
  savedResult,
  tLesson,
  isStaff,
}: ContentBlockRendererProps) {
  // Parse content if it's a JSON string
  let content = block.content;
  if (typeof content === 'string' && (content.startsWith('{') || content.startsWith('['))) {
    try {
      const parsed = JSON.parse(content);
      // If parsed object has a 'text' property, use that for text blocks
      if (parsed.text && block.type === 'text') {
        // Check if text property is actually a string containing JSON (nested stringified)
        // Sometimes "text": "<p...>"
        content = parsed.text;
      } else {
        content = parsed;
      }
    } catch (_e) {
      // If parse fails, keep as string
    }
  }

  switch (block.type) {
    case 'text':
      return (
        <>
          <LessonTextStyles />
          <div className="text-block-content">
            {typeof content === 'string' ? (
              <div dangerouslySetInnerHTML={createSafeHtml(content)} />
            ) : (
              <div dangerouslySetInnerHTML={createSafeHtml((content as any)?.text || JSON.stringify(content))} />
            )}
          </div>
        </>
      );

    case 'image':
      return (
        <div className="my-6 group">
          <div className="relative rounded-xl overflow-hidden">
            <img 
              src={block.mediaUrl || (content as any)?.url} 
              alt="Lesson content" 
              className="w-full h-auto max-h-[600px] object-contain" 
            />
          </div>
          {(content as any)?.caption && (
            <p className="text-center text-slate-500 text-sm mt-3 font-medium">
              {(content as any).caption}
            </p>
          )}
        </div>
      );

    case 'button':
      return (
        <div className="my-8 flex justify-center">
          <Button
            onClick={() => onInteract()}
            variant={isCompleted ? "secondary" : "primary"}
            className={`px-8 py-6 text-lg transition-all duration-300 transform hover:scale-105 ${
              isCompleted 
                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20" 
                : "bg-gradient-to-r from-indigo-600 to-blue-600 border-0 shadow-lg shadow-indigo-500/25"
            }`}
          >
            {isCompleted ? (
              <>
                <CheckCircle className="w-5 h-5 mr-2" />
                {(content as any)?.text || tLesson('completed')}
              </>
            ) : (
              (content as any)?.text || tLesson('continue')
            )}
          </Button>
        </div>
      );

    case 'test':
    case 'quiz':
      return (
        <TestBlock
          blockId={block.id}
          content={content as any}
          onComplete={(_score, result) => onInteract(result)}
          onReset={onReset}
          isCompleted={isCompleted}
          savedResult={savedResult}
          tLesson={tLesson}
          isStaff={isStaff}
        />
      );

    case 'code':
      return (
        <div className="my-6 rounded-xl overflow-hidden border border-white/10 shadow-2xl cosmic-night bg-[#0d1117]">
          <div className="flex items-center px-4 py-2 bg-white/5 border-b border-white/5">
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-red-500/50" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/50" />
              <div className="w-3 h-3 rounded-full bg-green-500/50" />
            </div>
          </div>
          <pre className="p-4 overflow-x-auto">
            <code className="text-sm font-mono text-indigo-200">
              {typeof content === 'string' ? content : (content as any)?.code}
            </code>
          </pre>
        </div>
      );

    case 'modal':
      return (
        <ModalBlockRenderer
          content={content as any}
          onInteract={onInteract}
          isCompleted={isCompleted}
          tLesson={tLesson}
        />
      );

    case 'task':
      return (
        <TaskBlockRenderer
          content={content as any}
          lessonId={block.lessonId}
          tLesson={tLesson}
          isStaff={isStaff}
        />
      );

    case 'html': {
      const htmlContent = typeof content === 'string' ? content : (content as any)?.html || '';
      return (
        <div className="my-6">
          <div dangerouslySetInnerHTML={createSafeCustomHtml(htmlContent)} />
        </div>
      );
    }

    case 'video': {
      const videoContent = content as VideoBlockContent;
      const videoUrl = block.mediaUrl || videoContent?.url || '';
      const posterUrl = videoContent?.poster || videoContent?.thumbnail;
      const subtitles = videoContent?.subtitles;
      const sources = (videoContent as any)?.sources;

      return (
        <div className="my-6">
          <VideoPlayer
            src={videoUrl}
            sources={Array.isArray(sources) ? sources : undefined}
            title={videoContent?.title}
            poster={posterUrl}
            subtitles={subtitles}
            className="shadow-2xl"
          />
          {videoContent?.caption && (
            <p className="text-center text-slate-500 text-sm mt-3 font-medium">
              {videoContent.caption}
            </p>
          )}
        </div>
      );
    }

    default:
      return (
        <div className="p-4 bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg my-4">
          <p className="text-slate-400 text-sm">
            {tLesson('unsupportedBlock', { type: block.type })}
          </p>
        </div>
      );
  }
}

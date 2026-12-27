'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { getGlossaryTermById, GlossaryTermPreview } from '@/app/api/glossary';

interface TooltipState {
  term: GlossaryTermPreview | null;
  isLoading: boolean;
  x: number;
  y: number;
  pinned: boolean;
}

// null = term is gone (404), undefined = request failed (not cached, retried next hover)
const termCache = new Map<string, Promise<GlossaryTermPreview | null | undefined>>();

function fetchTerm(id: string): Promise<GlossaryTermPreview | null | undefined> {
  let cached = termCache.get(id);
  if (!cached) {
    cached = getGlossaryTermById(id).catch((err) => {
      console.error('Glossary term fetch failed:', err);
      termCache.delete(id);
      return undefined;
    });
    termCache.set(id, cached);
  }
  return cached;
}

function demoteMissingTerm(id: string) {
  document
    .querySelectorAll<HTMLElement>(`.glossary-term[data-glossary-term-id="${CSS.escape(id)}"]`)
    .forEach((el) => el.classList.remove('glossary-term'));
}

const HOVER_OPEN_DELAY = 200;
const HOVER_CLOSE_DELAY = 150;
const TOOLTIP_WIDTH = 320;
const TOOLTIP_OFFSET = 8;

export default function GlossaryTooltipProvider() {
  const t = useTranslations('glossary');
  const [state, setState] = useState<TooltipState | null>(null);
  const [mounted, setMounted] = useState(false);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const currentTermIdRef = useRef<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const clearOpenTimer = () => {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
    };
    const clearCloseTimer = () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };

    const openForElement = (el: HTMLElement) => {
      const termId = el.getAttribute('data-glossary-term-id');
      if (!termId) return;
      currentTermIdRef.current = termId;
      const rect = el.getBoundingClientRect();
      const x = Math.max(
        8,
        Math.min(window.innerWidth - TOOLTIP_WIDTH - 8, rect.left + rect.width / 2 - TOOLTIP_WIDTH / 2),
      );
      const y = rect.bottom + TOOLTIP_OFFSET;
      setState({ term: null, isLoading: true, x, y, pinned: false });

      fetchTerm(termId).then((term) => {
        if (term === undefined) {
          if (currentTermIdRef.current === termId) closeTooltip();
          return;
        }
        if (term === null) {
          // Deleted or deactivated term: drop the term styling so students see
          // plain text instead of a link that leads to "not found".
          demoteMissingTerm(termId);
          if (currentTermIdRef.current === termId) closeTooltip();
          return;
        }
        if (currentTermIdRef.current !== termId) return;
        setState((prev) => (prev ? { ...prev, term, isLoading: false } : prev));
      });
    };

    const closeTooltip = () => {
      currentTermIdRef.current = null;
      setState(null);
    };

    const onMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const termEl = target.closest('.glossary-term[data-glossary-term-id]') as HTMLElement | null;
      const tooltipEl = tooltipRef.current && target.closest('[data-glossary-tooltip]');

      if (termEl) {
        clearCloseTimer();
        const termId = termEl.getAttribute('data-glossary-term-id');
        if (termId && termId === currentTermIdRef.current) return;
        clearOpenTimer();
        openTimerRef.current = window.setTimeout(() => openForElement(termEl), HOVER_OPEN_DELAY);
      } else if (tooltipEl) {
        clearCloseTimer();
      }
    };

    const onMouseOut = (e: MouseEvent) => {
      const related = e.relatedTarget as HTMLElement | null;
      if (related && (related.closest?.('.glossary-term[data-glossary-term-id]') || related.closest?.('[data-glossary-tooltip]'))) {
        return;
      }
      clearOpenTimer();
      if (state?.pinned) return;
      clearCloseTimer();
      closeTimerRef.current = window.setTimeout(closeTooltip, HOVER_CLOSE_DELAY);
    };

    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const termEl = target.closest('.glossary-term[data-glossary-term-id]') as HTMLElement | null;
      const tooltipEl = target.closest('[data-glossary-tooltip]');
      if (termEl) {
        e.preventDefault();
        clearOpenTimer();
        clearCloseTimer();
        const termId = termEl.getAttribute('data-glossary-term-id');
        if (termId === currentTermIdRef.current && state) {
          setState({ ...state, pinned: true });
        } else {
          openForElement(termEl);
          setTimeout(() => setState((prev) => (prev ? { ...prev, pinned: true } : prev)), 0);
        }
        return;
      }
      if (!tooltipEl) {
        clearCloseTimer();
        closeTooltip();
      }
    };

    const onScroll = () => {
      if (!state?.pinned) closeTooltip();
    };

    document.addEventListener('mouseover', onMouseOver);
    document.addEventListener('mouseout', onMouseOut);
    document.addEventListener('click', onClick);
    window.addEventListener('scroll', onScroll, true);

    return () => {
      document.removeEventListener('mouseover', onMouseOver);
      document.removeEventListener('mouseout', onMouseOut);
      document.removeEventListener('click', onClick);
      window.removeEventListener('scroll', onScroll, true);
      clearOpenTimer();
      clearCloseTimer();
    };
  }, [state?.pinned]);

  if (!mounted || !state) return null;

  const node = (
    <div
      ref={tooltipRef}
      data-glossary-tooltip
      role="tooltip"
      className="fixed z-[100] rounded-lg border border-slate-700 bg-slate-900/95 shadow-2xl backdrop-blur-sm p-3 text-sm text-white"
      style={{ left: state.x, top: state.y, width: TOOLTIP_WIDTH }}
    >
      {state.isLoading && (
        <div className="text-slate-400 text-xs">{t('tooltip.loading')}</div>
      )}
      {!state.isLoading && state.term && (
        <>
          <div className="font-semibold text-white mb-1">{state.term.title}</div>
          <div className="text-slate-300 text-sm leading-snug">
            {state.term.shortDefinition}
          </div>
          {state.term.hasContent && (
            <Link
              href={`/profession/${state.term.professionId}/glossary/${state.term.slug}`}
              className="inline-block mt-2 text-indigo-300 hover:text-indigo-200 text-xs"
            >
              {t('tooltip.readMore')}
            </Link>
          )}
        </>
      )}
    </div>
  );

  return createPortal(node, document.body);
}

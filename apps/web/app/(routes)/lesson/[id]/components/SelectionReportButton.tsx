'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { AnimatePresence, motion } from 'framer-motion'
import { MessageSquareWarning } from 'lucide-react'
import { triggerReportProblem } from '@/app/lib/report-trigger'

interface SelectionReportButtonProps {
  /** Root element to scope selection detection (the lesson content container) */
  scopeRef: React.RefObject<HTMLElement | null>
  lessonId: number
}

interface ButtonPosition {
  top: number
  left: number
  text: string
  blockId?: string
}

const MAX_SNIPPET_CHARS = 400
const APPEAR_DELAY_MS = 600

/**
 * Shows a small floating "Report a problem" button when the student selects
 * text inside the lesson content area. Click → opens the report modal with
 * category=typo and the selected text quoted as the description.
 */
export function SelectionReportButton({ scopeRef, lessonId }: SelectionReportButtonProps) {
  const t = useTranslations('feedback')
  const [pos, setPos] = useState<ButtonPosition | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const delayTimerRef = useRef<number | null>(null)

  const computePosition = useCallback((): ButtonPosition | null => {
    const scope = scopeRef.current
    if (!scope) return null
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null
    const range = selection.getRangeAt(0)
    if (!scope.contains(range.commonAncestorContainer)) return null
    const text = selection.toString().trim()
    if (text.length < 2) return null
    const rect = range.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) return null
    let blockEl: HTMLElement | null = null
    const start = range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement
    if (start) {
      blockEl = start.closest<HTMLElement>('[data-block-id]')
    }
    return {
      top: rect.top - 44,
      left: rect.right - 8,
      text,
      blockId: blockEl?.dataset.blockId,
    }
  }, [scopeRef])

  const cancelPending = useCallback(() => {
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current)
      delayTimerRef.current = null
    }
  }, [])

  // Selection-change: hide immediately, then schedule a delayed appearance.
  // This way fast drag-and-clicks don't trigger the button — only intentional
  // long-held selections (~1.5s) surface it.
  useEffect(() => {
    const handleSelectionChange = () => {
      cancelPending()
      setPos(null)
      const next = computePosition()
      if (!next) return
      delayTimerRef.current = window.setTimeout(() => {
        // Recompute at fire time — selection may have changed in the meantime
        setPos(computePosition())
        delayTimerRef.current = null
      }, APPEAR_DELAY_MS)
    }
    document.addEventListener('selectionchange', handleSelectionChange)
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange)
      cancelPending()
    }
  }, [computePosition, cancelPending])

  // Already-visible button must follow scroll/resize without re-delaying
  useEffect(() => {
    if (!pos) return
    const onMove = () => {
      const next = computePosition()
      if (next) setPos(next)
    }
    window.addEventListener('scroll', onMove, { passive: true })
    window.addEventListener('resize', onMove)
    return () => {
      window.removeEventListener('scroll', onMove)
      window.removeEventListener('resize', onMove)
    }
  }, [pos, computePosition])

  const handleClick = useCallback(() => {
    if (!pos) return
    const snippet = pos.text.length > MAX_SNIPPET_CHARS
      ? pos.text.slice(0, MAX_SNIPPET_CHARS) + '…'
      : pos.text
    const description = `> ${snippet.replace(/\n/g, '\n> ')}\n\n`
    triggerReportProblem({
      defaultCategory: 'typo',
      description,
      blockId: pos.blockId,
      context: { lessonId },
    })
    // Clear selection so the button doesn't keep hovering after the modal opens
    window.getSelection()?.removeAllRanges()
    setPos(null)
  }, [pos, lessonId])

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {pos && (
        <motion.button
          key="sel-report"
          ref={buttonRef}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClick}
          initial={{ opacity: 0, y: 6, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.95 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            top: pos.top,
            left: pos.left,
            transform: 'translateX(-100%)',
          }}
          className="z-[1050] inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[var(--cosmic-bg-card)]/95 px-3 py-1.5 text-xs text-slate-300 shadow-lg shadow-black/40 backdrop-blur-md hover:text-white hover:border-white/20"
        >
          <MessageSquareWarning className="w-3.5 h-3.5 text-slate-400" />
          {t('selectionReport')}
        </motion.button>
      )}
    </AnimatePresence>,
    document.body
  )
}

export default SelectionReportButton

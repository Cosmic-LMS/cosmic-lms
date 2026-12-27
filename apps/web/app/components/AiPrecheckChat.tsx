'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { Bot, Send, Loader2, RotateCcw, ThumbsDown, ChevronDown, Lock, AlertTriangle } from 'lucide-react'
import { streamAiCheck, type InaccessibleLink } from '@/app/api/ai'
import { withSafeMarkdown } from '@/app/lib/safe-markdown'

const MDPreview = dynamic(() => import('@uiw/react-md-editor').then(mod => withSafeMarkdown(mod.default.Markdown)), {
  ssr: false,
  loading: () => <div className="h-16 bg-slate-800/30 rounded animate-pulse" />
})

interface ChatMessage {
  role: 'ai' | 'student'
  content: string
}

/** Max pre-check messages a student may send. Mirrors backend MAX_PRECHECK_MESSAGES. */
const MAX_PRECHECK_MESSAGES = 3

function AiAvatar({ size = 'sm', avatarUrl }: { size?: 'sm' | 'lg', avatarUrl?: string }) {
  const dims = size === 'lg' ? 'w-9 h-9' : 'w-7 h-7'
  const iconDims = size === 'lg' ? 'w-4.5 h-4.5' : 'w-3.5 h-3.5'

  if (avatarUrl) {
    return <img src={avatarUrl} alt="" className={`${dims} rounded-full flex-shrink-0 object-cover ${size === 'sm' ? 'mt-0.5' : ''}`} />
  }

  return (
    <div className={`${dims} rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center flex-shrink-0 ${size === 'sm' ? 'mt-0.5' : ''}`}>
      <Bot className={`${iconDims} text-white`} />
    </div>
  )
}

export interface AiPrecheckChatProps {
  projectId: number
  /** Initial content (e.g. pre-filled from textarea) */
  initialContent?: string
  /** Called when student submits final answer to reviewer */
  onSubmitToReviewer: (content: string, aiFeedback?: string) => void
  /** Whether the submit-to-reviewer action is in progress */
  submitting?: boolean
  /** Placeholder text for the input textarea */
  inputPlaceholder?: string
  /** Restore chat from a prechecked assignment (student content + AI feedback) */
  precheckedContent?: string
  precheckedFeedback?: string
  /** Full pre-check conversation to restore (preferred over the single pair above) */
  precheckMessages?: { content: string; aiFeedback?: string }[]
  /** How many more messages the student may send (restore). */
  precheckRemaining?: number
  /** Show reset button (staff only) */
  canReset?: boolean
}

export function AiPrecheckChat({
  projectId,
  initialContent = '',
  onSubmitToReviewer,
  submitting = false,
  inputPlaceholder,
  precheckedContent,
  precheckedFeedback,
  precheckMessages,
  precheckRemaining,
  canReset = false,
}: AiPrecheckChatProps) {
  const t = useTranslations('assignments')

  // Restore: prefer the full conversation; fall back to the legacy single pair.
  const restoredMessages: ChatMessage[] = precheckMessages && precheckMessages.length > 0
    ? precheckMessages.flatMap(m => [
        { role: 'student' as const, content: m.content },
        ...(m.aiFeedback ? [{ role: 'ai' as const, content: m.aiFeedback }] : []),
      ])
    : (precheckedContent && precheckedFeedback)
      ? [{ role: 'student' as const, content: precheckedContent }, { role: 'ai' as const, content: precheckedFeedback }]
      : []
  const hasPrechecked = restoredMessages.length > 0
  // Latest student message (default for the final-answer field).
  const lastStudentContent =
    precheckMessages?.[precheckMessages.length - 1]?.content || precheckedContent || ''

  const [content, setContent] = useState(initialContent)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(restoredMessages)
  const [streamedText, setStreamedText] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const [aiCheckDone, setAiCheckDone] = useState(hasPrechecked)
  // Messages the student may still send. Updated by the server after each turn.
  const [remaining, setRemaining] = useState<number>(
    hasPrechecked ? (precheckRemaining ?? 0) : MAX_PRECHECK_MESSAGES
  )
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiErrorDetail, setAiErrorDetail] = useState<string | null>(null)
  const [showErrorDetail, setShowErrorDetail] = useState(false)
  const [accessNeeded, setAccessNeeded] = useState<InaccessibleLink[] | null>(null)
  const [isSlow, setIsSlow] = useState(false)
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [finalContent, setFinalContent] = useState(lastStudentContent)
  const [showDisagree, setShowDisagree] = useState(false)
  const [disagreement, setDisagreement] = useState('')
  const chatScrollRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const rawAvatarUrl = t('ai.avatarUrl')
  const aiAvatarUrl = rawAvatarUrl && rawAvatarUrl !== 'ai.avatarUrl' && rawAvatarUrl.startsWith('http') ? rawAvatarUrl : undefined

  // Sync initialContent when it changes externally
  useEffect(() => {
    if (initialContent && !content && !aiCheckDone) {
      setContent(initialContent)
    }
  }, [initialContent])

  const resetChat = useCallback(() => {
    abortRef.current?.abort()
    if (slowTimerRef.current) { clearTimeout(slowTimerRef.current); slowTimerRef.current = null }
    setChatMessages([])
    setStreamedText('')
    setIsStreaming(false)
    setAiCheckDone(false)
    setRemaining(MAX_PRECHECK_MESSAGES)
    setAiError(null)
    setAiErrorDetail(null)
    setShowErrorDetail(false)
    setAccessNeeded(null)
    setIsSlow(false)
    setFinalContent('')
    setShowDisagree(false)
    setDisagreement('')
    setContent(initialContent)
  }, [initialContent])

  // Auto-scroll chat during streaming
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight
    }
  }, [chatMessages, streamedText])

  const handleSendToAi = useCallback(async () => {
    if (!content.trim()) return

    setAiError(null)
    setAiErrorDetail(null)
    setShowErrorDetail(false)
    setAccessNeeded(null)
    setIsSlow(false)
    if (slowTimerRef.current) clearTimeout(slowTimerRef.current)

    // Add student message (prevent duplicates on retry)
    setChatMessages(prev => {
      const lastStudentMsg = [...prev].reverse().find(m => m.role === 'student')
      if (lastStudentMsg?.content === content.trim()) return prev
      return [...prev, { role: 'student', content: content.trim() }]
    })

    setIsStreaming(true)
    setStreamedText('')

    // Show "taking longer than usual" hint after 15s of no chunks
    slowTimerRef.current = setTimeout(() => setIsSlow(true), 15_000)

    const controller = new AbortController()
    abortRef.current = controller

    const googleDocMatch = content.match(/https:\/\/docs\.google\.com\/(?:document|spreadsheets)\/d\/[a-zA-Z0-9_-]+/)
    const googleDocUrl = googleDocMatch ? googleDocMatch[0] : undefined

    try {
      let fullResponse = ''
      await streamAiCheck(
        projectId,
        content.trim(),
        googleDocUrl,
        (chunk) => {
          if (slowTimerRef.current) { clearTimeout(slowTimerRef.current); slowTimerRef.current = null }
          setIsSlow(false)
          fullResponse += chunk
          setStreamedText(fullResponse)
        },
        (fullText, remainingTurns) => {
          if (slowTimerRef.current) { clearTimeout(slowTimerRef.current); slowTimerRef.current = null }
          setChatMessages(prev => [...prev, { role: 'ai', content: fullText }])
          setStreamedText('')
          setIsStreaming(false)
          setIsSlow(false)
          setAiCheckDone(true)
          if (typeof remainingTurns === 'number') setRemaining(remainingTurns)
          // Seed the final-answer field with the work just checked, and clear the
          // chat input so the next follow-up message starts empty.
          setFinalContent(content.trim())
          setContent('')
        },
        (errCode, detail) => {
          if (slowTimerRef.current) { clearTimeout(slowTimerRef.current); slowTimerRef.current = null }
          const errorMessages: Record<string, string> = {
            overloaded: t('ai.errors.overloaded'),
            connection: t('ai.errors.connection'),
            auth: t('ai.errors.auth'),
            network: t('ai.errors.network'),
            empty: t('ai.errors.empty'),
          }
          setAiError(errorMessages[errCode] || t('ai.errors.unknown'))
          if (detail) setAiErrorDetail(detail)
          setIsStreaming(false)
          setIsSlow(false)
        },
        controller.signal,
        (urls) => {
          if (slowTimerRef.current) { clearTimeout(slowTimerRef.current); slowTimerRef.current = null }
          setAccessNeeded(urls)
          setIsStreaming(false)
          setIsSlow(false)
          // Roll back the optimistic student bubble — the work hasn't been sent yet.
          setChatMessages(prev => prev.filter((m, i) => !(i === prev.length - 1 && m.role === 'student')))
        },
      )
    } catch (err: any) {
      if (slowTimerRef.current) { clearTimeout(slowTimerRef.current); slowTimerRef.current = null }
      if (err.name !== 'AbortError') {
        setAiError(t('ai.errors.network'))
        setIsStreaming(false)
        setIsSlow(false)
      }
    }
  }, [projectId, content, t])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current)
    }
  }, [])

  return (
    <div className="bg-slate-800/30 border border-slate-700/50 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-3.5 border-b border-slate-700/50 bg-slate-800/50">
        <AiAvatar size="lg" avatarUrl={aiAvatarUrl} />
        <div className="flex-1">
          <h3 className="text-white font-semibold text-sm">{t('ai.title')}</h3>
          <p className="text-slate-500 text-xs">{t('ai.disclaimer')}</p>
        </div>
        {canReset && (chatMessages.length > 0 || isStreaming) && !hasPrechecked && (
          <button
            type="button"
            onClick={resetChat}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-400 hover:text-white bg-slate-700/50 hover:bg-slate-700 rounded-lg transition-colors"
            title={t('ai.reset')}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t('ai.reset')}
          </button>
        )}
      </div>

      {/* Chat Messages */}
      <div ref={chatScrollRef} className="px-5 py-4 space-y-4 max-h-[500px] overflow-y-auto min-h-[200px]">
        {/* AI greeting */}
        <div className="flex gap-3">
          <AiAvatar avatarUrl={aiAvatarUrl} />
          <div className="bg-slate-800/70 border border-slate-700/50 rounded-2xl rounded-tl-sm px-4 py-2.5 max-w-[85%]">
            <p className="text-slate-300 text-sm">{t('ai.greeting')}</p>
          </div>
        </div>

        {/* Messages */}
        {chatMessages.map((msg, i) => (
          <div key={i} className={`flex gap-3 ${msg.role === 'student' ? 'justify-end' : ''}`}>
            {msg.role === 'ai' && <AiAvatar avatarUrl={aiAvatarUrl} />}
            <div
              className={
                msg.role === 'student'
                  ? 'bg-indigo-600/20 border border-indigo-500/30 rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[85%]'
                  : 'bg-slate-800/70 border border-slate-700/50 rounded-2xl rounded-tl-sm px-4 py-2.5 max-w-[85%]'
              }
            >
              {msg.role === 'ai' ? (
                <div className="text-slate-300 text-sm prose prose-sm prose-invert max-w-none">
                  <MDPreview source={msg.content} />
                </div>
              ) : (
                <p className="text-slate-300 text-sm whitespace-pre-wrap break-words">{msg.content}</p>
              )}
            </div>
          </div>
        ))}

        {/* Streaming response */}
        {isStreaming && (
          <div className="flex gap-3">
            <AiAvatar avatarUrl={aiAvatarUrl} />
            <div className="bg-slate-800/70 border border-slate-700/50 rounded-2xl rounded-tl-sm px-4 py-2.5 max-w-[85%] min-w-[180px]">
              {streamedText ? (
                <div className="text-slate-300 text-sm prose prose-sm prose-invert max-w-none">
                  <MDPreview source={streamedText} />
                  <span className="inline-block w-1.5 h-4 bg-indigo-400 animate-pulse ml-0.5 align-text-bottom" />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-slate-400 text-sm">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {t('ai.analyzing')}
                  </div>
                  {isSlow && (
                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-amber-400/80 text-xs">{t('ai.slowHint')}</span>
                      <button
                        type="button"
                        onClick={() => { abortRef.current?.abort(); setIsStreaming(false); setIsSlow(false); handleSendToAi() }}
                        className="text-xs text-indigo-400 hover:text-indigo-300 underline underline-offset-2 transition-colors"
                      >
                        {t('ai.slowRetry')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Access needed for submitted links */}
        {accessNeeded && accessNeeded.length > 0 && (
          <div className="flex gap-3">
            <AiAvatar avatarUrl={aiAvatarUrl} />
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl rounded-tl-sm px-4 py-3 max-w-[85%] space-y-2">
              <div className="flex items-center gap-2 text-amber-300 font-medium text-sm">
                <Lock className="w-4 h-4" />
                {t('ai.accessNeeded.title')}
              </div>
              <p className="text-slate-300 text-sm whitespace-pre-line">{t('ai.accessNeeded.instructions')}</p>
              <ul className="text-xs text-slate-400 space-y-1">
                {accessNeeded.map((link, i) => (
                  <li key={i} className="break-all">
                    <a href={link.url} target="_blank" rel="noreferrer" className="text-indigo-300 hover:underline">{link.url}</a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* AI Error */}
        {aiError && (
          <div className="bg-red-400/10 border border-red-400/30 rounded-lg px-4 py-2.5 text-red-400 text-sm space-y-1">
            <p>{aiError}</p>
            {aiErrorDetail && (
              <button
                type="button"
                onClick={() => setShowErrorDetail(v => !v)}
                className="flex items-center gap-1 text-xs text-red-400/60 hover:text-red-400/80 transition-colors"
              >
                <ChevronDown className={`w-3 h-3 transition-transform ${showErrorDetail ? 'rotate-180' : ''}`} />
                {t('ai.errorDetails')}
              </button>
            )}
            {showErrorDetail && aiErrorDetail && (
              <pre className="text-xs text-red-400/50 font-mono whitespace-pre-wrap break-all mt-1">{aiErrorDetail}</pre>
            )}
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="border-t border-slate-700/50 px-4 py-3">
        {accessNeeded && accessNeeded.length > 0 ? (
          <button
            type="button"
            onClick={() => { setAccessNeeded(null); handleSendToAi() }}
            disabled={isStreaming}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:opacity-50 text-white font-medium rounded-xl transition-all text-sm"
          >
            <RotateCcw className="w-4 h-4" />
            {t('ai.accessNeeded.retryButton')}
          </button>
        ) : aiError ? (
          <button
            type="button"
            onClick={() => { setAiError(null); handleSendToAi() }}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white font-medium rounded-xl transition-all text-sm"
          >
            <RotateCcw className="w-4 h-4" />
            {t('tryAgain')}
          </button>
        ) : (
          <div className="space-y-4">
            {/* Send / continue input — available while the student has turns left */}
            {remaining > 0 && (
              <div className="space-y-3">
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={
                    aiCheckDone
                      ? t('ai.continuePlaceholder')
                      : (inputPlaceholder || t('submitPage.workLinkPlaceholder'))
                  }
                  rows={4}
                  disabled={isStreaming}
                  className="w-full min-h-[90px] bg-slate-800/70 border border-slate-700/50 rounded-xl px-4 py-2.5 text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-y disabled:opacity-50"
                />
                {!isStreaming && (
                  <div className="flex items-center justify-between gap-2 px-1">
                    <p className="text-slate-500 text-xs">
                      {aiCheckDone ? t('ai.continueHint') : t('ai.sendToCheckHint')}
                    </p>
                    <span className="text-slate-500 text-xs whitespace-nowrap">
                      {t('ai.messagesLeft', { count: remaining })}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleSendToAi}
                  disabled={isStreaming || !content.trim()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:from-slate-700 disabled:to-slate-700 disabled:cursor-not-allowed text-white font-medium rounded-xl transition-all text-sm"
                >
                  {isStreaming ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t('ai.analyzing')}
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      {aiCheckDone ? t('ai.sendAnother') : t('ai.sendToCheck')}
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Final answer + submit to reviewer — once at least one check is done */}
            {aiCheckDone && (
            <div className="space-y-3">
            {remaining > 0 && (
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-700/50" />
                <span className="mx-3 text-slate-500 text-xs uppercase tracking-wide">{t('ai.orSubmit')}</span>
                <div className="flex-grow border-t border-slate-700/50" />
              </div>
            )}
            {/* Loud, not grey: the field is prefilled with the last message only,
                so a student who sent their work in parts can silently submit half of it. */}
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-amber-100/90 text-xs leading-relaxed">{t('ai.afterAiHint')}</p>
            </div>
            <textarea
              value={finalContent}
              onChange={(e) => setFinalContent(e.target.value)}
              placeholder={t('ai.finalAnswerPlaceholder')}
              rows={5}
              className="w-full min-h-[110px] bg-slate-800/70 border border-slate-700/50 rounded-xl px-4 py-2.5 text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-y"
            />

            <button
              type="button"
              onClick={() => {
                const lastAiMsg = [...chatMessages].reverse().find(m => m.role === 'ai')
                const feedbackText = lastAiMsg?.content
                const aiFeedback = feedbackText
                  ? JSON.stringify({
                      feedback: feedbackText,
                      ...(disagreement.trim() && { disagreement: disagreement.trim() }),
                    })
                  : undefined
                onSubmitToReviewer(finalContent.trim(), aiFeedback)
              }}
              disabled={submitting || !finalContent.trim()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-700 disabled:cursor-not-allowed text-white font-medium rounded-xl transition-colors text-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('submitting')}
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  {t('ai.submitToReviewer')}
                </>
              )}
            </button>

            {/* Disagree with AI */}
            {!showDisagree ? (
              <button
                type="button"
                onClick={() => setShowDisagree(true)}
                className="mx-auto flex items-center gap-1.5 text-xs text-slate-500 hover:text-amber-400 transition-colors"
              >
                <ThumbsDown className="w-3 h-3" />
                {t('ai.disagree')}
              </button>
            ) : (
              <div className="space-y-2">
                <p className="text-amber-400/80 text-xs px-1">{t('ai.disagreeHint')}</p>
                <textarea
                  value={disagreement}
                  onChange={(e) => setDisagreement(e.target.value)}
                  placeholder={t('ai.disagreePlaceholder')}
                  rows={2}
                  className="w-full bg-amber-500/5 border border-amber-500/30 rounded-xl px-4 py-2.5 text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-transparent resize-none"
                />
                {disagreement.trim() && (
                  <p className="text-slate-500 text-xs px-1 text-center">{t('ai.disagreeSaved')}</p>
                )}
              </div>
            )}
            </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

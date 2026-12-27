'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { Bot, Send, Loader2, X, MessageCircle, RotateCcw, Headset, ArrowLeft, ThumbsDown, ThumbsUp } from 'lucide-react'
import { streamTutorChat, submitTutorFeedback } from '@/app/api/ai'
import { SupportChat } from './SupportChat'
import { withSafeMarkdown } from '@/app/lib/safe-markdown'

const MDPreview = dynamic(() => import('@uiw/react-md-editor').then(mod => withSafeMarkdown(mod.default.Markdown)), {
  ssr: false,
  loading: () => <div className="h-16 bg-slate-800/30 rounded animate-pulse" />
})

interface TutorMessage {
  role: 'user' | 'assistant'
  content: string
  id?: string
  feedback?: string | null
  feedbackReason?: string | null
  feedbackComment?: string | null
}

const FEEDBACK_REASONS = ['not_understood', 'wrong_question', 'too_generic', 'too_long', 'other'] as const
const INLINE_SURVEY_THRESHOLD = 5
const SURVEYED_STORAGE_KEY = 'tutor-surveyed-convs'

function isConversationSurveyed(convId: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw = window.localStorage.getItem(SURVEYED_STORAGE_KEY)
    if (!raw) return false
    const ids = JSON.parse(raw) as string[]
    return Array.isArray(ids) && ids.includes(convId)
  } catch {
    return false
  }
}

function markConversationSurveyed(convId: string): void {
  if (typeof window === 'undefined') return
  try {
    const raw = window.localStorage.getItem(SURVEYED_STORAGE_KEY)
    const ids = raw ? (JSON.parse(raw) as string[]) : []
    if (Array.isArray(ids) && !ids.includes(convId)) {
      const next = [...ids, convId].slice(-200)
      window.localStorage.setItem(SURVEYED_STORAGE_KEY, JSON.stringify(next))
    }
  } catch {
    // best-effort, ignore quota / parse errors
  }
}

function parseFeedback(raw: string | null | undefined): { type: string | null; reason: string | null; comment: string | null } {
  if (!raw) return { type: null, reason: null, comment: null }
  try {
    const parsed = JSON.parse(raw)
    return {
      type: parsed.type || null,
      reason: parsed.reason || null,
      comment: parsed.comment || null,
    }
  } catch {
    return { type: raw, reason: null, comment: null }
  }
}

type ActiveTab = 'assistant' | 'support'

function TutorAvatar({ size = 'sm', avatarUrl }: { size?: 'sm' | 'lg', avatarUrl?: string }) {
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

/** Hide Jivo widget completely — we use our own support links */
function useHideJivo() {
  useEffect(() => {
    const style = document.createElement('style')
    style.setAttribute('data-tutor-jivo', '')
    style.textContent = 'jdiv { display: none !important; }'
    document.head.appendChild(style)
    return () => { style.remove() }
  }, [])
}

function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
  )
}

function VkIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M15.684 0H8.316C1.592 0 0 1.592 0 8.316v7.368C0 22.408 1.592 24 8.316 24h7.368C22.408 24 24 22.408 24 15.684V8.316C24 1.592 22.391 0 15.684 0zm3.692 17.123h-1.744c-.66 0-.864-.525-2.05-1.727-1.033-1-1.49-1.135-1.744-1.135-.356 0-.458.102-.458.593v1.575c0 .424-.135.678-1.253.678-1.846 0-3.896-1.12-5.339-3.202-2.17-3.042-2.763-5.32-2.763-5.793 0-.254.102-.491.593-.491h1.744c.44 0 .61.203.78.678.864 2.493 2.305 4.68 2.898 4.68.22 0 .322-.102.322-.66V9.721c-.068-1.186-.695-1.287-.695-1.71 0-.203.17-.407.44-.407h2.747c.372 0 .508.203.508.643v3.473c0 .372.17.508.271.508.22 0 .407-.136.813-.542 1.253-1.406 2.151-3.574 2.151-3.574.119-.254.322-.491.763-.491h1.744c.525 0 .644.27.525.643-.22 1.017-2.354 4.031-2.354 4.031-.186.305-.254.44 0 .78.186.254.796.779 1.203 1.253.745.847 1.32 1.558 1.473 2.05.17.49-.085.744-.576.744z" />
    </svg>
  )
}

export interface TutorSupportLinks {
  name?: string
  title?: string
  avatarUrl?: string
  telegram?: { url: string; label: string }
  vk?: { url: string; label: string }
}

export interface TutorChatProps {
  courseId?: number
  lessonId?: number
  supportLinks?: TutorSupportLinks | null
  supportChatEnabled?: boolean
  pageContext?: string
  onOpen?: () => void
}

export function TutorChat({ courseId, lessonId, supportLinks, supportChatEnabled, pageContext, onOpen }: TutorChatProps) {
  const t = useTranslations('tutor')
  const rawAvatarUrl = t('avatarUrl')
  const avatarUrl = rawAvatarUrl?.startsWith('http') ? rawAvatarUrl : undefined

  const [isOpen, setIsOpen] = useState(false)
  const [isVisible, setIsVisible] = useState(false) // controls CSS animation
  const [activeTab, setActiveTab] = useState<ActiveTab>(
    courseId && process.env.NEXT_PUBLIC_AI_ENABLED !== 'false' ? 'assistant' : 'support'
  )
  const [messages, setMessages] = useState<TutorMessage[]>([])
  const [input, setInput] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const [streamedText, setStreamedText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [conversationId, setConversationId] = useState<string | undefined>()
  const [supportView, setSupportView] = useState<'choose' | 'chat'>('choose')
  const [feedbackOpenFor, setFeedbackOpenFor] = useState<number | null>(null)
  const [feedbackReason, setFeedbackReason] = useState<string | null>(null)
  const [feedbackComment, setFeedbackComment] = useState('')
  const [inlineSurveyDismissed, setInlineSurveyDismissed] = useState(false)
  const [closeSurvey, setCloseSurvey] = useState<{ messageId: string; mode: 'choice' | 'reasons' } | null>(null)

  const chatScrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const bufferRef = useRef('')
  const displayedRef = useRef('')
  const rafRef = useRef<number | null>(null)

  // Hide Jivo completely
  useHideJivo()

  // Support links from props (school settings) with i18n fallback
  const i18nTelegramUrl = t('telegramUrl')
  const i18nVkUrl = t('vkUrl')
  const telegramUrl = supportLinks?.telegram?.url || (i18nTelegramUrl?.startsWith('http') ? i18nTelegramUrl : undefined)
  const telegramLabel = supportLinks?.telegram?.label || t('telegramHandle') || undefined
  const vkUrl = supportLinks?.vk?.url || (i18nVkUrl?.startsWith('http') ? i18nVkUrl : undefined)
  const vkLabel = supportLinks?.vk?.label || t('vkLabel') || undefined
  const hasTelegram = !!telegramUrl
  const hasVk = !!vkUrl
  const hasExternalLinks = hasTelegram || hasVk
  // AI features (assistant tab) can be turned off via env — Support tab stays.
  const aiEnabled = process.env.NEXT_PUBLIC_AI_ENABLED !== 'false'
  const hasSupport = supportChatEnabled || hasExternalLinks
  const hasAssistant = !!courseId && aiEnabled

  // Switch to assistant tab when courseId becomes available, support when not
  useEffect(() => {
    setActiveTab(hasAssistant ? 'assistant' : 'support')
  }, [hasAssistant])


  const handleOpen = useCallback(() => {
    onOpen?.()
    setIsOpen(true)
    // Trigger enter animation on next frame
    requestAnimationFrame(() => requestAnimationFrame(() => setIsVisible(true)))
  }, [onOpen])

  const finalizeClose = useCallback(() => {
    setIsVisible(false)
    setTimeout(() => setIsOpen(false), 120)
  }, [])

  const handleClose = useCallback(() => {
    // Show "did this conversation help?" pill on close, but only if:
    //   - we have a known conversationId AND last assistant message
    //   - the last assistant message has no feedback yet
    //   - we haven't already surveyed this conversation
    if (conversationId && !isConversationSurveyed(conversationId)) {
      const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant' && m.id && !m.feedback)
      if (lastAssistant?.id) {
        setCloseSurvey({ messageId: lastAssistant.id, mode: 'choice' })
        finalizeClose()
        return
      }
    }
    finalizeClose()
  }, [conversationId, messages, finalizeClose])

  const tickAnimation = useCallback(() => {
    const buffer = bufferRef.current
    const displayed = displayedRef.current

    if (displayed.length < buffer.length) {
      const charsPerFrame = Math.min(3, buffer.length - displayed.length)
      const next = buffer.slice(0, displayed.length + charsPerFrame)
      displayedRef.current = next
      setStreamedText(next)
      rafRef.current = requestAnimationFrame(tickAnimation)
    } else {
      rafRef.current = null
    }
  }, [])

  const pushToBuffer = useCallback((fullText: string) => {
    bufferRef.current = fullText
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(tickAnimation)
    }
  }, [tickAnimation])

  const flushBuffer = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    bufferRef.current = ''
    displayedRef.current = ''
  }, [])

  // Scroll behavior:
  //   - On new user message: pin that message to the TOP of the viewport so the
  //     incoming AI reply has room to render below it (and the start of long
  //     replies stays visible instead of getting auto-scrolled past).
  //   - During streaming: don't auto-scroll; the user can read top-down.
  //   - When the AI message is finalized: don't scroll either.
  const lastMessagesLenRef = useRef(0)
  useEffect(() => {
    const el = chatScrollRef.current
    if (!el) return
    const grew = messages.length > lastMessagesLenRef.current
    lastMessagesLenRef.current = messages.length
    if (!grew) return
    const last = messages[messages.length - 1]
    if (last?.role !== 'user') return
    // Wait one frame so the DOM node for the new user message is mounted.
    requestAnimationFrame(() => {
      const userNodes = el.querySelectorAll<HTMLElement>('[data-msg-role="user"]')
      const node = userNodes[userNodes.length - 1]
      if (node) {
        el.scrollTo({ top: Math.max(0, node.offsetTop - 8), behavior: 'smooth' })
      } else {
        el.scrollTop = el.scrollHeight
      }
    })
  }, [messages])

  useEffect(() => {
    if (isOpen && activeTab === 'assistant' && inputRef.current) {
      inputRef.current.focus()
    }
  }, [isOpen, activeTab])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const handleNewChat = useCallback(() => {
    abortRef.current?.abort()
    flushBuffer()
    setMessages([])
    setStreamedText('')
    setIsStreaming(false)
    setError(null)
    setConversationId(undefined)
    setInput('')
    setFeedbackOpenFor(null)
    setFeedbackReason(null)
    setFeedbackComment('')
    setInlineSurveyDismissed(false)
  }, [flushBuffer])

  const handleSend = useCallback(async () => {
    const msg = input.trim()
    if (!msg || isStreaming || !courseId) return

    setError(null)
    setInput('')
    setMessages(prev => [...prev, { role: 'user', content: msg }])
    setIsStreaming(true)
    setStreamedText('')

    const controller = new AbortController()
    abortRef.current = controller

    try {
      let fullResponse = ''

      await streamTutorChat(
        msg, courseId!, lessonId, conversationId,
        (meta) => setConversationId(meta.conversationId),
        (chunk) => { fullResponse += chunk; pushToBuffer(fullResponse) },
        (fullText, messageId) => {
          flushBuffer()
          setMessages(prev => [...prev, { role: 'assistant', content: fullText, id: messageId }])
          setStreamedText('')
          setIsStreaming(false)
        },
        (errCode, detail) => {
          const errorMessages: Record<string, string> = {
            overloaded: t('errors.overloaded'),
            connection: t('errors.connection'),
            auth: t('errors.auth'),
            network: t('errors.network'),
            empty: t('errors.empty'),
          }
          const base = errorMessages[errCode] || t('errors.unknown')
          setError(detail ? `${base} (${detail})` : base)
          setIsStreaming(false)
        },
        controller.signal
      )
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        setError(t('errors.network'))
        setIsStreaming(false)
      }
    }
  }, [input, isStreaming, courseId, lessonId, conversationId, t, pushToBuffer, flushBuffer])

  const submitFeedback = useCallback(async (
    msgIndex: number,
    messageId: string,
    feedback: string,
    opts?: { reason?: string; comment?: string }
  ) => {
    try {
      const result = await submitTutorFeedback(messageId, feedback, opts)
      const parsed = parseFeedback(result.feedback)
      setMessages(prev => prev.map((m, i) =>
        i === msgIndex
          ? { ...m, feedback: parsed.type, feedbackReason: parsed.reason, feedbackComment: parsed.comment }
          : m
      ))
      // NOTE: per-message thumb does NOT mark the conversation as "surveyed".
      // The conversation-level survey (inline banner / close pill) is a separate
      // signal — we still want to nudge after 5+ replies even if the user has
      // already thumbed an individual answer. markConversationSurveyed is now
      // only called from the inline-banner and close-survey handlers below.
    } catch {
      // Silently fail — feedback is non-critical
    }
  }, [])

  const handleThumbClick = useCallback(async (msgIndex: number, messageId: string, feedback: string) => {
    if (feedback === 'helpful') {
      // Direct submit; if already helpful, this toggles to remove on the server.
      await submitFeedback(msgIndex, messageId, 'helpful')
      setFeedbackOpenFor(null)
      setFeedbackReason(null)
      setFeedbackComment('')
      return
    }
    // not_helpful: if already set, toggle off (send same value to remove)
    const current = messages[msgIndex]
    if (current?.feedback === 'not_helpful') {
      await submitFeedback(msgIndex, messageId, 'not_helpful')
      setFeedbackOpenFor(null)
      setFeedbackReason(null)
      setFeedbackComment('')
      return
    }
    // Otherwise open the reason picker
    setFeedbackOpenFor(msgIndex)
    setFeedbackReason(null)
    setFeedbackComment('')
  }, [messages, submitFeedback])

  const handleSubmitNotHelpful = useCallback(async (msgIndex: number, messageId: string) => {
    if (!feedbackReason) return
    if (feedbackReason === 'other' && !feedbackComment.trim()) return
    await submitFeedback(msgIndex, messageId, 'not_helpful', {
      reason: feedbackReason,
      comment: feedbackComment.trim() || undefined,
    })
    setFeedbackOpenFor(null)
    setFeedbackReason(null)
    setFeedbackComment('')
  }, [feedbackReason, feedbackComment, submitFeedback])

  // Conversation has 5+ assistant messages → show inline "did this help?" banner
  const assistantCount = messages.filter(m => m.role === 'assistant').length
  const lastAssistantWithId = [...messages].reverse().find(m => m.role === 'assistant' && m.id)
  const lastAssistantIndex = lastAssistantWithId
    ? messages.lastIndexOf(lastAssistantWithId)
    : -1
  const showInlineSurvey =
    !!conversationId &&
    !inlineSurveyDismissed &&
    !isConversationSurveyed(conversationId) &&
    assistantCount >= INLINE_SURVEY_THRESHOLD &&
    lastAssistantIndex >= 0 &&
    !messages[lastAssistantIndex]?.feedback &&
    !isStreaming

  const handleInlineSurvey = useCallback(async (feedback: 'helpful' | 'not_helpful' | 'skip') => {
    if (lastAssistantIndex < 0) return
    const msg = messages[lastAssistantIndex]
    if (!msg?.id) return
    setInlineSurveyDismissed(true)
    // Persist across reloads so the banner doesn't re-appear in the same conversation.
    if (conversationId) markConversationSurveyed(conversationId)
    if (feedback === 'helpful') {
      await submitFeedback(lastAssistantIndex, msg.id, 'helpful')
    } else if (feedback === 'not_helpful') {
      setFeedbackOpenFor(lastAssistantIndex)
      setFeedbackReason(null)
      setFeedbackComment('')
    }
    // skip → just dismiss (already marked surveyed above)
  }, [lastAssistantIndex, messages, submitFeedback, conversationId])

  const handleCloseSurveyChoice = useCallback(async (choice: 'helpful' | 'not_helpful' | 'dismiss') => {
    if (!closeSurvey) return
    if (choice === 'helpful') {
      // Submit helpful directly on the recorded last-assistant message; we don't have its index in
      // the unmounted chat, but submitTutorFeedback only needs the messageId.
      try {
        await submitTutorFeedback(closeSurvey.messageId, 'helpful')
        if (conversationId) markConversationSurveyed(conversationId)
      } catch {}
      setCloseSurvey(null)
    } else if (choice === 'not_helpful') {
      setCloseSurvey({ ...closeSurvey, mode: 'reasons' })
    } else {
      setCloseSurvey(null)
    }
  }, [closeSurvey, conversationId])

  const handleCloseSurveySubmit = useCallback(async (reason: string, comment?: string) => {
    if (!closeSurvey) return
    try {
      await submitTutorFeedback(closeSurvey.messageId, 'not_helpful', {
        reason,
        comment: comment?.trim() || undefined,
      })
      if (conversationId) markConversationSurveyed(conversationId)
    } catch {}
    setCloseSurvey(null)
  }, [closeSurvey, conversationId])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }, [handleSend])

  // Nothing to show. This check has to come after every hook, not before them:
  // `courseId` arrives once the lesson has loaded, which flips `hasAssistant`
  // from false to true mid-life. Bailing out earlier meant the second render
  // ran more hooks than the first, and React tore the page down over it — only
  // invisible while a school had support links keeping `hasSupport` true.
  if (!hasAssistant && !hasSupport) return null

  return (
    <>
      {/* FAB button */}
      <button
        onClick={handleOpen}
        className={`fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 hover:from-violet-600 hover:to-indigo-700 text-white shadow-lg shadow-violet-500/25 flex items-center justify-center transition-all duration-200 overflow-hidden ${
          isOpen || closeSurvey ? 'scale-0 opacity-0 pointer-events-none' : 'scale-100 opacity-100 hover:scale-105'
        }`}
        title={t('title')}
      >
        {avatarUrl ? (
          <img src={avatarUrl} alt={t('title')} className="w-full h-full object-cover" />
        ) : (
          <MessageCircle className="w-6 h-6" />
        )}
      </button>

      {/* Chat window */}
      {isOpen && (
    <div
      className={`fixed bottom-6 right-6 z-50 w-[400px] max-w-[calc(100vw-2rem)] h-[600px] max-h-[calc(100vh-4rem)] flex flex-col bg-[var(--cosmic-bg-card)]/95 border border-white/10 rounded-2xl shadow-2xl shadow-black/50 backdrop-blur-xl overflow-hidden origin-bottom-right transition-all duration-150 ease-out ${
        isVisible ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
      }`}
    >
      {/* Header */}
      {(() => {
        const showSupport = activeTab === 'support' && supportLinks?.name
        return (
      <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10 bg-slate-800/50">
        {showSupport && supportLinks?.avatarUrl ? (
          <img src={supportLinks.avatarUrl} alt="" className="w-9 h-9 rounded-full flex-shrink-0 object-cover" />
        ) : showSupport ? (
          <div className="w-9 h-9 rounded-full bg-emerald-500/20 flex items-center justify-center flex-shrink-0">
            <Headset className="w-4.5 h-4.5 text-emerald-400" />
          </div>
        ) : (
          <TutorAvatar size="lg" avatarUrl={avatarUrl} />
        )}
        <div className="flex-1 min-w-0">
          <h3 className="text-white font-semibold text-sm">
            {showSupport ? supportLinks!.name : t('title')}
          </h3>
          <p className="text-slate-500 text-xs truncate">
            {showSupport && supportLinks?.title ? supportLinks.title : t('disclaimer')}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {activeTab === 'assistant' && messages.length > 0 && (
            <button
              onClick={handleNewChat}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
              title={t('newChat')}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={handleClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
        )
      })()}

      {/* Tabs — only show when both assistant and support are available */}
      {hasAssistant && hasSupport && (
        <div className="flex border-b border-white/10 bg-slate-800/30">
          <button
            onClick={() => setActiveTab('assistant')}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium ${
              activeTab === 'assistant'
                ? 'text-white border-b-2 border-indigo-500'
                : 'text-slate-400 hover:text-slate-300'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            {t('tabAssistant')}
          </button>
          <button
            onClick={() => setActiveTab('support')}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium ${
              activeTab === 'support'
                ? 'text-white border-b-2 border-indigo-500'
                : 'text-slate-400 hover:text-slate-300'
            }`}
          >
            <Headset className="w-3.5 h-3.5" />
            {t('tabSupport')}
          </button>
        </div>
      )}

      {/* Tab content wrapper */}
      <div className="flex-1 relative overflow-hidden">
        {/* Assistant tab */}
        <div className={`absolute inset-0 flex flex-col ${
          activeTab !== 'assistant' ? 'hidden' : ''
        }`}>
          <div ref={chatScrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {messages.length === 0 && !isStreaming && (
              <div className="flex gap-3">
                <TutorAvatar avatarUrl={avatarUrl} />
                <div className="bg-white/5 border border-white/10 rounded-2xl rounded-tl-sm px-4 py-2.5 max-w-[85%]">
                  <p className="text-slate-300 text-sm">{t('greeting')}</p>
                </div>
              </div>
            )}

            {messages.map((msg, i) => (
              <div key={i} data-msg-role={msg.role} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : ''}`}>
                {msg.role === 'assistant' && <TutorAvatar avatarUrl={avatarUrl} />}
                <div className="max-w-[85%]">
                  <div
                    className={
                      msg.role === 'user'
                        ? 'bg-indigo-600/20 border border-indigo-500/20 rounded-2xl rounded-tr-sm px-4 py-2.5'
                        : 'bg-white/5 border border-white/10 rounded-2xl rounded-tl-sm px-4 py-2.5'
                    }
                  >
                    {msg.role === 'assistant' ? (
                      <div className="text-slate-300 text-sm prose prose-sm prose-invert max-w-none prose-ul:list-disc prose-ol:list-decimal prose-li:my-0.5 prose-strong:text-white">
                        <MDPreview source={msg.content} />
                      </div>
                    ) : (
                      <p className="text-slate-300 text-sm whitespace-pre-wrap break-words">{msg.content}</p>
                    )}
                  </div>
                  {msg.role === 'assistant' && msg.id && (
                    <div className="mt-1.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {!msg.feedback && feedbackOpenFor !== i && (
                          <span className="text-[11px] text-slate-500 mr-1">{t('feedbackHint')}</span>
                        )}
                        <button
                          onClick={() => handleThumbClick(i, msg.id!, 'helpful')}
                          className={`p-1.5 rounded-md transition-colors ${
                            msg.feedback === 'helpful' && feedbackOpenFor !== i
                              ? 'text-emerald-400 bg-emerald-400/10'
                              : 'text-slate-400 hover:text-emerald-300 hover:bg-white/5'
                          }`}
                          title={t('feedbackHelpful')}
                          aria-label={t('feedbackHelpful')}
                        >
                          <ThumbsUp className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleThumbClick(i, msg.id!, 'not_helpful')}
                          className={`p-1.5 rounded-md transition-colors ${
                            (msg.feedback === 'not_helpful' || feedbackOpenFor === i)
                              ? 'text-red-400 bg-red-400/10'
                              : 'text-slate-400 hover:text-red-300 hover:bg-white/5'
                          }`}
                          title={t('feedbackNotHelpful')}
                          aria-label={t('feedbackNotHelpful')}
                        >
                          <ThumbsDown className="w-4 h-4" />
                        </button>
                      </div>
                      {feedbackOpenFor === i && (
                        <div className="mt-2 space-y-2 bg-white/5 border border-white/10 rounded-lg p-2.5">
                          <p className="text-[11px] text-slate-400 font-medium">{t('feedbackReasonTitle')}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {FEEDBACK_REASONS.map((code) => (
                              <button
                                key={code}
                                onClick={() => setFeedbackReason(code)}
                                className={`px-2.5 py-1 text-[11px] rounded-full border transition-colors ${
                                  feedbackReason === code
                                    ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-100'
                                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                                }`}
                              >
                                {t(`feedbackReason.${code}`)}
                              </button>
                            ))}
                          </div>
                          {feedbackReason === 'other' && (
                            <textarea
                              value={feedbackComment}
                              onChange={(e) => setFeedbackComment(e.target.value)}
                              placeholder={t('feedbackPlaceholder')}
                              rows={2}
                              className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-slate-300 text-xs placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-white/20 resize-none"
                            />
                          )}
                          {feedbackReason && feedbackReason !== 'other' && (
                            <textarea
                              value={feedbackComment}
                              onChange={(e) => setFeedbackComment(e.target.value)}
                              placeholder={t('feedbackCommentPlaceholder')}
                              rows={2}
                              className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-slate-300 text-xs placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-white/20 resize-none"
                            />
                          )}
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => { setFeedbackOpenFor(null); setFeedbackReason(null); setFeedbackComment('') }}
                              className="px-2.5 py-1 text-[11px] text-slate-400 hover:text-slate-300 transition-colors"
                            >
                              {t('feedbackCancel')}
                            </button>
                            <button
                              onClick={() => handleSubmitNotHelpful(i, msg.id!)}
                              disabled={!feedbackReason || (feedbackReason === 'other' && !feedbackComment.trim())}
                              className="px-3 py-1 text-[11px] text-white bg-indigo-600 hover:bg-indigo-500 rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {t('feedbackSubmit')}
                            </button>
                          </div>
                        </div>
                      )}
                      {msg.feedback === 'not_helpful' && (msg.feedbackReason || msg.feedbackComment) && feedbackOpenFor !== i && (
                        <div className="mt-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 space-y-0.5">
                          {msg.feedbackReason && (
                            <p className="text-[11px] text-slate-300">{t(`feedbackReason.${msg.feedbackReason}`)}</p>
                          )}
                          {msg.feedbackComment && (
                            <p className="text-[11px] text-slate-500 whitespace-pre-wrap">{msg.feedbackComment}</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isStreaming && (
              <div className="flex gap-3">
                <TutorAvatar avatarUrl={avatarUrl} />
                <div className="bg-white/5 border border-white/10 rounded-2xl rounded-tl-sm px-4 py-2.5 max-w-[85%] min-w-[140px]">
                  {streamedText ? (
                    <div className="text-slate-300 text-sm prose prose-sm prose-invert max-w-none prose-ul:list-disc prose-ol:list-decimal prose-li:my-0.5 prose-strong:text-white">
                      <MDPreview source={streamedText} />
                      <span className="inline-block w-1.5 h-4 bg-indigo-400 animate-pulse ml-0.5 align-text-bottom" />
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-slate-400 text-sm">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {t('analyzing')}
                    </div>
                  )}
                </div>
              </div>
            )}

            {showInlineSurvey && (
              <div className="bg-indigo-500/10 border border-indigo-400/30 rounded-xl px-3 py-2.5 flex items-center gap-2">
                <p className="flex-1 text-[13px] text-indigo-100">{t('surveyTitle')}</p>
                <button
                  onClick={() => handleInlineSurvey('helpful')}
                  className="p-1.5 rounded-md text-slate-300 hover:text-emerald-300 hover:bg-white/5 transition-colors"
                  aria-label={t('feedbackHelpful')}
                  title={t('feedbackHelpful')}
                >
                  <ThumbsUp className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleInlineSurvey('not_helpful')}
                  className="p-1.5 rounded-md text-slate-300 hover:text-red-300 hover:bg-white/5 transition-colors"
                  aria-label={t('feedbackNotHelpful')}
                  title={t('feedbackNotHelpful')}
                >
                  <ThumbsDown className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleInlineSurvey('skip')}
                  className="px-2 py-1 text-[11px] text-slate-400 hover:text-slate-200 transition-colors"
                >
                  {t('surveySkip')}
                </button>
              </div>
            )}

            {error && (
              <div className="bg-red-400/10 border border-red-400/30 rounded-lg px-4 py-2.5 text-red-400 text-sm">
                {error}
              </div>
            )}
          </div>

          <div className="border-t border-white/10 px-3 py-2.5">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('placeholder')}
                rows={1}
                disabled={isStreaming}
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2 text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-transparent resize-none disabled:opacity-50 max-h-[100px]"
                style={{ minHeight: '38px' }}
              />
              <button
                onClick={handleSend}
                disabled={isStreaming || !input.trim()}
                className="p-2.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:from-slate-700 disabled:to-slate-700 disabled:cursor-not-allowed text-white rounded-xl transition-all flex-shrink-0"
              >
                {isStreaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Support tab */}
        <div className={`absolute inset-0 flex flex-col ${
          activeTab !== 'support' ? 'hidden' : ''
        }`}>
          {activeTab === 'support' && supportView === 'chat' && supportChatEnabled ? (
            <>
              <button
                onClick={() => setSupportView('choose')}
                className="flex items-center gap-1.5 px-4 py-2 text-slate-400 hover:text-white text-xs border-b border-white/10 bg-slate-800/30"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {t('tabSupport')}
              </button>
              <SupportChat pageContext={pageContext} avatarUrl={supportLinks?.avatarUrl} />
            </>
          ) : (
            <div className="flex flex-col px-4 py-5 gap-3">
              <p className="text-slate-500 text-xs px-1">{t('supportChoose')}</p>

              {supportChatEnabled && (
                <button
                  onClick={() => setSupportView('chat')}
                  className="group flex items-center gap-3.5 px-4 py-3.5 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 rounded-2xl transition-all text-left"
                >
                  <div className="w-10 h-10 rounded-full bg-indigo-500/20 flex items-center justify-center flex-shrink-0">
                    <MessageCircle className="w-5 h-5 text-indigo-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium">{t('supportChatHere')}</p>
                    <p className="text-slate-500 text-xs">{t('supportChatHereDesc')}</p>
                  </div>
                  <svg className="w-4 h-4 text-slate-500 group-hover:text-slate-300 transition-colors flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                </button>
              )}

              {hasTelegram && (
                <a
                  href={telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3.5 px-4 py-3.5 bg-[#26A5E4]/10 hover:bg-[#26A5E4]/20 border border-[#26A5E4]/20 rounded-2xl transition-all"
                >
                  <div className="w-10 h-10 rounded-full bg-[#26A5E4] flex items-center justify-center flex-shrink-0">
                    <TelegramIcon className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium">Telegram</p>
                    {telegramLabel && <p className="text-slate-500 text-xs">{telegramLabel}</p>}
                  </div>
                  <svg className="w-4 h-4 text-slate-500 group-hover:text-slate-300 transition-colors flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                </a>
              )}

              {hasVk && (
                <a
                  href={vkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3.5 px-4 py-3.5 bg-[#0077FF]/10 hover:bg-[#0077FF]/20 border border-[#0077FF]/20 rounded-2xl transition-all"
                >
                  <div className="w-10 h-10 rounded-full bg-[#0077FF] flex items-center justify-center flex-shrink-0">
                    <VkIcon className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium">VK</p>
                    {vkLabel && <p className="text-slate-500 text-xs">{vkLabel}</p>}
                  </div>
                  <svg className="w-4 h-4 text-slate-500 group-hover:text-slate-300 transition-colors flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
      )}

      {/* Close-survey pill — shown after chat is dismissed, asks "did this conversation help?" */}
      {!isOpen && closeSurvey && (
        <CloseSurveyPill
          mode={closeSurvey.mode}
          t={t}
          onChoice={handleCloseSurveyChoice}
          onSubmit={handleCloseSurveySubmit}
        />
      )}
    </>
  )
}

interface CloseSurveyPillProps {
  mode: 'choice' | 'reasons'
  t: ReturnType<typeof useTranslations>
  onChoice: (choice: 'helpful' | 'not_helpful' | 'dismiss') => void
  onSubmit: (reason: string, comment?: string) => void
}

function CloseSurveyPill({ mode, t, onChoice, onSubmit }: CloseSurveyPillProps) {
  const [reason, setReason] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const canSubmit = !!reason && (reason !== 'other' || comment.trim().length > 0)

  if (mode === 'choice') {
    return (
      <div className="fixed bottom-6 right-6 z-50 max-w-[calc(100vw-2rem)] bg-[var(--cosmic-bg-card)]/95 border border-white/10 rounded-2xl shadow-2xl shadow-black/50 backdrop-blur-xl px-4 py-3 flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <p className="text-sm text-slate-200 mr-1">{t('surveyTitle')}</p>
        <button
          onClick={() => onChoice('helpful')}
          className="p-1.5 rounded-md text-slate-300 hover:text-emerald-300 hover:bg-white/5 transition-colors"
          aria-label={t('feedbackHelpful')}
          title={t('feedbackHelpful')}
        >
          <ThumbsUp className="w-4 h-4" />
        </button>
        <button
          onClick={() => onChoice('not_helpful')}
          className="p-1.5 rounded-md text-slate-300 hover:text-red-300 hover:bg-white/5 transition-colors"
          aria-label={t('feedbackNotHelpful')}
          title={t('feedbackNotHelpful')}
        >
          <ThumbsDown className="w-4 h-4" />
        </button>
        <button
          onClick={() => onChoice('dismiss')}
          className="p-1.5 rounded-md text-slate-500 hover:text-slate-300 hover:bg-white/5 transition-colors ml-1"
          aria-label={t('surveyClose')}
          title={t('surveyClose')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    )
  }

  // mode === 'reasons'
  return (
    <div className="fixed bottom-6 right-6 z-50 w-[360px] max-w-[calc(100vw-2rem)] bg-[var(--cosmic-bg-card)]/95 border border-white/10 rounded-2xl shadow-2xl shadow-black/50 backdrop-blur-xl p-4 space-y-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200">
      <div className="flex items-start gap-2">
        <p className="flex-1 text-[13px] text-slate-200 font-medium">{t('feedbackReasonTitle')}</p>
        <button
          onClick={() => onChoice('dismiss')}
          className="p-1 -mr-1 -mt-1 text-slate-500 hover:text-slate-300 transition-colors"
          aria-label={t('surveyClose')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {FEEDBACK_REASONS.map((code) => (
          <button
            key={code}
            onClick={() => setReason(code)}
            className={`px-2.5 py-1 text-[11px] rounded-full border transition-colors ${
              reason === code
                ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-100'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
          >
            {t(`feedbackReason.${code}`)}
          </button>
        ))}
      </div>
      {reason === 'other' && (
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t('feedbackPlaceholder')}
          rows={2}
          className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-slate-300 text-xs placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-white/20 resize-none"
        />
      )}
      {reason && reason !== 'other' && (
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t('feedbackCommentPlaceholder')}
          rows={2}
          className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-slate-300 text-xs placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-white/20 resize-none"
        />
      )}
      <div className="flex justify-end gap-1.5">
        <button
          onClick={() => onChoice('dismiss')}
          className="px-2.5 py-1 text-[11px] text-slate-400 hover:text-slate-300 transition-colors"
        >
          {t('feedbackCancel')}
        </button>
        <button
          onClick={() => reason && onSubmit(reason, comment)}
          disabled={!canSubmit}
          className="px-3 py-1 text-[11px] text-white bg-indigo-600 hover:bg-indigo-500 rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {t('feedbackSubmit')}
        </button>
      </div>
    </div>
  )
}

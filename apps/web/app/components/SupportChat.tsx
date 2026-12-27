'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { Send, Loader2, Headset, X, Paperclip, ImageOff } from 'lucide-react'
import { getSupportMessages, sendSupportMessage, type SupportMessage } from '@/app/api/support'

interface SupportChatProps {
  pageContext?: string | null
  avatarUrl?: string | null
}

/** Keep in sync with ALLOWED_IMAGE_TYPES in apps/api/src/routes/support.ts */
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_IMAGE_BYTES = 10 * 1024 * 1024

function SupportAvatar({ avatarUrl }: { avatarUrl?: string | null }) {
  if (avatarUrl) {
    return <img src={avatarUrl} alt="" className="w-7 h-7 rounded-full flex-shrink-0 mt-0.5 object-cover" />
  }
  return (
    <div className="w-7 h-7 rounded-full bg-emerald-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
      <Headset className="w-3.5 h-3.5 text-emerald-400" />
    </div>
  )
}

export function SupportChat({ pageContext, avatarUrl }: SupportChatProps) {
  const t = useTranslations('tutor')
  const [messages, setMessages] = useState<SupportMessage[]>([])
  const [input, setInput] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [pendingPreview, setPendingPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [brokenMedia, setBrokenMedia] = useState<Set<string>>(new Set())

  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const lastMsgDate = useRef<string | undefined>(undefined)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Poll cursor: newest create or edit seen, so edited replies come back once
  const advanceCursor = (batch: SupportMessage[]) => {
    for (const msg of batch) {
      for (const ts of [msg.createdAt, msg.editedAt]) {
        if (ts && (!lastMsgDate.current || ts > lastMsgDate.current)) lastMsgDate.current = ts
      }
    }
  }

  // Load initial messages
  useEffect(() => {
    getSupportMessages().then(data => {
      setMessages(data.messages)
      advanceCursor(data.messages)
      setIsLoaded(true)
    })
  }, [])

  // Poll for new and edited messages — only when page is visible
  useEffect(() => {
    let cancelled = false

    const poll = async () => {
      try {
        const data = await getSupportMessages(lastMsgDate.current)
        if (cancelled) return
        if (data.messages.length > 0) {
          setMessages(prev => {
            const incoming = new Map(data.messages.map(m => [m.id, m]))
            const merged = prev.map(m => {
              const updated = incoming.get(m.id)
              if (!updated) return m
              incoming.delete(m.id)
              return updated
            })
            return [...merged, ...incoming.values()]
          })
          advanceCursor(data.messages)
        }
      } catch {
        // Ignore poll errors
      }
    }

    const startPolling = () => {
      if (!pollRef.current) {
        pollRef.current = setInterval(poll, 15000)
      }
    }

    const stopPolling = () => {
      if (pollRef.current) {
        clearInterval(pollRef.current)
        pollRef.current = null
      }
    }

    const handleVisibility = () => {
      if (document.hidden) {
        stopPolling()
      } else {
        poll() // fetch immediately on return
        startPolling()
      }
    }

    startPolling()
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      cancelled = true
      stopPolling()
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  // Focus input
  useEffect(() => {
    if (isLoaded && inputRef.current) inputRef.current.focus()
  }, [isLoaded])

  // Close lightbox on ESC
  useEffect(() => {
    if (!lightboxUrl) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxUrl(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [lightboxUrl])

  const clearPendingFile = useCallback(() => {
    setPendingFile(null)
    if (pendingPreview) {
      URL.revokeObjectURL(pendingPreview)
      setPendingPreview(null)
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }, [pendingPreview])

  const acceptFile = useCallback((f: File): boolean => {
    if (!ACCEPTED_IMAGE_TYPES.includes(f.type)) {
      setError(f.type.startsWith('image/') ? t('supportImageFormat') : t('supportImageOnly'))
      return false
    }
    if (f.size > MAX_IMAGE_BYTES) {
      setError(t('supportImageTooLarge'))
      return false
    }
    if (pendingPreview) URL.revokeObjectURL(pendingPreview)
    setError(null)
    setPendingFile(f)
    setPendingPreview(URL.createObjectURL(f))
    return true
  }, [pendingPreview, t])

  const handleFilePick = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (!acceptFile(f)) e.target.value = ''
  }, [acceptFile])

  // Screenshots usually arrive via Ctrl/Cmd+V, not the file picker
  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    if (pendingFile || isSending) return
    const image = Array.from(e.clipboardData.files).find(f => f.type.startsWith('image/'))
    if (!image) return
    e.preventDefault()
    acceptFile(image)
  }, [acceptFile, isSending, pendingFile])

  const handleSend = useCallback(async () => {
    const msg = input.trim()
    if ((!msg && !pendingFile) || isSending) return

    const fileToSend = pendingFile
    const previewToShow = pendingPreview
    setInput('')
    setPendingFile(null)
    setPendingPreview(null)
    setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setIsSending(true)

    // Optimistic update — keep the local preview URL so it shows immediately
    const optimisticId = `opt-${Date.now()}`
    const optimistic: SupportMessage = {
      id: optimisticId,
      sender: 'student',
      text: msg,
      mediaUrl: previewToShow,
      mediaType: fileToSend?.type ?? null,
      createdAt: new Date().toISOString(),
    }
    setMessages(prev => [...prev, optimistic])

    const result = await sendSupportMessage(msg, window.location.href, pageContext || undefined, fileToSend)
    if (result.ok) {
      setMessages(prev =>
        prev.map(m => m.id === optimisticId ? result.message : m)
      )
      advanceCursor([result.message])
      // Drop the local blob URL once the real S3 URL is in place
      if (previewToShow) URL.revokeObjectURL(previewToShow)
    } else {
      // Rollback on failure
      setMessages(prev => prev.filter(m => m.id !== optimisticId))
      setInput(msg)
      if (fileToSend) {
        setPendingFile(fileToSend)
        setPendingPreview(previewToShow)
      }
      const base = result.errorType === 'timeout' || result.errorType === 'network' || result.errorType === 'cors'
        ? t('errors.network')
        : result.errorType === 'auth'
          ? t('errors.auth')
          : t('supportSendFailed')
      // Keep the server's reason visible — it's what tells support what broke
      setError(result.detail && result.errorType === 'rejected' ? `${base} (${result.detail})` : base)
    }

    setIsSending(false)
  }, [input, isSending, pageContext, pendingFile, pendingPreview, t])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }, [handleSend])

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {isLoaded && messages.length === 0 && (
          <div className="flex gap-3">
            <SupportAvatar avatarUrl={avatarUrl} />
            <div className="bg-white/5 border border-white/10 rounded-2xl rounded-tl-sm px-4 py-2.5 max-w-[85%]">
              <p className="text-slate-300 text-sm">{t('supportGreeting')}</p>
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`flex gap-3 ${msg.sender === 'student' ? 'justify-end' : ''}`}>
            {msg.sender === 'admin' && (
              <SupportAvatar avatarUrl={avatarUrl} />
            )}
            <div
              className={
                msg.sender === 'student'
                  ? 'bg-indigo-600/20 border border-indigo-500/20 rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[85%]'
                  : 'bg-white/5 border border-white/10 rounded-2xl rounded-tl-sm px-4 py-2.5 max-w-[85%]'
              }
            >
              {/* mediaType without mediaUrl = the attachment passed its retention
                  window and was purged from S3. A broken URL lands here too. */}
              {msg.mediaType && (!msg.mediaUrl || brokenMedia.has(msg.id)) && (
                <div className="mb-1.5 last:mb-0 flex items-center gap-2 border border-dashed border-white/15 rounded-lg px-3 py-2">
                  <ImageOff className="w-4 h-4 text-slate-500 flex-shrink-0" />
                  <span className="text-slate-500 text-xs">{t('supportImageExpired')}</span>
                </div>
              )}
              {msg.mediaUrl && !brokenMedia.has(msg.id) && (
                <button
                  type="button"
                  onClick={() => setLightboxUrl(msg.mediaUrl!)}
                  className="block mb-1.5 last:mb-0 cursor-zoom-in"
                >
                  <img
                    src={msg.mediaUrl}
                    alt=""
                    onError={() => setBrokenMedia(prev => new Set(prev).add(msg.id))}
                    className="rounded-lg max-w-full max-h-60 object-cover hover:opacity-90 transition-opacity"
                  />
                </button>
              )}
              {msg.text && (
                <p className="text-slate-300 text-sm whitespace-pre-wrap break-words">{msg.text}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Input */}
      <div className="border-t border-white/10 px-3 py-2.5">
        {error && (
          <div className="mb-2 flex items-start gap-2 bg-red-500/10 border border-red-500/20 rounded-lg px-2.5 py-1.5">
            <p className="flex-1 text-red-300 text-xs break-words">{error}</p>
            <button
              type="button"
              onClick={() => setError(null)}
              className="p-0.5 rounded text-red-300/70 hover:text-red-200 transition-colors"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {pendingPreview && (
          <div className="mb-2 inline-flex items-center gap-2 bg-white/5 border border-white/10 rounded-lg p-1.5 pr-2">
            <img src={pendingPreview} alt="" className="w-12 h-12 rounded object-cover" />
            <button
              type="button"
              onClick={clearPendingFile}
              disabled={isSending}
              className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white transition-colors disabled:opacity-50"
              aria-label="Remove attachment"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          {/* A real <label> wrapping a visible-to-a11y input: iOS Safari and some
              Android browsers ignore a synthetic .click() on a display:none input. */}
          <label
            className={`p-2.5 bg-white/5 text-slate-300 rounded-xl transition-colors flex-shrink-0 flex items-center justify-center ${
              isSending || pendingFile
                ? 'opacity-50 cursor-not-allowed'
                : 'cursor-pointer hover:bg-white/10'
            }`}
            aria-label="Attach image"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_IMAGE_TYPES.join(',')}
              onChange={handleFilePick}
              disabled={isSending || !!pendingFile}
              className="sr-only"
            />
            <Paperclip className="w-4 h-4" />
          </label>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={t('supportPlaceholder')}
            rows={1}
            disabled={isSending}
            className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2 text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-transparent resize-none disabled:opacity-50 max-h-[100px]"
            style={{ minHeight: '38px' }}
          />
          <button
            onClick={handleSend}
            disabled={isSending || (!input.trim() && !pendingFile)}
            className="p-2.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:from-slate-700 disabled:to-slate-700 disabled:cursor-not-allowed text-white rounded-xl transition-all flex-shrink-0"
          >
            {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Lightbox — portal to body so a transformed ancestor (e.g. a sliding
          drawer using `translate`) doesn't trap our position:fixed inside it. */}
      {lightboxUrl && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-6 cursor-zoom-out"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-full object-contain rounded-lg cursor-default"
          />
        </div>,
        document.body
      )}
    </div>
  )
}

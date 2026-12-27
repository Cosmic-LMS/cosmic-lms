/**
 * AI API — thin wrapper that wires app-specific authFetch into the AI module.
 *
 * Streaming calls are wrapped to handle authFetch specifics:
 * - authFetch throws ApiError for 5xx (never reaches the caller's status check)
 * - authFetch has a 15s timeout that may be tight for LLM first-token latency
 */
import { authFetch } from '@/lib/auth-fetch'
import { createAiApi, type InaccessibleLink } from '@ai/web/api'

export type { InaccessibleLink }

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

const aiApi = createAiApi(authFetch, API_URL)

export const checkAiEnabled = aiApi.checkAiEnabled

/**
 * Wrapper around the AI module's streaming check that catches ApiError thrown
 * by authFetch for 5xx / timeout and maps them to onError codes.
 */
export async function streamAiCheck(
  projectId: number,
  content: string,
  googleDocUrl: string | undefined,
  onChunk: (text: string) => void,
  onDone: (fullText: string, remaining?: number) => void,
  onError: (error: string, detail?: string) => void,
  signal?: AbortSignal,
  onAccessNeeded?: (urls: InaccessibleLink[]) => void,
): Promise<void> {
  try {
    await aiApi.streamPrecheck(
      projectId, content, googleDocUrl,
      onChunk, onDone, onError, signal, onAccessNeeded,
    )
  } catch (err: any) {
    if (err?.name === 'AbortError') return
    const status = err?.status as number | undefined
    const detail = `${err?.message || err?.type || 'fetch error'} (status: ${status || 'none'})`.slice(0, 300)
    if (status === 503 || status === 429) {
      onError('overloaded', detail)
    } else if (status === 502 || err?.type === 'timeout') {
      onError('connection', detail)
    } else {
      onError('network', detail)
    }
  }
}

// ============ TUTOR API ============

export const getTutorConversations = aiApi.getTutorConversations

export const getTutorConversation = aiApi.getTutorConversation

export async function streamTutorChat(
  message: string,
  courseId: number,
  lessonId: number | undefined,
  conversationId: string | undefined,
  onMeta: (meta: { conversationId: string }) => void,
  onChunk: (text: string) => void,
  onDone: (fullText: string, messageId?: string) => void,
  onError: (error: string, detail?: string) => void,
  signal?: AbortSignal
): Promise<void> {
  try {
    await aiApi.streamTutorChat(
      message, courseId, lessonId, conversationId,
      onMeta, onChunk, onDone, onError, signal,
    )
  } catch (err: any) {
    if (err?.name === 'AbortError') return
    const status = err?.status as number | undefined
    const detail = `${err?.message || err?.type || 'fetch error'} (status: ${status || 'none'})`.slice(0, 300)
    if (status === 503 || status === 429) {
      onError('overloaded', detail)
    } else if (status === 502 || err?.type === 'timeout') {
      onError('connection', detail)
    } else {
      onError('network', detail)
    }
  }
}

export const indexCourse = aiApi.indexCourse

export const getSubtitleUrl = aiApi.getSubtitleUrl

export const submitTutorFeedback: typeof aiApi.submitTutorFeedback = aiApi.submitTutorFeedback

export const getTutorStats = aiApi.getTutorStats

export const getTutorInbox = aiApi.getTutorInbox
export const updateTutorReview = aiApi.updateTutorReview

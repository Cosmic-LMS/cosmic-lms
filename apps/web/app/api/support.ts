import { authFetch, ApiError, type ApiErrorType, type AuthFetchOptions } from '@/lib/auth-fetch'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

export interface SupportMessage {
  id: string
  sender: 'student' | 'admin'
  text: string
  mediaUrl?: string | null
  mediaType?: string | null
  createdAt: string
  editedAt?: string | null
}

/** With `after`, returns messages created or edited since that timestamp */
export async function getSupportMessages(after?: string): Promise<{
  messages: SupportMessage[]
  conversationId: string | null
}> {
  const params = after ? `?after=${encodeURIComponent(after)}&edits=1` : ''
  const response = await authFetch(`${API_URL}/support/messages${params}`)

  if (!response.ok) return { messages: [], conversationId: null }
  return response.json()
}

export type SendSupportResult =
  | { ok: true; message: SupportMessage; conversationId: string }
  | { ok: false; errorType: ApiErrorType | 'rejected'; detail: string | null }

/** Uploads need more headroom than the 15s default — mobile uplinks are slow */
const UPLOAD_TIMEOUT_MS = 120_000

export async function sendSupportMessage(
  text: string,
  pageUrl?: string,
  pageTitle?: string,
  file?: File | null,
): Promise<SendSupportResult> {
  let init: AuthFetchOptions
  if (file) {
    const form = new FormData()
    if (text) form.append('text', text)
    if (pageUrl) form.append('pageUrl', pageUrl)
    if (pageTitle) form.append('pageTitle', pageTitle)
    form.append('file', file)
    // Don't set Content-Type — browser sets it with the right boundary
    init = { method: 'POST', body: form, timeoutMs: UPLOAD_TIMEOUT_MS }
  } else {
    init = {
      method: 'POST',
      body: JSON.stringify({ text, pageUrl, pageTitle }),
    }
  }

  // authFetch throws on 5xx/timeout/network — never let that escape as an
  // unhandled rejection, the caller needs to roll back its optimistic message.
  try {
    const response = await authFetch(`${API_URL}/support/messages`, init)

    if (!response.ok) {
      const body = await response.json().catch(() => null)
      return {
        ok: false,
        errorType: response.status === 401 || response.status === 403 ? 'auth' : 'rejected',
        detail: typeof body?.error === 'string' ? body.error : null,
      }
    }

    const data = await response.json()
    return { ok: true, message: data.message, conversationId: data.conversationId }
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, errorType: error.type, detail: error.message }
    }
    return { ok: false, errorType: 'network', detail: null }
  }
}

export async function getSupportConfig(): Promise<{ enabled: boolean }> {
  try {
    const response = await authFetch(`${API_URL}/support/config`)
    if (!response.ok) return { enabled: false }
    return response.json()
  } catch {
    return { enabled: false }
  }
}

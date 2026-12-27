/**
 * Authenticated fetch utility
 *
 * Sends requests directly to the API with credentials: 'include'.
 * The browser automatically sends the httpOnly auth_token cookie
 * when COOKIE_DOMAIN is set to the shared root domain (e.g. .example.com).
 * The API CORS config allows wildcard origins with credentials.
 */

/** Error types for diagnosing API failures */
export type ApiErrorType = 'auth' | 'timeout' | 'network' | 'cors' | 'server'

export class ApiError extends Error {
  type: ApiErrorType
  status?: number

  constructor(type: ApiErrorType, message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.type = type
    this.status = status
  }
}

export function clearAuthToken(): void {
  if (typeof document === 'undefined') return
  const cookieDomain = process.env.NEXT_PUBLIC_COOKIE_DOMAIN || ''
  const expires = 'expires=Thu, 01 Jan 1970 00:00:00 GMT'
  // Clear with all possible attribute combinations
  document.cookie = `auth_token=; path=/; ${expires}`
  document.cookie = `auth_token=; path=/; ${expires}; Secure; SameSite=None`
  if (cookieDomain) {
    document.cookie = `auth_token=; path=/; domain=${cookieDomain}; ${expires}; Secure; SameSite=None`
  }
}

export interface AuthFetchOptions extends RequestInit {
  /** Timeout in ms. Set to 0 to disable. Default: 15000 */
  timeoutMs?: number
}

export async function authFetch(url: string, options: AuthFetchOptions = {}): Promise<Response> {
  const { timeoutMs: customTimeout, ...fetchOptions } = options

  // For FormData, let the browser set Content-Type so the multipart boundary
  // is included. Only default to JSON when the caller didn't supply a body
  // that browsers know how to type themselves.
  const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData
  const headers: HeadersInit = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...fetchOptions.headers,
  }

  // Timeout via AbortController (15s default, 0 = disabled)
  const timeoutMs = customTimeout ?? 15_000
  const controller = new AbortController()
  const timeoutId = timeoutMs > 0
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null

  const existingSignal = fetchOptions.signal
  if (existingSignal) {
    if (existingSignal.aborted) {
      controller.abort()
    } else {
      existingSignal.addEventListener('abort', () => controller.abort(), { once: true })
    }
  }

  let response: Response
  try {
    response = await fetch(url, {
      ...fetchOptions,
      headers,
      credentials: 'include',
      signal: controller.signal,
    })
  } catch (error: any) {
    if (error.name === 'AbortError' && !existingSignal?.aborted) {
      throw new ApiError('timeout', `Request timed out after ${timeoutMs / 1000}s: ${url}`)
    }
    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new ApiError('cors', `Request blocked (CORS or network): ${url}`)
    }
    throw new ApiError('network', `Network error: ${error.message}`)
  } finally {
    if (timeoutId) clearTimeout(timeoutId)
  }

  // Classify server errors
  if (response.status >= 500) {
    throw new ApiError('server', `Server error ${response.status}: ${url}`, response.status)
  }

  return response
}

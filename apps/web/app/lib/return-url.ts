/**
 * Helpers for "send the user back where they came from" after a login.
 *
 * The contract: every redirect to /login carries a `returnUrl` query param
 * holding a *relative, same-origin* path (with its query string). The login
 * form reads it and navigates there instead of /dashboard.
 */

/** Short-lived cookie carrying the post-login destination across the Google OAuth round-trip. */
export const OAUTH_RETURN_COOKIE = 'oauth_return_url'

/** Paths that must never be a return target — landing on them post-login is a loop. */
const NON_RETURNABLE_PATHS = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/check-email',
  '/setup',
]

/**
 * Validate a candidate return target. Returns the normalized path, or null when
 * the value is missing, off-origin (open-redirect attempt) or non-returnable.
 */
export function sanitizeReturnUrl(value: string | null | undefined): string | null {
  if (!value) return null

  let decoded = value
  try {
    decoded = decodeURIComponent(value)
  } catch {
    // Malformed percent-encoding — fall back to the raw value, the checks below still apply
  }

  // Must be a relative path. Reject protocol-relative ("//evil.com"), absolute
  // URLs ("https://evil.com") and backslash variants browsers normalize to "//".
  if (!decoded.startsWith('/')) return null
  if (decoded.startsWith('//') || decoded.startsWith('/\\')) return null
  if (decoded.includes('\\')) return null

  const path = decoded.split(/[?#]/)[0] || '/'
  if (path === '/') return null
  if (NON_RETURNABLE_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) return null

  return decoded
}

/** The current location (path + query) as a return target, or null if unusable. */
export function currentReturnUrl(): string | null {
  if (typeof window === 'undefined') return null
  return sanitizeReturnUrl(window.location.pathname + window.location.search)
}

/**
 * Append a `returnUrl` param to a login URL.
 * Pass `returnUrl` explicitly, or omit it to capture the current location.
 */
export function withReturnUrl(loginUrl: string, returnUrl?: string | null): string {
  const target = returnUrl === undefined ? currentReturnUrl() : sanitizeReturnUrl(returnUrl)
  if (!target) return loginUrl
  const separator = loginUrl.includes('?') ? '&' : '?'
  return `${loginUrl}${separator}returnUrl=${encodeURIComponent(target)}`
}

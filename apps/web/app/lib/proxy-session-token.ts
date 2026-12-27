/**
 * Keeps session tokens out of page JavaScript when API responses travel
 * through the generic /api/proxy route.
 *
 * The proxy attaches the httpOnly auth cookie as a Bearer token to ANY API
 * path and used to return the body untouched. Token-issuing endpoints
 * (/auth/refresh, /auth/login, /auth/password/change, /cloud/auth/switch-school,
 * /cloud/auth/login/select-tenant, …) answer with `{ token }`, so any XSS could
 * call `/api/proxy/auth/refresh` and read a fresh 7-day JWT — which made the
 * httpOnly cookie pointless.
 *
 * For responses from the auth namespaces the proxy therefore moves the token
 * into the httpOnly cookie and removes it from the body. Flows keep working
 * (the session is updated), but the token never reaches the page.
 */

/** API namespaces whose endpoints issue session tokens. */
const TOKEN_ISSUING_PREFIXES = ['/auth', '/cloud/auth']

/** Path segments that would let a request escape the path it appears to target. */
export function hasUnsafePathSegments(segments: string[]): boolean {
  return segments.some(
    (segment) => segment === '' || segment === '.' || segment === '..' || /[\\/]/.test(segment) || /%2f|%5c/i.test(segment)
  )
}

/** True when the (already resolved) API pathname belongs to a token-issuing namespace. */
export function isTokenIssuingPath(apiPathname: string): boolean {
  const path = `/${apiPathname}`.replace(/\/{2,}/g, '/').replace(/\/+$/, '').toLowerCase()
  return TOKEN_ISSUING_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
}

const looksLikeJwt = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)

/**
 * Remove a session JWT from a JSON response body.
 * Returns the body to send to the browser and the token to store in the cookie.
 * Anything that is not a JSON object with a JWT-shaped `token` is returned unchanged.
 */
export function extractSessionToken(bodyText: string): { body: string; token: string | null } {
  let parsed: unknown
  try {
    parsed = JSON.parse(bodyText)
  } catch {
    return { body: bodyText, token: null }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { body: bodyText, token: null }
  }
  const { token, ...rest } = parsed as Record<string, unknown>
  if (!looksLikeJwt(token)) {
    return { body: bodyText, token: null }
  }
  return { body: JSON.stringify(rest), token }
}

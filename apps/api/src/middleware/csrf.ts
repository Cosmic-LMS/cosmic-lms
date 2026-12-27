import type { Context, MiddlewareHandler } from 'hono'
import { getCookie } from 'hono/cookie'

/**
 * CSRF protection for cookie-authenticated requests.
 *
 * With COOKIE_DOMAIN set, the web app issues the session cookie with
 * SameSite=None so the browser can call the API on a sibling subdomain. That
 * also means ANY site can make the browser send it: a plain HTML form with
 * enctype=text/plain is a "simple" request (no CORS preflight), and JSON body
 * parsing used to accept it. CORS only stops the attacker from reading the
 * answer, not the request from being executed.
 *
 * Only requests that rely on the ambient cookie are checked. A request that
 * carries an Authorization header (the web app's server-side proxy, API
 * clients, API keys) cannot be forged cross-site: that header forces a
 * preflight, which only allowed origins pass.
 *
 * For a cookie-authenticated state-changing request:
 *  - `Origin`, when present, must be one of ALLOWED_ORIGINS;
 *  - without `Origin`, `Sec-Fetch-Site` must not say the request came from
 *    another site (browsers set both headers themselves; page JS cannot);
 *  - a body must be JSON, or multipart (uploads) — never text/plain or
 *    urlencoded, the content types an HTML form can produce silently.
 */

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
const AUTH_COOKIE = 'auth_token'

export function createOriginMatcher(allowedOrigins: readonly string[]): (origin: string) => boolean {
  const wildcardSuffixes = allowedOrigins.filter((o) => o.startsWith('*.')).map((o) => o.slice(1))
  const exact = new Set(allowedOrigins.filter((o) => !o.startsWith('*.')))
  return (origin: string) => {
    if (exact.has(origin)) return true
    try {
      const host = new URL(origin).hostname
      return wildcardSuffixes.some((suffix) => host.endsWith(suffix) && host !== suffix.slice(1))
    } catch {
      return false
    }
  }
}

function usesAmbientCookie(c: Context): boolean {
  if (c.req.header('Authorization')) return false
  return Boolean(getCookie(c, AUTH_COOKIE))
}

function hasBody(c: Context): boolean {
  const length = c.req.header('Content-Length')
  if (length !== undefined) return length !== '0'
  return c.req.header('Transfer-Encoding') !== undefined || c.req.header('Content-Type') !== undefined
}

export function createCsrfProtection(allowedOrigins: readonly string[]): MiddlewareHandler {
  const isAllowedOrigin = createOriginMatcher(allowedOrigins)

  return async (c, next) => {
    if (SAFE_METHODS.has(c.req.method) || !usesAmbientCookie(c)) {
      return next()
    }

    const origin = c.req.header('Origin')
    if (origin) {
      if (!isAllowedOrigin(origin)) {
        return c.json({ error: 'Cross-site request blocked', code: 'CSRF_ORIGIN' }, 403)
      }
    } else {
      const site = c.req.header('Sec-Fetch-Site')
      if (site === 'cross-site' || site === 'same-site') {
        return c.json({ error: 'Cross-site request blocked', code: 'CSRF_ORIGIN' }, 403)
      }
    }

    if (hasBody(c)) {
      const contentType = (c.req.header('Content-Type') || '').toLowerCase()
      const isJson = contentType.startsWith('application/json')
      const isMultipart = contentType.startsWith('multipart/form-data')
      if (!isJson && !isMultipart) {
        return c.json({ error: 'Unsupported content type', code: 'CSRF_CONTENT_TYPE' }, 415)
      }
    }

    return next()
  }
}

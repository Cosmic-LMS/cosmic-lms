import { NextRequest, NextResponse } from 'next/server'

/**
 * CSRF guard for route handlers that act on the session cookie
 * (/api/proxy, /api/auth/password/change, uploads, …).
 *
 * These routes turn the httpOnly cookie into an API call. With COOKIE_DOMAIN
 * the cookie is SameSite=None, so another site can make the browser send it —
 * e.g. an HTML form with enctype=text/plain posting to
 * /api/proxy/auth/password/change. The browser tells us where a request comes
 * from in headers page JS cannot set:
 *
 *  - `Sec-Fetch-Site: same-origin` → ours, allowed;
 *  - `Sec-Fetch-Site: cross-site` → refused;
 *  - otherwise `Origin` must be this app's own origin (or listed in
 *    CSRF_TRUSTED_ORIGINS, comma-separated, for setups where another origin
 *    legitimately posts here);
 *  - a request with neither header is not from a browser and is let through.
 *
 * Bodies must be JSON or multipart: never the text/plain / urlencoded types a
 * cross-site form can send without a preflight.
 */

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

function ownHosts(request: NextRequest): Set<string> {
  const hosts = new Set<string>()
  for (const value of [request.headers.get('x-forwarded-host'), request.headers.get('host')]) {
    // A proxy chain may append: "public.example.com, internal:3000"
    for (const host of (value || '').split(',')) {
      const trimmed = host.trim().toLowerCase()
      if (trimmed) hosts.add(trimmed)
    }
  }
  if (request.nextUrl?.host) hosts.add(request.nextUrl.host.toLowerCase())
  return hosts
}

function trustedOrigins(): Set<string> {
  return new Set(
    (process.env.CSRF_TRUSTED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, '').toLowerCase())
      .filter(Boolean)
  )
}

export function isSameOriginRequest(request: NextRequest): boolean {
  const site = request.headers.get('sec-fetch-site')
  if (site === 'same-origin') return true
  if (site === 'cross-site') return false

  const origin = request.headers.get('origin')
  if (!origin) {
    // No Origin: a browser reporting a sibling site is refused; a client that
    // sends neither header is not a browser.
    return site !== 'same-site'
  }

  const normalized = origin.trim().toLowerCase()
  if (trustedOrigins().has(normalized)) return true
  try {
    return ownHosts(request).has(new URL(normalized).host)
  } catch {
    return false
  }
}

/** Returns a rejection response for a forged state-changing request, or null when it may proceed. */
export function csrfRejection(request: NextRequest): NextResponse | null {
  if (SAFE_METHODS.has(request.method)) return null

  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-site request blocked', code: 'CSRF_ORIGIN' }, { status: 403 })
  }

  const contentType = (request.headers.get('content-type') || '').toLowerCase()
  if (contentType && !contentType.startsWith('application/json') && !contentType.startsWith('multipart/form-data')) {
    return NextResponse.json({ error: 'Unsupported content type', code: 'CSRF_CONTENT_TYPE' }, { status: 415 })
  }
  return null
}

import { NextRequest, NextResponse } from 'next/server'
import { serverFetch } from '@/app/lib/server-fetch'
import { clientIpHeaders } from '@/app/lib/client-ip'
import { csrfRejection } from '@/app/lib/csrf'
import { AUTH_COOKIE_NAME, authCookieOptions } from '@/app/lib/auth-cookie'
import { extractSessionToken, hasUnsafePathSegments, isTokenIssuingPath } from '@/app/lib/proxy-session-token'

export const dynamic = 'force-dynamic'

const API_URL = process.env.API_URL_INTERNAL || process.env.NEXT_PUBLIC_API_URL

async function proxy(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  // State-changing calls made with the session cookie must come from this app
  const forged = csrfRejection(request)
  if (forged) return forged

  if (!API_URL) {
    return NextResponse.json({ error: 'API_URL not configured' }, { status: 500 })
  }

  const { path } = await params
  // "../" or an encoded slash would make the upstream URL resolve to a
  // different API path than the one checked below.
  if (hasUnsafePathSegments(path)) {
    return NextResponse.json({ error: 'Invalid path' }, { status: 400 })
  }
  const apiPath = path.join('/')
  const search = request.nextUrl.searchParams.toString()
  const url = `${API_URL}/${apiPath}${search ? `?${search}` : ''}`

  const token = request.cookies.get('auth_token')?.value

  // Forward relevant headers
  const headers: Record<string, string> = {}

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const contentType = request.headers.get('content-type')
  if (contentType) {
    headers['Content-Type'] = contentType
  } else if (request.method !== 'GET' && request.method !== 'HEAD') {
    headers['Content-Type'] = 'application/json'
  }

  // Let the API rate-limit by the real client instead of by this server
  Object.assign(headers, clientIpHeaders(request.headers))

  const acceptLanguage = request.headers.get('accept-language')
  if (acceptLanguage) {
    headers['Accept-Language'] = acceptLanguage
  }

  // Forward body for non-GET/HEAD requests
  let body: string | null = null
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    body = await request.text()
  }

  try {
    const apiResponse = await serverFetch(url, {
      method: request.method,
      headers,
      body,
    })

    const responseHeaders = new Headers()
    const responseContentType = apiResponse.headers.get('content-type')
    if (responseContentType) {
      responseHeaders.set('Content-Type', responseContentType)
    }

    // Prevent CDN/proxy from caching authenticated responses
    responseHeaders.set('Cache-Control', 'private, no-store, no-cache, must-revalidate')

    // SSE streams must be passed through as-is for real-time streaming
    const isSSE = responseContentType?.includes('text/event-stream')
    if (isSSE) {
      return new NextResponse(apiResponse.body, {
        status: apiResponse.status,
        statusText: apiResponse.statusText,
        headers: responseHeaders,
      })
    }

    // Token-issuing endpoints (refresh, login, password change, school
    // switch, …) answer with a session JWT. It goes into the httpOnly cookie
    // and is removed from the body, so page JS — and therefore XSS — can
    // never read a session token through this proxy.
    if (isTokenIssuingPath(apiPath) && responseContentType?.includes('application/json')) {
      const { body: safeBody, token: sessionToken } = extractSessionToken(await apiResponse.text())
      const res = new NextResponse(safeBody, {
        status: apiResponse.status,
        statusText: apiResponse.statusText,
        headers: responseHeaders,
      })
      if (sessionToken && apiResponse.ok) {
        res.cookies.set(AUTH_COOKIE_NAME, sessionToken, authCookieOptions())
      }
      return res
    }

    // Buffer all other responses to prevent stream/socket leaks
    // when clients disconnect before the stream is fully consumed
    const buffer = await apiResponse.arrayBuffer()
    return new NextResponse(buffer, {
      status: apiResponse.status,
      statusText: apiResponse.statusText,
      headers: responseHeaders,
    })
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error)
    console.error(`[proxy] Failed to fetch ${request.method} /${apiPath}: ${errMsg}`)
    if (error instanceof Error && error.name === 'AbortError') {
      return NextResponse.json({ error: 'Request timeout' }, { status: 504 })
    }
    return NextResponse.json(
      { error: `Failed to connect to API: ${errMsg}` },
      { status: 502 }
    )
  }
}

export const GET = proxy
export const POST = proxy
export const PUT = proxy
export const PATCH = proxy
export const DELETE = proxy

import { NextRequest, NextResponse } from 'next/server'
import { env } from '../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'
import { clientIpHeaders } from '@/app/lib/client-ip'
import { AUTH_COOKIE_NAME } from '@/app/lib/auth-cookie'
import { setAuthCookie } from '../auth/_shared'

/**
 * Same-origin proxy for the Cloud edition's /cloud/* API routes.
 *
 * - Forwards the httpOnly auth cookie as a Bearer header when `auth` is set.
 * - Moves a `token` from the API response into the auth cookie and strips it
 *   from the JSON body, so page JS never sees a session token.
 * - In the community edition the API has no /cloud routes and answers 404,
 *   which is passed through unchanged.
 */
export async function proxyCloud(
  request: NextRequest,
  path: string,
  opts: { method?: 'GET' | 'POST'; auth?: boolean } = {}
) {
  const method = opts.method ?? 'POST'
  try {
    const headers: Record<string, string> = { ...clientIpHeaders(request.headers) }
    const acceptLanguage = request.headers.get('Accept-Language')
    if (acceptLanguage) headers['Accept-Language'] = acceptLanguage

    if (opts.auth) {
      const token = request.cookies.get(AUTH_COOKIE_NAME)?.value
      if (!token) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
      headers['Authorization'] = `Bearer ${token}`
    }

    let body: string | undefined
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(await request.json().catch(() => ({})))
    }

    const response = await serverFetch(`${env.API_URL_INTERNAL}/cloud${path}`, {
      method,
      headers,
      body,
    })

    const data = (await response
      .json()
      .catch(() => ({ error: 'Invalid response from server' }))) as Record<string, unknown>

    const { token, ...rest } = data
    const res = NextResponse.json(rest, { status: response.status })
    if (response.ok && typeof token === 'string' && token) {
      setAuthCookie(res, token)
    }
    return res
  } catch (error) {
    console.error(`Cloud proxy error (${path}):`, error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

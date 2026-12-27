import { describe, it, expect, beforeAll, afterEach } from 'bun:test'
import { NextRequest } from 'next/server'
import {
  extractSessionToken,
  hasUnsafePathSegments,
  isTokenIssuingPath,
} from '../../../app/lib/proxy-session-token'

// H1: the generic proxy must never hand a session JWT to page JavaScript.

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOiJ1MSJ9.c2lnbmF0dXJl'

describe('isTokenIssuingPath', () => {
  it('covers the core and cloud auth namespaces', () => {
    for (const p of ['auth/refresh', 'auth/login', 'auth/password/change', 'auth/google/callback', 'cloud/auth/switch-school', 'cloud/auth/login/select-tenant', '/auth/refresh/', 'AUTH/Refresh', 'auth//refresh']) {
      expect(isTokenIssuingPath(p)).toBe(true)
    }
  })
  it('leaves other API paths alone', () => {
    for (const p of ['courses', 'authors/1', 'settings/auth', 'cloud/billing/status', 'cloud/authz']) {
      expect(isTokenIssuingPath(p)).toBe(false)
    }
  })
})

describe('hasUnsafePathSegments', () => {
  it('rejects traversal and encoded separators', () => {
    expect(hasUnsafePathSegments(['courses', '..', 'auth', 'refresh'])).toBe(true)
    expect(hasUnsafePathSegments(['.', 'auth'])).toBe(true)
    expect(hasUnsafePathSegments(['courses/../auth', 'refresh'])).toBe(true)
    expect(hasUnsafePathSegments(['courses%2F..%2Fauth'])).toBe(true)
    expect(hasUnsafePathSegments(['a', ''])).toBe(true)
  })
  it('accepts ordinary paths', () => {
    expect(hasUnsafePathSegments(['auth', 'refresh'])).toBe(false)
    expect(hasUnsafePathSegments(['courses', '12', 'lessons', 'intro.v2'])).toBe(false)
  })
})

describe('extractSessionToken', () => {
  it('moves a JWT out of the body', () => {
    const { body, token } = extractSessionToken(JSON.stringify({ message: 'ok', token: JWT, user: { id: 'u1' } }))
    expect(token).toBe(JWT)
    expect(JSON.parse(body)).toEqual({ message: 'ok', user: { id: 'u1' } })
    expect(body).not.toContain(JWT)
  })
  it('does not touch bodies without a JWT-shaped token', () => {
    for (const raw of ['{"token":"abc"}', '{"tempToken":"x.y.z"}', '[1,2]', 'not json', '{"token":null}', '']) {
      expect(extractSessionToken(raw)).toEqual({ body: raw, token: null })
    }
  })
})

describe('/api/proxy route', () => {
  const realFetch = globalThis.fetch
  let proxy: typeof import('../../../app/api/proxy/[...path]/route')
  let upstream: { url: string; init: RequestInit }[] = []

  beforeAll(async () => {
    process.env.API_URL_INTERNAL = 'http://api.internal:5001'
    proxy = await import('../../../app/api/proxy/[...path]/route')
  })
  afterEach(() => {
    globalThis.fetch = realFetch
    upstream = []
  })

  const respondWith = (body: unknown, init: ResponseInit = {}) => {
    globalThis.fetch = (async (url: any, reqInit: any) => {
      upstream.push({ url: String(url), init: reqInit })
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
        ...init,
      })
    }) as any
  }
  const call = (method: 'GET' | 'POST', path: string[], body?: string) =>
    (proxy as any)[method](
      new NextRequest(`http://localhost:3000/api/proxy/${path.join('/')}`, {
        method,
        body,
        headers: { cookie: 'auth_token=old-session', 'content-type': 'application/json', origin: 'http://localhost:3000' },
      }),
      { params: Promise.resolve({ path }) }
    ) as Promise<Response>

  it('XSS calling /api/proxy/auth/refresh gets no token; the cookie is rotated instead', async () => {
    respondWith({ message: 'Token refreshed', token: JWT, user: { id: 'u1' } })
    const res = await call('POST', ['auth', 'refresh'], '{}')

    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text).not.toContain(JWT)
    expect(JSON.parse(text)).toEqual({ message: 'Token refreshed', user: { id: 'u1' } })

    const setCookie = res.headers.get('set-cookie') || ''
    expect(setCookie).toContain(`auth_token=${JWT}`)
    expect(setCookie.toLowerCase()).toContain('httponly')
    // the request itself was still authenticated with the existing cookie
    expect((upstream[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer old-session')
  })

  it('same for cloud token-issuing endpoints', async () => {
    respondWith({ token: JWT, tenant: { slug: 'b' } })
    const res = await call('POST', ['cloud', 'auth', 'switch-school'], '{"tenantSlug":"b"}')
    expect(await res.text()).not.toContain(JWT)
    expect(res.headers.get('set-cookie') || '').toContain(`auth_token=${JWT}`)
  })

  it('an error response never sets a cookie', async () => {
    respondWith({ error: 'nope', token: JWT }, { status: 401 })
    const res = await call('POST', ['auth', 'refresh'], '{}')
    expect(res.status).toBe(401)
    expect(await res.text()).not.toContain(JWT)
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('path traversal into the auth namespace is refused before reaching the API', async () => {
    respondWith({ token: JWT })
    const res = await call('POST', ['courses', '..', 'auth', 'refresh'], '{}')
    expect(res.status).toBe(400)
    expect(upstream).toHaveLength(0)
  })

  it('other API responses pass through unchanged', async () => {
    respondWith({ items: [{ id: 1, token: 'not-a-session' }], token: 'opaque-api-key' })
    const res = await call('GET', ['courses'])
    expect(JSON.parse(await res.text())).toEqual({ items: [{ id: 1, token: 'not-a-session' }], token: 'opaque-api-key' })
    expect(res.headers.get('set-cookie')).toBeNull()
  })
})

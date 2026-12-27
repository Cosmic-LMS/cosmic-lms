import { describe, it, expect, beforeAll, afterEach } from 'bun:test'
import { NextRequest } from 'next/server'
import { csrfRejection, isSameOriginRequest } from '../../../app/lib/csrf'

// H5: routes that act on the session cookie must refuse requests another site
// made the browser send (cookie is SameSite=None when COOKIE_DOMAIN is set).

const APP = 'https://app.example.com'
const req = (headers: Record<string, string>, method = 'POST') =>
  new NextRequest(`${APP}/api/proxy/auth/password/change`, { method, headers: { host: 'app.example.com', ...headers }, body: method === 'GET' ? undefined : '{}' })

const savedTrusted = process.env.CSRF_TRUSTED_ORIGINS
afterEach(() => {
  if (savedTrusted === undefined) delete process.env.CSRF_TRUSTED_ORIGINS
  else process.env.CSRF_TRUSTED_ORIGINS = savedTrusted
})

describe('isSameOriginRequest', () => {
  it('trusts the browser-set Sec-Fetch-Site', () => {
    expect(isSameOriginRequest(req({ 'sec-fetch-site': 'same-origin' }))).toBe(true)
    expect(isSameOriginRequest(req({ 'sec-fetch-site': 'cross-site', origin: APP }))).toBe(false)
  })
  it('falls back to comparing Origin with the app host', () => {
    expect(isSameOriginRequest(req({ origin: APP }))).toBe(true)
    expect(isSameOriginRequest(req({ origin: 'https://evil.example' }))).toBe(false)
    expect(isSameOriginRequest(req({ origin: 'https://user-content.example.com', 'sec-fetch-site': 'same-site' }))).toBe(false)
    expect(isSameOriginRequest(req({ origin: 'null' }))).toBe(false)
  })
  it('uses the public host behind a reverse proxy', () => {
    expect(isSameOriginRequest(req({ host: 'web:3000', 'x-forwarded-host': 'app.example.com', origin: APP }))).toBe(true)
  })
  it('honours CSRF_TRUSTED_ORIGINS', () => {
    process.env.CSRF_TRUSTED_ORIGINS = 'https://www.example.com/, https://partner.example'
    expect(isSameOriginRequest(req({ origin: 'https://www.example.com' }))).toBe(true)
    expect(isSameOriginRequest(req({ origin: 'https://other.example' }))).toBe(false)
  })
  it('lets non-browser clients through, but not a browser on a sibling site without Origin', () => {
    expect(isSameOriginRequest(req({}))).toBe(true)
    expect(isSameOriginRequest(req({ 'sec-fetch-site': 'none' }))).toBe(true)
    expect(isSameOriginRequest(req({ 'sec-fetch-site': 'same-site' }))).toBe(false)
  })
})

describe('csrfRejection', () => {
  it('ignores safe methods', () => {
    expect(csrfRejection(req({ origin: 'https://evil.example' }, 'GET'))).toBeNull()
  })
  it('403 for a cross-site state change', async () => {
    const res = csrfRejection(req({ origin: 'https://evil.example', 'content-type': 'text/plain' }))!
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('CSRF_ORIGIN')
  })
  it('415 for form content types even from the app itself', async () => {
    for (const type of ['text/plain;charset=UTF-8', 'application/x-www-form-urlencoded']) {
      const res = csrfRejection(req({ origin: APP, 'content-type': type }))!
      expect(res.status).toBe(415)
    }
  })
  it('passes JSON, multipart and bodyless requests from the app', () => {
    expect(csrfRejection(req({ origin: APP, 'content-type': 'application/json' }))).toBeNull()
    expect(csrfRejection(req({ origin: APP, 'content-type': 'multipart/form-data; boundary=x' }))).toBeNull()
    expect(csrfRejection(new NextRequest(`${APP}/api/upload/1`, { method: 'DELETE', headers: { host: 'app.example.com', origin: APP } }))).toBeNull()
  })
})

describe('/api/proxy refuses forged requests before touching the API', () => {
  const realFetch = globalThis.fetch
  let proxy: typeof import('../../../app/api/proxy/[...path]/route')
  let calls = 0
  beforeAll(async () => {
    process.env.API_URL_INTERNAL = 'http://api.internal:5001'
    proxy = await import('../../../app/api/proxy/[...path]/route')
  })
  afterEach(() => { globalThis.fetch = realFetch; calls = 0 })

  const run = (headers: Record<string, string>, body: string) => {
    globalThis.fetch = (async () => { calls++; return new Response('{"message":"ok"}', { headers: { 'content-type': 'application/json' } }) }) as any
    return (proxy as any).POST(
      new NextRequest(`${APP}/api/proxy/auth/password/change`, { method: 'POST', body, headers: { host: 'app.example.com', cookie: 'auth_token=victim', ...headers } }),
      { params: Promise.resolve({ path: ['auth', 'password', 'change'] }) }
    ) as Promise<Response>
  }

  it('text/plain form from another site: 403, API never called', async () => {
    const res = await run({ origin: 'https://evil.example', 'content-type': 'text/plain' }, '{"newPassword":"Attacker#12345","x":"="}')
    expect(res.status).toBe(403)
    expect(calls).toBe(0)
  })
  it('the app itself still gets through', async () => {
    const res = await run({ origin: APP, 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' }, '{"newPassword":"x"}')
    expect(res.status).toBe(200)
    expect(calls).toBe(1)
  })
})

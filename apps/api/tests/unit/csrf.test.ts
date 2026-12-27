import { describe, it, expect } from 'bun:test'
import { Hono } from 'hono'
import { createCsrfProtection, createOriginMatcher } from '../../src/middleware/csrf'

// H5: with COOKIE_DOMAIN the session cookie is SameSite=None, so any site can
// make the browser send it. A cookie-authenticated state-changing request must
// come from an allowed origin and carry JSON (or multipart for uploads).

const ALLOWED = ['https://app.example.com', '*.schools.example.com']

function makeApp() {
  const app = new Hono()
  app.use('/*', createCsrfProtection(ALLOWED))
  const ok = (c: any) => c.json({ ok: true })
  app.post('/auth/password/change', ok)
  app.delete('/courses/1', ok)
  app.get('/courses', ok)
  return app
}
const COOKIE = 'auth_token=session-jwt'
const post = (headers: Record<string, string>, body: string | undefined = '{"newPassword":"x"}') =>
  makeApp().request('/auth/password/change', { method: 'POST', headers, body })

describe('createOriginMatcher', () => {
  const match = createOriginMatcher(ALLOWED)
  it('matches exact and wildcard origins only', () => {
    expect(match('https://app.example.com')).toBe(true)
    expect(match('https://a.schools.example.com')).toBe(true)
    expect(match('https://schools.example.com')).toBe(false)
    expect(match('https://evil.example')).toBe(false)
    expect(match('https://app.example.com.evil.example')).toBe(false)
    expect(match('null')).toBe(false)
  })
})

describe('csrfProtection', () => {
  it('blocks the text/plain form attack from another site', async () => {
    const res = await post({
      Cookie: COOKIE,
      Origin: 'https://evil.example',
      'Content-Type': 'text/plain',
    }, '{"newPassword":"Attacker#12345","x":"="}')
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('CSRF_ORIGIN')
  })

  it('blocks a cross-site request even when it is well-formed JSON', async () => {
    const res = await post({ Cookie: COOKIE, Origin: 'https://evil.example', 'Content-Type': 'application/json' })
    expect(res.status).toBe(403)
  })

  it('blocks when Origin is missing but the browser reports another site', async () => {
    expect((await post({ Cookie: COOKIE, 'Sec-Fetch-Site': 'cross-site', 'Content-Type': 'application/json' })).status).toBe(403)
    expect((await post({ Cookie: COOKIE, 'Sec-Fetch-Site': 'same-site', 'Content-Type': 'application/json' })).status).toBe(403)
  })

  it('rejects form content types from an allowed origin too', async () => {
    for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'text/plain;charset=UTF-8']) {
      const res = await post({ Cookie: COOKIE, Origin: 'https://app.example.com', 'Content-Type': type })
      expect(res.status).toBe(415)
      expect((await res.json()).code).toBe('CSRF_CONTENT_TYPE')
    }
  })

  it('allows the web app: allowed origin + JSON or multipart', async () => {
    expect((await post({ Cookie: COOKIE, Origin: 'https://app.example.com', 'Content-Type': 'application/json' })).status).toBe(200)
    expect((await post({ Cookie: COOKIE, Origin: 'https://a.schools.example.com', 'Content-Type': 'application/json; charset=utf-8' })).status).toBe(200)
    expect((await post({ Cookie: COOKIE, Origin: 'https://app.example.com', 'Content-Type': 'multipart/form-data; boundary=x' }, '--x--')).status).toBe(200)
  })

  it('allows bodyless state changes from an allowed origin', async () => {
    const res = await makeApp().request('/courses/1', { method: 'DELETE', headers: { Cookie: COOKIE, Origin: 'https://app.example.com' } })
    expect(res.status).toBe(200)
  })

  it('does not apply to header-authenticated requests (server-side proxy, API clients)', async () => {
    expect((await post({ Authorization: 'Bearer jwt', 'Content-Type': 'text/plain' })).status).toBe(200)
    expect((await post({ Authorization: 'Bearer jwt', Cookie: COOKIE, Origin: 'https://evil.example', 'Content-Type': 'application/json' })).status).toBe(200)
  })

  it('does not apply without the session cookie (webhooks, login) or to safe methods', async () => {
    expect((await post({ Origin: 'https://provider.example', 'Content-Type': 'application/x-www-form-urlencoded' }, 'a=b')).status).toBe(200)
    const res = await makeApp().request('/courses', { headers: { Cookie: COOKIE, Origin: 'https://evil.example' } })
    expect(res.status).toBe(200)
  })

  it('allows non-browser clients that send neither Origin nor Sec-Fetch-Site', async () => {
    expect((await post({ Cookie: COOKIE, 'Content-Type': 'application/json' })).status).toBe(200)
  })
})

import { describe, it, expect, afterEach } from 'bun:test'
import { authCookieOptions } from '../../../app/lib/auth-cookie'

// C7: the session cookie must never be readable from page JS, whatever the
// cookie-domain mode.

const saved = { domain: process.env.COOKIE_DOMAIN, secure: process.env.COOKIE_SECURE }
afterEach(() => {
  if (saved.domain === undefined) delete process.env.COOKIE_DOMAIN
  else process.env.COOKIE_DOMAIN = saved.domain
  if (saved.secure === undefined) delete process.env.COOKIE_SECURE
  else process.env.COOKIE_SECURE = saved.secure
})

describe('authCookieOptions', () => {
  it('is httpOnly and lax in host-only mode', () => {
    delete process.env.COOKIE_DOMAIN
    const o = authCookieOptions()
    expect(o.httpOnly).toBe(true)
    expect(o.sameSite).toBe('lax')
    expect('domain' in o).toBe(false)
  })

  it('is httpOnly with the shared domain in cross-subdomain mode', () => {
    process.env.COOKIE_DOMAIN = '.example.com'
    const o = authCookieOptions()
    expect(o.httpOnly).toBe(true)
    expect(o.sameSite).toBe('none')
    expect((o as any).domain).toBe('.example.com')
  })

  it('clears with maxAge 0 and honours COOKIE_SECURE', () => {
    process.env.COOKIE_SECURE = 'true'
    const o = authCookieOptions(0)
    expect(o.maxAge).toBe(0)
    expect(o.secure).toBe(true)
  })
})

import { describe, it, expect } from 'bun:test'
import { Hono } from 'hono'
import { apiSecureHeaders } from '../../src/middleware/security-headers'

// H2: API responses carry anti-framing, nosniff and HSTS headers, but no
// cross-origin isolation headers that would break the web app's media loads.

describe('apiSecureHeaders', () => {
  it('sets the expected headers', async () => {
    const app = new Hono()
    app.use('/*', apiSecureHeaders)
    app.get('/x', (c) => c.json({ ok: true }))
    const res = await app.request('/x')

    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'")
    expect(res.headers.get('x-frame-options')).toBe('DENY')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('strict-transport-security')).toContain('max-age=31536000')
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
    expect(res.headers.get('cross-origin-resource-policy')).toBeNull()
    expect(res.headers.get('cross-origin-opener-policy')).toBeNull()
  })
})

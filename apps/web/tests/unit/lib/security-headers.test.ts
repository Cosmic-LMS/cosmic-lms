import { describe, it, expect } from 'bun:test'
import { buildSecurityHeaders } from '../../../security-headers.js'

// H2: pages must carry anti-clickjacking CSP, nosniff, HSTS and a referrer policy.

function headerMap(env: Record<string, string | undefined> = {}) {
  return Object.fromEntries(buildSecurityHeaders(env as unknown as NodeJS.ProcessEnv).map((h: { key: string; value: string }) => [h.key, h.value]))
}

describe('buildSecurityHeaders', () => {
  it('enforces frame-ancestors, object-src and base-uri', () => {
    const h = headerMap()
    expect(h['Content-Security-Policy']).toContain("frame-ancestors 'self'")
    expect(h['Content-Security-Policy']).toContain("object-src 'none'")
    expect(h['Content-Security-Policy']).toContain("base-uri 'self'")
    // Yandex Webvisor replays pages in an iframe
    expect(h['Content-Security-Policy']).toContain('https://metrika.yandex.ru')
  })

  it('sends the full policy as report-only', () => {
    expect(headerMap()['Content-Security-Policy-Report-Only']).toContain("default-src 'self'")
  })

  it('sets HSTS, nosniff and referrer policy', () => {
    const h = headerMap()
    expect(h['Strict-Transport-Security']).toContain('max-age=31536000')
    expect(h['X-Content-Type-Options']).toBe('nosniff')
    expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
  })

  it('lets CSP_FRAME_ANCESTORS override the allow-list', () => {
    expect(headerMap({ CSP_FRAME_ANCESTORS: "'none'" })['Content-Security-Policy']).toContain("frame-ancestors 'none'")
  })
})

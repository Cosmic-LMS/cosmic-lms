import { describe, it, expect, afterEach } from 'bun:test'
import { resolveClientIp, clientIpHeaders } from '../../../app/lib/client-ip'

// H7: the web server forwards the client IP to the API so rate limits key on
// the real client, and never on the client-controlled first XFF entry.

const saved = { hops: process.env.TRUSTED_PROXY_HOPS, header: process.env.TRUSTED_CLIENT_IP_HEADER }
afterEach(() => {
  if (saved.hops === undefined) delete process.env.TRUSTED_PROXY_HOPS
  else process.env.TRUSTED_PROXY_HOPS = saved.hops
  if (saved.header === undefined) delete process.env.TRUSTED_CLIENT_IP_HEADER
  else process.env.TRUSTED_CLIENT_IP_HEADER = saved.header
})

describe('resolveClientIp', () => {
  it('takes the entry appended by the trusted proxy', () => {
    delete process.env.TRUSTED_PROXY_HOPS
    expect(resolveClientIp(new Headers({ 'x-forwarded-for': '6.6.6.6, 203.0.113.7' }))).toBe('203.0.113.7')
  })

  it('honours TRUSTED_PROXY_HOPS', () => {
    process.env.TRUSTED_PROXY_HOPS = '2'
    expect(resolveClientIp(new Headers({ 'x-forwarded-for': '6.6.6.6, 203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7')
    process.env.TRUSTED_PROXY_HOPS = '0'
    expect(resolveClientIp(new Headers({ 'x-forwarded-for': '6.6.6.6' }))).toBeNull()
  })

  it('prefers a configured edge header', () => {
    process.env.TRUSTED_CLIENT_IP_HEADER = 'cf-connecting-ip'
    expect(resolveClientIp(new Headers({ 'cf-connecting-ip': '198.51.100.4', 'x-forwarded-for': '1.1.1.1' }))).toBe('198.51.100.4')
  })

  it('forwards a single-entry X-Forwarded-For, or nothing', () => {
    delete process.env.TRUSTED_PROXY_HOPS
    expect(clientIpHeaders(new Headers({ 'x-forwarded-for': '6.6.6.6, 203.0.113.7' }))).toEqual({ 'X-Forwarded-For': '203.0.113.7' })
    expect(clientIpHeaders(new Headers())).toEqual({})
  })
})

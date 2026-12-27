import { describe, it, expect, afterEach } from 'bun:test'
import { Hono } from 'hono'
import { ipFromForwardedFor, getClientIp, trustedProxyHops } from '../../src/lib/client-ip'

// H7 regression: the rate-limit key must not be the client-controlled first
// X-Forwarded-For entry.

describe('ipFromForwardedFor', () => {
  it('takes the entry appended by the single trusted proxy, not the spoofed first one', () => {
    expect(ipFromForwardedFor('6.6.6.6, 203.0.113.7', 1)).toBe('203.0.113.7')
  })

  it('walks further left for more trusted hops', () => {
    expect(ipFromForwardedFor('6.6.6.6, 203.0.113.7, 10.0.0.2', 2)).toBe('203.0.113.7')
  })

  it('uses the left-most entry when there are fewer entries than hops', () => {
    expect(ipFromForwardedFor('203.0.113.7', 2)).toBe('203.0.113.7')
  })

  it('ignores the header with zero hops or when empty', () => {
    expect(ipFromForwardedFor('6.6.6.6', 0)).toBeNull()
    expect(ipFromForwardedFor(' , ', 1)).toBeNull()
    expect(ipFromForwardedFor(undefined, 1)).toBeNull()
  })
})

describe('getClientIp', () => {
  const saved = { ...process.env }
  afterEach(() => {
    process.env.TRUSTED_PROXY_HOPS = saved.TRUSTED_PROXY_HOPS
    process.env.TRUSTED_CLIENT_IP_HEADER = saved.TRUSTED_CLIENT_IP_HEADER
    if (saved.TRUSTED_PROXY_HOPS === undefined) delete process.env.TRUSTED_PROXY_HOPS
    if (saved.TRUSTED_CLIENT_IP_HEADER === undefined) delete process.env.TRUSTED_CLIENT_IP_HEADER
  })

  async function ipFor(headers: Record<string, string>) {
    const app = new Hono()
    app.get('/', (c) => c.text(getClientIp(c)))
    return (await app.request('/', { headers })).text()
  }

  it('defaults to one trusted hop', async () => {
    delete process.env.TRUSTED_PROXY_HOPS
    expect(trustedProxyHops()).toBe(1)
    expect(await ipFor({ 'x-forwarded-for': '1.1.1.1, 203.0.113.7' })).toBe('203.0.113.7')
  })

  it('prefers a configured edge header', async () => {
    process.env.TRUSTED_CLIENT_IP_HEADER = 'cf-connecting-ip'
    expect(await ipFor({ 'cf-connecting-ip': '198.51.100.4', 'x-forwarded-for': '1.1.1.1' })).toBe('198.51.100.4')
  })

  it('falls back to unknown without any source', async () => {
    process.env.TRUSTED_PROXY_HOPS = '0'
    expect(await ipFor({ 'x-forwarded-for': '1.1.1.1' })).toBe('unknown')
  })
})

import { describe, it, expect, afterEach } from 'bun:test'
import { NextRequest } from 'next/server'
import { proxyCloud } from '../../../app/api/cloud/_proxy'

// The Cloud auth proxies must keep session tokens out of page JS: a token in
// the API response goes into the httpOnly cookie and is stripped from the body.

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

function stubApi(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = []
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init })
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  }) as unknown as typeof fetch
  return calls
}

function req(cookie?: string) {
  return new NextRequest('http://localhost:3000/api/cloud/auth/switch-school', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: `auth_token=${cookie}` }) },
    body: JSON.stringify({ tenantId: 't2' }),
  })
}

describe('proxyCloud', () => {
  it('moves the token into an httpOnly cookie and strips it from the body', async () => {
    const calls = stubApi(200, { message: 'ok', user: { id: 'u1' }, token: 'new.jwt.token' })
    const res = await proxyCloud(req('old.jwt.token'), '/auth/switch-school', { auth: true })

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.token).toBeUndefined()
    expect(body.user).toEqual({ id: 'u1' })

    const setCookie = res.headers.get('set-cookie') ?? ''
    expect(setCookie).toContain('auth_token=new.jwt.token')
    expect(setCookie.toLowerCase()).toContain('httponly')

    expect(calls[0]!.url).toEndWith('/cloud/auth/switch-school')
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer old.jwt.token')
  })

  it('rejects authenticated routes without a session cookie, without calling the API', async () => {
    const calls = stubApi(200, {})
    const res = await proxyCloud(req(), '/auth/switch-school', { auth: true })
    expect(res.status).toBe(401)
    expect(calls).toHaveLength(0)
  })

  it('passes API errors through and never sets a cookie on failure', async () => {
    stubApi(403, { error: 'Not a member of this school', token: 'should.not.leak' })
    const res = await proxyCloud(req('old.jwt.token'), '/auth/switch-school', { auth: true })
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body).toEqual({ error: 'Not a member of this school' })
    expect(res.headers.get('set-cookie')).toBeNull()
  })
})

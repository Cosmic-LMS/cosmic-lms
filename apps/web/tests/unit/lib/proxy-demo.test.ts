import { afterAll, beforeAll, describe, it, expect } from 'bun:test'
import { NextRequest } from 'next/server'
import { proxy } from '../../../proxy'

const visit = (path: string, cookie = 'cosmic_demo=student') =>
  proxy(new NextRequest(`https://app.example.com${path}`, { headers: { cookie } }))

describe('proxy for a demo guest', () => {
  const before = process.env.DEMO_ENABLED
  beforeAll(() => { process.env.DEMO_ENABLED = 'true' })
  afterAll(() => {
    if (before === undefined) delete process.env.DEMO_ENABLED
    else process.env.DEMO_ENABLED = before
  })

  it('ends the demo when the guest goes to register, keeping the query', () => {
    for (const path of ['/register?utm_source=chatgpt.com', '/register/school']) {
      const res = visit(path)
      expect(res.headers.get('location')).toBe(`https://app.example.com${path}`)
      expect(res.headers.get('set-cookie') || '').toMatch(/cosmic_demo=;[^,]*Max-Age=0/i)
      // The browser comes back without the cookie and gets the page
      expect(visit(path, 'NEXT_LOCALE=en').headers.get('location')).toBeNull()
    }
  })

  it('still sends a guest who lands on the login screen back into the tour', () => {
    expect(visit('/login').headers.get('location')).toBe('https://app.example.com/dashboard')
  })
})

import { describe, it, expect } from 'bun:test'
import { NextRequest } from 'next/server'
import { proxy } from '../../../proxy'

// The landing links into the app with ?lang=<what the visitor was reading>.

describe('proxy ?lang', () => {
  it('stores an explicit language and strips the parameter', () => {
    const res = proxy(new NextRequest('https://app.example.com/login?lang=en&returnUrl=%2Fdashboard', {
      headers: { 'accept-language': 'ru-RU,ru;q=0.9', cookie: 'NEXT_LOCALE=ru' },
    }))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://app.example.com/login?returnUrl=%2Fdashboard')
    expect(res.headers.get('set-cookie') || '').toContain('NEXT_LOCALE=en')
  })

  it('ignores unknown languages', () => {
    const res = proxy(new NextRequest('https://app.example.com/login?lang=xx', {
      headers: { 'accept-language': 'en' },
    }))
    expect(res.headers.get('location')).toBeNull()
  })

  it('leaves /demo to handle its own ?lang', () => {
    const res = proxy(new NextRequest('https://app.example.com/demo?lang=ru'))
    expect(res.headers.get('location')).toBeNull()
  })
})

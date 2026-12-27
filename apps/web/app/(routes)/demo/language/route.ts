/**
 * Flip the demo between languages and return to where the visitor was.
 *
 * A route handler rather than the app's own client-side switcher: the banner is
 * rendered on every demo screen including server components, and a link that
 * works without JavaScript keeps the tour honest about being the real product
 * rather than a special case.
 */
import { NextRequest, NextResponse } from 'next/server'
import { resolveLocale } from '@/constants/locales'
import { demoEnabled } from '@/app/demo/config'
import { publicUrl } from '@/app/demo/public-url'

export const dynamic = 'force-dynamic'

const LOCALE_COOKIE = 'NEXT_LOCALE'

export function GET(request: NextRequest) {
  if (!demoEnabled()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const current = resolveLocale(
    request.cookies.get(LOCALE_COOKIE)?.value,
    request.headers.get('accept-language')
  )
  const next = current === 'ru' ? 'en' : 'ru'

  // Back to the page the banner was on; the demo picker is the safe fallback
  // when a visitor opens this link directly.
  const referer = request.headers.get('referer')
  let target = '/demo'
  if (referer) {
    try {
      const url = new URL(referer)
      if (url.host === (request.headers.get('x-forwarded-host') ?? request.headers.get('host'))) {
        target = url.pathname + url.search
      }
    } catch {
      // Malformed referer — fall back to the picker
    }
  }

  const response = NextResponse.redirect(publicUrl(request, target))
  response.cookies.set(LOCALE_COOKIE, next, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })
  return response
}

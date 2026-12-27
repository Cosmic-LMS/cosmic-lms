/**
 * Entering the demo: hand out the cookie, then get out of the way.
 *
 * A route handler rather than a server action because the choice arrives as a
 * plain link — the picker has to work before any JavaScript loads, and a tour
 * that starts with a spinner has already lost half of what it was demonstrating.
 */
import { NextRequest, NextResponse } from 'next/server'
import { isLocale } from '@/constants/locales'
import { publicUrl } from '@/app/demo/public-url'
import {
  DEMO_COOKIE,
  DEMO_COOKIE_MAX_AGE,
  DEMO_ENTRY_PATH,
  demoEnabled,
  isDemoRole,
} from '@/app/demo/config'

export const dynamic = 'force-dynamic'

export function GET(request: NextRequest) {
  if (!demoEnabled()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const requested = request.nextUrl.searchParams.get('role')
  const role = isDemoRole(requested) ? requested : 'student'

  const response = NextResponse.redirect(publicUrl(request, DEMO_ENTRY_PATH[role]))

  // The picker passes on the language it was read in, so the tour continues in
  // the language of the landing page the visitor came from.
  const lang = request.nextUrl.searchParams.get('lang')
  if (isLocale(lang)) {
    response.cookies.set('NEXT_LOCALE', lang, { path: '/', maxAge: 60 * 60 * 24 * 365 })
  }

  response.cookies.set(DEMO_COOKIE, role, {
    // Read by the client on every render to decide whether to install the
    // fixture server, so it cannot be httpOnly.
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: DEMO_COOKIE_MAX_AGE,
  })
  return response
}

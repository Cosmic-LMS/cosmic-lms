/**
 * Leaving the demo.
 *
 * Clearing the cookie is the whole job: without it the visitor is an ordinary
 * signed-out person again, and the middleware sends them to the login screen
 * like anybody else.
 */
import { NextRequest, NextResponse } from 'next/server'
import { DEMO_COOKIE } from '@/app/demo/config'
import { publicUrl } from '@/app/demo/public-url'

export const dynamic = 'force-dynamic'

export function GET(request: NextRequest) {
  const landing = process.env.NEXT_PUBLIC_LANDING_URL
  const destination = landing ? new URL(landing) : publicUrl(request, '/login')

  const response = NextResponse.redirect(destination)
  response.cookies.set(DEMO_COOKIE, '', { path: '/', maxAge: 0 })
  return response
}

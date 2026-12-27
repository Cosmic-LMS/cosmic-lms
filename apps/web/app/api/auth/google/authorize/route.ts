import { NextRequest, NextResponse } from 'next/server'
import { env } from '../../../../../src/config/env'
import { sanitizeReturnUrl, OAUTH_RETURN_COOKIE } from '@/app/lib/return-url'

// Read back by the callback route; keep the name in sync there
const OAUTH_NONCE_COOKIE = 'oauth_nonce'
import { serverFetch } from '@/app/lib/server-fetch'

export async function GET(request: NextRequest) {
  try {
    const type = request.nextUrl.searchParams.get('type') || 'student'
    const returnUrl = sanitizeReturnUrl(request.nextUrl.searchParams.get('returnUrl'))

    const response = await serverFetch(`${env.API_URL_INTERNAL}/auth/google/authorize?type=${type}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Failed to get authorization URL' }))
      return NextResponse.json({ error: error.error }, { status: response.status })
    }

    // The nonce binds the OAuth state to this browser: cookie only, never to the page
    const { nonce, ...data } = await response.json()
    const jsonResponse = NextResponse.json(data)

    if (typeof nonce === 'string') {
      jsonResponse.cookies.set(OAUTH_NONCE_COOKIE, nonce, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        // `lax` so the cookie is still sent on the top-level redirect back from Google
        sameSite: 'lax',
        path: '/api/auth/google',
        maxAge: 60 * 10,
      })
    }

    if (returnUrl) {
      jsonResponse.cookies.set(OAUTH_RETURN_COOKIE, returnUrl, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        // `lax` so the cookie is still sent on the top-level redirect back from Google
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 10,
      })
    }

    return jsonResponse
  } catch (error) {
    console.error('Google authorize proxy error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

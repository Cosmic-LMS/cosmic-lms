import { NextRequest, NextResponse } from 'next/server'
import { env } from '../../../../../src/config/env'
import { setAuthCookie } from '../../_shared'
import { sanitizeReturnUrl, withReturnUrl, OAUTH_RETURN_COOKIE } from '@/app/lib/return-url'
import { serverFetch } from '@/app/lib/server-fetch'
import { clientIpHeaders } from '@/app/lib/client-ip'

// Set by the authorize route; keep the name in sync there
const OAUTH_NONCE_COOKIE = 'oauth_nonce'

function getBaseUrl(request: NextRequest): string {
  const proto = request.headers.get('x-forwarded-proto') || 'http'
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || 'localhost:3000'
  return `${proto}://${host}`
}

export async function GET(request: NextRequest) {
  const baseUrl = getBaseUrl(request)
  // Stashed by the authorize route before we sent the user to Google
  const returnUrl = sanitizeReturnUrl(request.cookies.get(OAUTH_RETURN_COOKIE)?.value)

  /** Back to login on failure, keeping the destination so a retry still lands right. */
  const loginRedirect = (errorCode: string) => {
    const response = NextResponse.redirect(
      new URL(withReturnUrl(`/login?error=${errorCode}`, returnUrl), baseUrl)
    )
    response.cookies.delete(OAUTH_RETURN_COOKIE)
    response.cookies.set(OAUTH_NONCE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 })
    return response
  }

  try {
    const code = request.nextUrl.searchParams.get('code')
    const state = request.nextUrl.searchParams.get('state')
    // Set by the authorize route in the browser that started the flow
    const nonce = request.cookies.get(OAUTH_NONCE_COOKIE)?.value

    if (!code || !state || !nonce) {
      return loginRedirect('oauth_failed')
    }

    // Exchange code via API
    const response = await serverFetch(`${env.API_URL_INTERNAL}/auth/google/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...clientIpHeaders(request.headers) },
      body: JSON.stringify({ code, state, nonce }),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'oauth_failed' }))
      const errorCode = errorData.error || 'oauth_failed'
      console.error('Google OAuth callback failed:', errorCode, errorData.message)
      return loginRedirect(errorCode)
    }

    const data = await response.json()

    // Set cookie and redirect to the originally requested page (or the dashboard)
    const redirectResponse = NextResponse.redirect(new URL(returnUrl || '/dashboard', baseUrl))
    if (data.token) {
      setAuthCookie(redirectResponse, data.token)
    }
    redirectResponse.cookies.delete(OAUTH_RETURN_COOKIE)
    redirectResponse.cookies.set(OAUTH_NONCE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 })

    return redirectResponse
  } catch (error) {
    console.error('Google callback proxy error:', error)
    return loginRedirect('oauth_failed')
  }
}

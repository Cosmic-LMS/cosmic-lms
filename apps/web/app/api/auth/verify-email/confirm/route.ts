import { NextRequest, NextResponse } from 'next/server'
import { env } from '../../../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'
import { clientIpHeaders } from '@/app/lib/client-ip'
import { AUTH_COOKIE_NAME, authCookieOptions } from '@/app/lib/auth-cookie'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    const response = await serverFetch(`${env.API_URL_INTERNAL}/auth/verify-email/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept-Language': request.headers.get('Accept-Language') || 'en',
        ...clientIpHeaders(request.headers),
      },
      body: JSON.stringify(body),
    })

    const data = await response.json()

    if (!response.ok) {
      return NextResponse.json(data, { status: response.status })
    }

    // Create response with user data
    const res = NextResponse.json({
      message: data.message,
      userType: data.userType,
      user: data.user,
    })

    // Set auth cookie for auto-login if token is present
    if (data.token) {
      res.cookies.set(AUTH_COOKIE_NAME, data.token, authCookieOptions())
    }

    return res
  } catch {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

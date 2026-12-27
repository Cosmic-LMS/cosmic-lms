import { NextResponse } from 'next/server'
import { env } from '../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'
import { AUTH_COOKIE_NAME, authCookieOptions } from '@/app/lib/auth-cookie'

async function handleAuthRequest(
  endpoint: string,
  body: Record<string, unknown>,
  headers?: Record<string, string>
) {
  const response = await serverFetch(`${env.API_URL_INTERNAL}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    credentials: 'include',
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }))
    return {
      error: error.error || 'Request failed',
      userType: error.userType,
      status: response.status,
    }
  }

  const data = await response.json()
  return { data, status: response.status }
}

export function setAuthCookie(response: NextResponse, token: string) {
  response.cookies.set(AUTH_COOKIE_NAME, token, authCookieOptions())
}

function createAuthResponse(data: { message: string; user?: unknown; token?: string; requiresVerification?: boolean; email?: string }, token?: string) {
  // If email verification is required, return without setting cookie
  if (data.requiresVerification) {
    return NextResponse.json({
      message: data.message,
      requiresVerification: true,
      email: data.email,
    })
  }

  const response = NextResponse.json({
    message: data.message,
    user: data.user,
  })

  if (token) {
    setAuthCookie(response, token)
  }

  return response
}

function validateRequestBody(body: Record<string, unknown>) {
  const { email, password } = body
  if (!email || !password) {
    return {
      error: NextResponse.json(
        { error: 'Email and password are required' },
        { status: 400 }
      ),
      valid: false,
    }
  }
  return { valid: true }
}

export async function handleAuthRoute(
  endpoint: string,
  body: Record<string, unknown>,
  headers?: Record<string, string>
) {
  const validation = validateRequestBody(body)
  if (!validation.valid) {
    return validation.error!
  }

  const result = await handleAuthRequest(endpoint, body, headers)

  if (result.error) {
    return NextResponse.json(
      { error: result.error, userType: result.userType },
      { status: result.status }
    )
  }

  return createAuthResponse(result.data, result.data.token ?? undefined)
}

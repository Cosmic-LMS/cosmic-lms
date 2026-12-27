import { NextRequest, NextResponse } from 'next/server'
import { setAuthCookie } from '../_shared'
import { serverFetch } from '@/app/lib/server-fetch'

export const dynamic = 'force-dynamic'

// Sliding session: once the token is older than this, swap it for a fresh one
// (re-issued for another full lifetime) while serving /me. An active user
// therefore never hits the hard JWT expiry mid-session.
const REFRESH_TOKEN_AFTER_MS = 24 * 60 * 60 * 1000

function tokenIssuedAtMs(token: string): number | null {
  try {
    const payloadPart = token.split('.')[1]
    if (!payloadPart) return null
    const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString())
    return typeof payload.iat === 'number' ? payload.iat * 1000 : null
  } catch {
    return null
  }
}

async function refreshAuthCookie(apiUrl: string, token: string, res: NextResponse) {
  const issuedAt = tokenIssuedAtMs(token)
  if (issuedAt === null || Date.now() - issuedAt < REFRESH_TOKEN_AFTER_MS) {
    return
  }

  try {
    const response = await serverFetch(`${apiUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` },
      cache: 'no-store',
    })
    if (!response.ok) return

    const data = await response.json()
    if (data.token) {
      setAuthCookie(res, data.token)
    }
  } catch {
    // Refresh is best-effort: keep the current cookie on any failure
  }
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get('auth_token')?.value

  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const apiUrl = process.env.API_URL_INTERNAL || process.env.NEXT_PUBLIC_API_URL
  if (!apiUrl) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }

  try {
    const response = await serverFetch(`${apiUrl}/auth/me`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      cache: 'no-store',
    })

    if (!response.ok) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const data = await response.json()
    const res = NextResponse.json(data)
    res.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate')
    await refreshAuthCookie(apiUrl, token, res)
    return res
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

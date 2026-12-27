import { NextRequest, NextResponse } from 'next/server'
import { env } from '../../../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'
import { clientIpHeaders } from '@/app/lib/client-ip'
import { csrfRejection } from '@/app/lib/csrf'
import { setAuthCookie } from '../../_shared'

// A password change revokes every token issued before it (API checks the JWT
// iat against passwordChangedAt). The API answers with a fresh token for this
// session; storing it here keeps the user signed in on this device while all
// other sessions are logged out. The token itself never reaches page JS.
export async function POST(request: NextRequest) {
  const forged = csrfRejection(request)
  if (forged) return forged

  const token = request.cookies.get('auth_token')?.value
  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.text()
    const response = await serverFetch(`${env.API_URL_INTERNAL}/auth/password/change`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Accept-Language': request.headers.get('Accept-Language') || 'en',
        ...clientIpHeaders(request.headers),
      },
      body,
    })

    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      return NextResponse.json(data, { status: response.status })
    }

    const { token: newToken, ...rest } = data as { token?: string }
    const res = NextResponse.json(rest)
    res.headers.set('Cache-Control', 'private, no-store')
    if (newToken) {
      setAuthCookie(res, newToken)
    }
    return res
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

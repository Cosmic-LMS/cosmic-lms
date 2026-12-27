import { NextRequest, NextResponse } from 'next/server'
import { handleAuthRoute } from '../_shared'
import { clientIpHeaders } from '@/app/lib/client-ip'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { type } = body

    const endpoint = type === 'staff' ? '/auth/staff/register' : '/auth/student/register'

    // Forward Accept-Language header for email localization
    const acceptLanguage = request.headers.get('Accept-Language')
    const headers: Record<string, string> = { ...clientIpHeaders(request.headers) }
    if (acceptLanguage) {
      headers['Accept-Language'] = acceptLanguage
    }

    return await handleAuthRoute(endpoint, body, headers)
  } catch {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}


import { NextRequest, NextResponse } from 'next/server'
import { handleAuthRoute } from '../_shared'
import { clientIpHeaders } from '@/app/lib/client-ip'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const acceptLanguage = request.headers.get('Accept-Language')
    const headers: Record<string, string> = { ...clientIpHeaders(request.headers) }
    if (acceptLanguage) {
      headers['Accept-Language'] = acceptLanguage
    }
    return await handleAuthRoute('/auth/login', body, headers)
  } catch {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}


import { NextRequest, NextResponse } from 'next/server'
import { env } from '../../../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'
import { clientIpHeaders } from '@/app/lib/client-ip'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    const response = await serverFetch(`${env.API_URL_INTERNAL}/auth/verify-email/resend`, {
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

    return NextResponse.json(data)
  } catch {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

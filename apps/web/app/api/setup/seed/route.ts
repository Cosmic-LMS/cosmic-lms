import { NextRequest, NextResponse } from 'next/server'
import { env } from '../../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'

export async function POST(request: NextRequest) {
  try {
    // Get body from request if present
    let body: string | undefined
    try {
      const json = await request.json()
      body = JSON.stringify(json)
    } catch {
      // No body or invalid JSON - that's OK
    }

    const response = await serverFetch(`${env.API_URL_INTERNAL}/setup/seed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body,
    })

    const data = await response.json()

    if (!response.ok) {
      return NextResponse.json(data, { status: response.status })
    }

    return NextResponse.json(data)
  } catch {
    return NextResponse.json(
      { error: 'Cannot connect to API server' },
      { status: 500 }
    )
  }
}

import { NextResponse } from 'next/server'
import { env } from '../../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'

export async function GET() {
  try {
    const response = await serverFetch(`${env.API_URL_INTERNAL}/setup/status`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      return NextResponse.json(
        { status: 'no_connection', message: 'Failed to fetch setup status' },
        { status: response.status }
      )
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json(
      { status: 'no_connection', message: 'Cannot connect to API server' },
      { status: 500 }
    )
  }
}

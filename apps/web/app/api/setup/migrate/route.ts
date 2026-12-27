import { NextResponse } from 'next/server'
import { env } from '../../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'

export async function POST() {
  try {
    const response = await serverFetch(`${env.API_URL_INTERNAL}/setup/migrate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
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

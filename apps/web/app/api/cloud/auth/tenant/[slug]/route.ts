import { NextRequest, NextResponse } from 'next/server'
import { env } from '../../../../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params

    const response = await serverFetch(`${env.API_URL_INTERNAL}/cloud/auth/tenant/${encodeURIComponent(slug)}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    const data = await response.json().catch(() => ({ exists: false }))

    return NextResponse.json(data)
  } catch (error) {
    console.error('Tenant verification proxy error:', error)
    return NextResponse.json({ exists: false })
  }
}

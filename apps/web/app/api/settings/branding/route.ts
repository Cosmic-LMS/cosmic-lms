import { NextRequest, NextResponse } from 'next/server'
import { csrfRejection } from '@/app/lib/csrf'
import { revalidateTag } from 'next/cache'
import { BRANDING_CACHE_TAG } from '@/app/lib/branding.server'
import { serverFetch } from '@/app/lib/server-fetch'

const API_URL = process.env.API_URL_INTERNAL || process.env.NEXT_PUBLIC_API_URL

export async function GET(request: NextRequest) {
  const token = request.cookies.get('auth_token')?.value

  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!API_URL) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }

  try {
    const response = await serverFetch(`${API_URL}/settings/branding`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Request failed' }))
      return NextResponse.json(
        { error: error.error || 'Failed to fetch branding' },
        { status: response.status }
      )
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const forged = csrfRejection(request)
  if (forged) return forged

  const token = request.cookies.get('auth_token')?.value

  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!API_URL) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }

  try {
    const body = await request.json()

    const response = await serverFetch(`${API_URL}/settings/branding`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Request failed' }))
      return NextResponse.json(
        { error: error.error || 'Failed to update branding' },
        { status: response.status }
      )
    }

    const data = await response.json()

    // Invalidate the server-side branding cache so new page loads get fresh data immediately
    revalidateTag(BRANDING_CACHE_TAG, 'max')

    return NextResponse.json(data)
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

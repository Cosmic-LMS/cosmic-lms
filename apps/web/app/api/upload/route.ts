import { NextRequest, NextResponse } from 'next/server'
import { env } from '../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'
import { csrfRejection } from '@/app/lib/csrf'

export async function POST(request: NextRequest) {
  const forged = csrfRejection(request)
  if (forged) return forged

  const token = request.cookies.get('auth_token')?.value

  if (!token) {
    return NextResponse.json(
      { error: 'Not authenticated' },
      { status: 401 }
    )
  }

  try {
    // Get form data from request
    const formData = await request.formData()

    // Forward to backend API
    const response = await serverFetch(`${env.API_URL_INTERNAL}/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    })

    const data = await response.json()
    return NextResponse.json(data, { status: response.status })
  } catch (error) {
    console.error('Upload proxy error:', error)
    return NextResponse.json(
      { error: 'Upload failed' },
      { status: 500 }
    )
  }
}

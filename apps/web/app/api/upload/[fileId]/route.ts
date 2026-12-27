import { NextRequest, NextResponse } from 'next/server'
import { csrfRejection } from '@/app/lib/csrf'
import { env } from '../../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> }
) {
  const forged = csrfRejection(request)
  if (forged) return forged

  const { fileId } = await params
  const token = request.cookies.get('auth_token')?.value

  if (!token) {
    return NextResponse.json(
      { error: 'Not authenticated' },
      { status: 401 }
    )
  }

  try {
    const response = await serverFetch(`${env.API_URL_INTERNAL}/upload/${fileId}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Delete failed' }))
      return NextResponse.json(error, { status: response.status })
    }

    return NextResponse.json({ message: 'File deleted successfully' })
  } catch (error) {
    console.error('Delete proxy error:', error)
    return NextResponse.json(
      { error: 'Delete failed' },
      { status: 500 }
    )
  }
}

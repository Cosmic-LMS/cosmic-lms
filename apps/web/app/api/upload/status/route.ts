import { NextRequest, NextResponse } from 'next/server'
import { env } from '../../../../src/config/env'
import { serverFetch } from '@/app/lib/server-fetch'

export async function GET(request: NextRequest) {
  const token = request.cookies.get('auth_token')?.value

  if (!token) {
    return NextResponse.json(
      {
        configured: false,
        diagnostics: {
          isCloudEdition: false,
          cloudModuleLoaded: false,
          storageProviderInitialized: false,
          issues: ['Not authenticated - please log in']
        }
      },
      { status: 200 }
    )
  }

  try {
    const response = await serverFetch(`${env.API_URL_INTERNAL}/upload/status`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      credentials: 'include',
    })

    const data = await response.json()
    return NextResponse.json(data, { status: response.status })
  } catch (error) {
    console.error('Failed to check upload status:', error)
    return NextResponse.json(
      {
        configured: false,
        diagnostics: {
          isCloudEdition: false,
          cloudModuleLoaded: false,
          storageProviderInitialized: false,
          issues: ['Failed to connect to API server']
        }
      },
      { status: 500 }
    )
  }
}

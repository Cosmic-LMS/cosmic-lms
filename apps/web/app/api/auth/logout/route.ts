import { NextResponse } from 'next/server'
import { AUTH_COOKIE_NAME, authCookieOptions } from '@/app/lib/auth-cookie'

export async function POST() {
  const response = NextResponse.json({ message: 'Logged out successfully' })
  response.cookies.set(AUTH_COOKIE_NAME, '', authCookieOptions(0))
  return response
}

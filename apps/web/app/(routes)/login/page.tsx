import { headers } from 'next/headers'
import geoip from 'geoip-lite'
import LoginForm from './LoginForm'

// Google sign-in is hidden for visitors from these countries. Cosmetic only —
// the API endpoint stays open, so a VPN (or a direct API call) still works.
const GOOGLE_OAUTH_HIDDEN_COUNTRIES = ['RU']

/**
 * Client IP as seen by the reverse proxy (the proxy sets x-forwarded-for,
 * appending on each hop — the original client is the first entry).
 */
function getClientIp(h: Headers): string | null {
  const forwarded = h.get('x-forwarded-for')?.split(',')[0]?.trim()
  const ip = forwarded || h.get('x-real-ip')?.trim() || null
  if (!ip) return null
  // Strip IPv4-mapped IPv6 prefix (::ffff:1.2.3.4) that geoip-lite can't parse
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip
}

export default async function LoginPage() {
  // RU region: Google sign-in is never offered, whatever the visitor's IP. The
  // API answers 404 on /auth/google/* there as well (cloud region gates).
  if (process.env.NEXT_PUBLIC_REGION === 'ru') {
    return <LoginForm hideGoogleOauth />
  }

  const ip = getClientIp(await headers())
  // No IP (local dev, direct access) or unknown range → fail open, show the button
  const country = ip ? geoip.lookup(ip)?.country : null
  const hideGoogleOauth = !!country && GOOGLE_OAUTH_HIDDEN_COUNTRIES.includes(country)

  return <LoginForm hideGoogleOauth={hideGoogleOauth} />
}

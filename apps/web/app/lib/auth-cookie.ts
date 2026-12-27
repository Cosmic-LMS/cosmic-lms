/**
 * Options for the `auth_token` cookie — one place for every route that sets
 * or clears it (login/register, refresh, verify-email, logout, proxy.ts).
 *
 * httpOnly is ALWAYS on. Page JS never needs the token: browser requests go
 * through same-origin routes (/api/proxy, /api/auth/*) that read the cookie
 * server-side, and cross-subdomain setups (COOKIE_DOMAIN) send it to the API
 * automatically. It used to be readable from JS in host-only mode, which
 * turned any stored XSS into theft of a 7-day session token.
 */
export const AUTH_COOKIE_NAME = 'auth_token'
export const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 7

export function authCookieOptions(maxAge: number = AUTH_COOKIE_MAX_AGE) {
  // For custom domains like *.cosmic-lms.app, set COOKIE_DOMAIN=.cosmic-lms.app
  const cookieDomain = process.env.COOKIE_DOMAIN || undefined
  return {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE
      ? process.env.COOKIE_SECURE === 'true'
      : process.env.NODE_ENV === 'production',
    // 'none' for cross-subdomain API calls (app.example.com → api.example.com);
    // 'lax' for same-origin setups (no COOKIE_DOMAIN)
    sameSite: (cookieDomain ? 'none' : 'lax') as 'none' | 'lax',
    maxAge,
    path: '/',
    ...(cookieDomain && { domain: cookieDomain }),
  }
}

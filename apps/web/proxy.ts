import { NextRequest, NextResponse } from 'next/server'
import { isLocale, resolveLocale } from './constants/locales'
import { sanitizeReturnUrl } from './app/lib/return-url'
import { DEMO_COOKIE, parseDemoCookie } from './app/demo/config'
import { AUTH_COOKIE_NAME, authCookieOptions } from './app/lib/auth-cookie'

const LOCALE_COOKIE = 'NEXT_LOCALE'
// Prefix match — every authenticated area of the app. `/certificates` is absent
// on purpose: `/certificates/[code]` is a public verification page.
const PROTECTED_PATHS = [
  '/dashboard',
  '/library',
  '/profile',
  '/admin',
  '/settings',
  '/course',
  '/courses',
  '/lesson',
  '/homework',
  '/review',
  '/students',
  '/analytics',
  '/editor',
  '/career',
  '/profession',
]
const AUTH_PATHS = ['/', '/login', '/register']
const SETUP_PATH = '/setup'

// Next 16 runs `proxy` on the Node.js runtime. The old `middleware` file ran in
// the edge sandbox, which evaluates a fresh vm script on every request — under
// Bun each of those stays pinned for good, so the frontend leaked per request.
export function proxy(request: NextRequest) {
  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value
  const acceptLanguage = request.headers.get('accept-language')
  const authToken = request.cookies.get('auth_token')?.value
  const pathname = request.nextUrl.pathname
  // A demo guest walks the product's own routes. The cookie only gets them past
  // this gate — it carries no token and unlocks no data: every screen behind it
  // is answered by fixtures in the browser, and anything that escapes that
  // intercept reaches the real API unauthenticated and is refused there.
  const demoRole = parseDemoCookie(request.cookies.get(DEMO_COOKIE)?.value)

  // An explicit ?lang= (the landing passes the language the visitor was
  // reading) wins over cookie and browser: store it and drop the parameter.
  // /demo reads ?lang itself, so it is left alone.
  const langParam = request.nextUrl.searchParams.get('lang')
  if (isLocale(langParam) && !pathname.startsWith('/demo')) {
    const clean = request.nextUrl.clone()
    clean.searchParams.delete('lang')
    const response = NextResponse.redirect(clean)
    response.cookies.set(LOCALE_COOKIE, langParam, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    })
    return response
  }

  const detectedLocale = resolveLocale(cookieLocale, acceptLanguage)

  const applyLocaleCookie = (response: NextResponse) => {
    if (cookieLocale !== detectedLocale) {
      response.cookies.set(LOCALE_COOKIE, detectedLocale, {
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
      })
    }
    return response
  }

  // Setup page should be accessible without auth, but redirect if already authenticated
  // and system is ready (handled on client side via status check)
  const isSetupPath = pathname.startsWith(SETUP_PATH)
  if (isSetupPath) {
    // Allow access to setup page - authentication status checked on the page itself
    return applyLocaleCookie(NextResponse.next())
  }

  const requiresAuthRedirect = PROTECTED_PATHS.some((path) =>
    pathname.startsWith(path)
  )

  if (requiresAuthRedirect && !authToken && !demoRole) {
    const loginUrl = new URL('/login', request.url)
    const returnUrl = sanitizeReturnUrl(pathname + request.nextUrl.search)
    if (returnUrl) {
      loginUrl.searchParams.set('returnUrl', returnUrl)
    }
    return applyLocaleCookie(NextResponse.redirect(loginUrl))
  }

  if (demoRole && (pathname === '/register' || pathname.startsWith('/register/'))) {
    // Signing up is how a guest leaves the tour. The cookie has to go first:
    // while it is set, the page would talk to fixtures instead of the API. Hence
    // a redirect to the same address rather than letting this request through.
    const response = NextResponse.redirect(request.nextUrl.clone())
    response.cookies.set(DEMO_COOKIE, '', { path: '/', maxAge: 0 })
    return applyLocaleCookie(response)
  }

  const isAuthPath = AUTH_PATHS.includes(pathname)
  if (isAuthPath && !authToken && demoRole) {
    // The demo has no login screen to offer; send a guest who lands on one back
    // into the tour rather than into a form that cannot work for them.
    return applyLocaleCookie(NextResponse.redirect(new URL('/dashboard', request.url)))
  }
  if (isAuthPath && authToken) {
    // If the client explicitly signaled an auth error (token rejected by API),
    // clear the stale cookie and let the login page load to prevent a redirect loop.
    if (request.nextUrl.searchParams.has('auth_error')) {
      const response = NextResponse.next()
      response.cookies.set(AUTH_COOKIE_NAME, '', authCookieOptions(0))
      return applyLocaleCookie(response)
    }
    // Already signed in but still holding a returnUrl (e.g. the login page was
    // reopened in a second tab) — honour the original destination.
    const returnUrl = sanitizeReturnUrl(request.nextUrl.searchParams.get('returnUrl'))
    return applyLocaleCookie(
      NextResponse.redirect(new URL(returnUrl || '/dashboard', request.url))
    )
  }

  return applyLocaleCookie(NextResponse.next())
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
}

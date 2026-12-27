/**
 * Demo mode: what turns it on, and where that switch is allowed to be read.
 *
 * The demo runs on the product's own routes — /dashboard, /lesson/12, /editor —
 * rather than on a parallel set under /demo. A separate route tree would mean
 * rewriting every link the app already has: the sidebar, the jumps between
 * lessons, every router.push inside the editor. That war is never won, and the
 * first link that gets missed drops a guest into a login screen.
 *
 * So the switch is a cookie, and it does exactly two things: it lets the
 * middleware wave a visitor past the protected paths, and it tells the client
 * to install the fixture server. It grants no data by itself — everything a
 * demo visitor sees is answered locally, and a page that somehow escapes the
 * intercept reaches the real API without a token and is refused there.
 */

/**
 * Whether this deployment offers a demo at all.
 *
 * Off unless asked for, because the demo ships in the core and therefore lands
 * in every build — the cloud, a self-hosted community install, and a school's
 * own production. A working school has no use for a stranger's invented course
 * sitting on a public route of its platform; only the marketing deployment
 * does.
 *
 * Deliberately not a `NEXT_PUBLIC_` variable: those are inlined when the image
 * is built, and the cloud runs a prebuilt image, so a public flag could only be
 * changed by rebuilding. Read on the server — the middleware, the entry route
 * and the layout — and the answer reaches the browser as the demo role prop,
 * which is the only thing the client needs to know.
 */
export function demoEnabled(): boolean {
  return process.env.DEMO_ENABLED === 'true'
}

/** Readable from JS on purpose: the client has to know to install the intercept. */
export const DEMO_COOKIE = 'cosmic_demo'

/** A demo tour is a sitting, not a subscription. */
export const DEMO_COOKIE_MAX_AGE = 60 * 60 * 4

/** Which seat the visitor is sitting in. The product looks different from each. */
export type DemoRole = 'student' | 'teacher' | 'admin'

export const DEMO_ROLES: readonly DemoRole[] = ['student', 'teacher', 'admin']

export function isDemoRole(value: unknown): value is DemoRole {
  return typeof value === 'string' && (DEMO_ROLES as readonly string[]).includes(value)
}

/**
 * The cookie holds the role, so one read answers both "is this a demo" and
 * "whose" — and answers "no" everywhere the demo is switched off, so a cookie
 * carried over from another deployment cannot open anything here.
 */
export function parseDemoCookie(value: string | undefined): DemoRole | null {
  if (!demoEnabled() || !value) return null
  return isDemoRole(value) ? value : null
}

/** Where a guest lands after picking a seat. */
export const DEMO_ENTRY_PATH: Record<DemoRole, string> = {
  student: '/dashboard',
  teacher: '/review',
  admin: '/analytics',
}

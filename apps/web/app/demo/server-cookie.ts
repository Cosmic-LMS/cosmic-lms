/**
 * Reading the demo switch on the server.
 *
 * Kept apart from `config.ts` because it imports `next/headers`, which drags
 * anything that touches it into the server-only world — and `config.ts` is read
 * by the middleware and by client components alike.
 */
import { cookies } from 'next/headers'
import { DEMO_COOKIE, parseDemoCookie, type DemoRole } from './config'

export async function getDemoRole(): Promise<DemoRole | null> {
  const store = await cookies()
  return parseDemoCookie(store.get(DEMO_COOKIE)?.value)
}

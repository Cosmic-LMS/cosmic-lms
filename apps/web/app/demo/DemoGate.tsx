'use client'

/**
 * The one line of demo code that runs inside the product.
 *
 * It sits in `Providers`, above the auth context, and installs the intercept in
 * its render body rather than in an effect: effects run children-first, and the
 * auth context would have gone looking for a real session before any effect of
 * ours could fire. Rendering is the only moment early enough.
 *
 * The role arrives as a prop, read from the cookie on the server. Reading
 * `document.cookie` here instead would make the server and the client disagree
 * about whether the demo is on, and React would repaint the whole tree over the
 * disagreement.
 *
 * Outside the demo it renders nothing and installs nothing.
 */
import { useLocale } from 'next-intl'
import type { Locale } from '@/constants/locales'
import type { DemoRole } from './config'
import { installDemoServer } from './install'

export function DemoGate({ role }: { role: DemoRole | null }) {
  const locale = useLocale() as Locale

  if (role) installDemoServer(role, locale)

  return null
}

'use client'

/**
 * The "this is made up" strip, pinned to the top of every demo screen.
 *
 * Pinned for a reason rather than for looks: the tour runs on the product's own
 * pages, which scroll, and someone three screens into a stranger's course no
 * longer remembers how they got there. An interface that looks like a real
 * account and says nothing about it reads as a deception — and deceiving people
 * in order to demonstrate an honest product is a silly thing to do.
 */
import { useLocale } from 'next-intl'
import type { Locale } from '@/constants/locales'
import type { DemoRole } from './config'
import { demoStrings } from './strings'
import { ThemeToggle } from '@/app/components/ThemeToggle'

export function DemoBanner({ role }: { role: DemoRole | null }) {
  const locale = useLocale() as Locale

  if (!role) return null

  const s = demoStrings(locale)

  return (
    <div className="sticky top-0 z-[60] flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-amber-500/25 bg-amber-500/10 px-4 py-2 text-sm text-amber-200 backdrop-blur">
      <span className="flex items-center gap-2">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden="true" />
        {s.banner}
      </span>
      <span className="text-amber-200/60">{s.bannerRole[role]}</span>
      <span className="ml-auto flex items-center gap-4">
        <ThemeToggle variant="inline" />
        {/* Inside the tour the app's own switcher is not on screen, so the
            banner carries the way back to the other language. */}
        <a
          href="/demo/language"
          className="text-amber-200/70 transition hover:text-amber-100"
        >
          {locale === 'ru' ? 'EN' : 'RU'}
        </a>
        <a href="/demo" className="underline underline-offset-4 transition hover:text-amber-100">
          {s.switchRole}
        </a>
        <a href="/demo/exit" className="text-amber-200/70 transition hover:text-amber-100">
          {s.exit}
        </a>
      </span>
    </div>
  )
}

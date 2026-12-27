'use client'

import { useLocale } from 'next-intl'
import { useRouter } from 'next/navigation'
import { locales, type Locale } from '@/constants/locales'
import { ThemeToggle } from './ThemeToggle'

const LOCALE_COOKIE = 'NEXT_LOCALE'

export function LanguageSwitcher() {
  const locale = useLocale() as Locale
  const router = useRouter()

  const switchLocale = (newLocale: Locale) => {
    if (newLocale === locale) return

    document.cookie = `${LOCALE_COOKIE}=${newLocale}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`
    router.refresh()
  }

  const currentIndex = locales.indexOf(locale)
  const nextLocale: Locale = locales[(currentIndex + 1) % locales.length] || 'en'

  return (
    <div className="fixed top-4 right-4 z-50 flex items-center gap-2">
      <ThemeToggle />
      <button
        onClick={() => switchLocale(nextLocale)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 backdrop-blur-sm bg-white/5 border border-white/10 rounded-lg text-xs text-gray-400 hover:text-white hover:bg-white/8 hover:border-white/15 transition-all duration-200 font-medium"
        aria-label={`Switch to ${nextLocale.toUpperCase()}`}
        title={`Switch to ${nextLocale.toUpperCase()}`}
      >
        <svg 
          className="w-3.5 h-3.5" 
          fill="none" 
          stroke="currentColor" 
          viewBox="0 0 24 24"
        >
          <path 
            strokeLinecap="round" 
            strokeLinejoin="round" 
            strokeWidth={2} 
            d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" 
          />
        </svg>
        <span>{locale.toUpperCase()}</span>
      </button>
    </div>
  )
}


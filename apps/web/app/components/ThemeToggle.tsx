'use client'

import { useTranslations } from 'next-intl'
import { Moon, Sun, Monitor } from 'lucide-react'
import { useTheme } from '@/app/hooks/useTheme'
import type { ThemePreference } from '@/app/lib/theme'

const ORDER: ThemePreference[] = ['dark', 'light', 'system']
const ICONS = { dark: Moon, light: Sun, system: Monitor } as const
const LABEL_KEYS = {
  dark: 'themeDark',
  light: 'themeLight',
  system: 'themeSystem',
} as const

/**
 * One-button theme switch for places without the user menu (auth pages, the
 * demo). Cycles dark → light → auto; the icon shows the current choice.
 */
export function ThemeToggle({
  variant = 'pill',
}: {
  variant?: 'pill' | 'inline'
}) {
  const t = useTranslations('common')
  const { theme, changeTheme } = useTheme()
  const next = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length] ?? 'dark'
  const Icon = ICONS[theme]
  const label = `${t('theme')}: ${t(LABEL_KEYS[theme])}`

  const className =
    variant === 'pill'
      ? 'flex items-center px-2.5 py-1.5 backdrop-blur-sm bg-white/5 border border-white/10 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 hover:border-white/15 transition-all duration-200'
      : 'flex items-center text-amber-200/70 transition hover:text-amber-100'

  return (
    <button
      type="button"
      onClick={() => changeTheme(next)}
      className={className}
      aria-label={label}
      title={label}
    >
      <Icon className="w-3.5 h-3.5" />
    </button>
  )
}

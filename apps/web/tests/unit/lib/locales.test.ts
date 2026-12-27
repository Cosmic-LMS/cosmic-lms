import { describe, it, expect } from 'bun:test'
import { localeFromAcceptLanguage, resolveLocale } from '@/constants/locales'

describe('localeFromAcceptLanguage', () => {
  it('picks the first supported language, ignoring the region', () => {
    expect(localeFromAcceptLanguage('ru-RU,ru;q=0.9,en-US;q=0.8')).toBe('ru')
    expect(localeFromAcceptLanguage('en-GB,en;q=0.9')).toBe('en')
  })

  it('skips unsupported languages', () => {
    expect(localeFromAcceptLanguage('de-DE,de;q=0.9,ru;q=0.7')).toBe('ru')
  })

  it('returns null when nothing matches', () => {
    expect(localeFromAcceptLanguage('de-DE,fr;q=0.8')).toBeNull()
    expect(localeFromAcceptLanguage('')).toBeNull()
    expect(localeFromAcceptLanguage(null)).toBeNull()
  })
})

describe('resolveLocale', () => {
  it('prefers the cookie set by the language switcher', () => {
    expect(resolveLocale('en', 'ru-RU,ru;q=0.9')).toBe('en')
    expect(resolveLocale('ru', 'en-US,en;q=0.9')).toBe('ru')
  })

  it('falls back to Accept-Language on the first visit (no cookie yet)', () => {
    expect(resolveLocale(undefined, 'ru-RU,ru;q=0.9,en;q=0.8')).toBe('ru')
  })

  it('ignores an unsupported cookie value', () => {
    expect(resolveLocale('de', 'ru-RU,ru;q=0.9')).toBe('ru')
  })

  it('defaults to English when there is nothing to go on', () => {
    expect(resolveLocale(undefined, undefined)).toBe('en')
  })
})

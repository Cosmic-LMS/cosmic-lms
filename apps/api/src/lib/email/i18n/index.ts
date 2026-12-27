import { en } from './en'
import { ru } from './ru'

export type EmailLocale = 'en' | 'ru'
export type EmailTranslations = typeof en

const translations: Record<EmailLocale, EmailTranslations> = {
  en,
  ru,
}

export function getEmailTranslations(locale: EmailLocale = 'en'): EmailTranslations {
  return translations[locale] || translations.en
}

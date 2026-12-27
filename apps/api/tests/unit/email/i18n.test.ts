import { describe, it, expect } from 'bun:test'
import { getEmailTranslations, type EmailLocale } from '../../../src/lib/email/i18n'
import { en } from '../../../src/lib/email/i18n/en'
import { ru } from '../../../src/lib/email/i18n/ru'

describe('Email i18n', () => {
  describe('getEmailTranslations()', () => {
    it('should return English translations by default', () => {
      const t = getEmailTranslations()

      expect(t).toEqual(en)
    })

    it('should return English translations for "en" locale', () => {
      const t = getEmailTranslations('en')

      expect(t).toEqual(en)
    })

    it('should return Russian translations for "ru" locale', () => {
      const t = getEmailTranslations('ru')

      expect(t).toEqual(ru)
    })

    it('should fallback to English for unknown locale', () => {
      // @ts-expect-error - Testing invalid locale
      const t = getEmailTranslations('fr')

      expect(t).toEqual(en)
    })
  })

  describe('Translation completeness', () => {
    const getNestedValue = (obj: any, path: string): string | undefined => {
      return path.split('.').reduce((acc, key) => acc?.[key], obj)
    }

    const validateTranslationObject = (obj: any, locale: string) => {
      // Check top-level keys
      expect(obj).toHaveProperty('verification')
      expect(obj).toHaveProperty('passwordReset')
      expect(obj).toHaveProperty('enrollment')
      expect(obj).toHaveProperty('test')

      // Validate each section has required keys
      const sections = ['verification', 'passwordReset', 'enrollment', 'test']
      sections.forEach((section) => {
        const sectionData = obj[section]
        expect(sectionData).toBeDefined()
        expect(sectionData.subject).toBeDefined()
        expect(sectionData.title).toBeDefined()
        expect(typeof sectionData.subject).toBe('string')
        expect(typeof sectionData.title).toBe('string')
        expect(sectionData.subject.length).toBeGreaterThan(0)
        expect(sectionData.title.length).toBeGreaterThan(0)
      })
    }

    it('should have complete English translations', () => {
      validateTranslationObject(en, 'en')
    })

    it('should have complete Russian translations', () => {
      validateTranslationObject(ru, 'ru')
    })

    it('should have same structure in both locales', () => {
      const enStructure = JSON.stringify(Object.keys(en).sort())
      const ruStructure = JSON.stringify(Object.keys(ru).sort())
      expect(enStructure).toBe(ruStructure)

      // Check each section has same keys
      Object.keys(en).forEach((section) => {
        const enKeys = Object.keys((en as any)[section]).sort()
        const ruKeys = Object.keys((ru as any)[section]).sort()
        expect(enKeys).toEqual(ruKeys)
      })
    })
  })

  describe('Translation content quality', () => {
    it('should have subjects that are not too long', () => {
      expect(en.verification.subject.length).toBeLessThan(100)
      expect(en.passwordReset.subject.length).toBeLessThan(100)
      expect(en.enrollment.subject.length).toBeLessThan(100)
      expect(en.test.subject.length).toBeLessThan(100)

      expect(ru.verification.subject.length).toBeLessThan(100)
      expect(ru.passwordReset.subject.length).toBeLessThan(100)
      expect(ru.enrollment.subject.length).toBeLessThan(100)
      expect(ru.test.subject.length).toBeLessThan(100)
    })

    it('should have non-empty button texts', () => {
      expect(en.verification.button.length).toBeGreaterThan(0)
      expect(en.passwordReset.button.length).toBeGreaterThan(0)
      expect(en.enrollment.button.length).toBeGreaterThan(0)

      expect(ru.verification.button.length).toBeGreaterThan(0)
      expect(ru.passwordReset.button.length).toBeGreaterThan(0)
      expect(ru.enrollment.button.length).toBeGreaterThan(0)
    })
  })
})

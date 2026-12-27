import { describe, it, expect } from 'bun:test'
import {
  renderEmailVerification,
  renderPasswordReset,
  renderEnrollment,
  renderTestEmail,
} from '../../../src/lib/email/templates/render'
import { getEmailTranslations } from '../../../src/lib/email/i18n'

describe('Email Templates', () => {
  const TEST_SCHOOL_NAME = 'Test Academy'
  const enTranslations = getEmailTranslations('en')
  const ruTranslations = getEmailTranslations('ru')

  // Helper to check if HTML contains key structural elements
  const assertValidEmailStructure = (html: string) => {
    expect(html).toContain('<!DOCTYPE html')
    expect(html).toContain('<html')
    expect(html).toContain('</html>')
    expect(html).toContain('<body')
    expect(html).toContain('</body>')
  }

  // Helper to check if HTML contains translation key content
  const assertContainsTranslation = (html: string, translation: { title: string; button?: string }) => {
    expect(html).toContain(translation.title)
    if (translation.button) {
      expect(html).toContain(translation.button)
    }
  }

  describe('renderEmailVerification()', () => {
    it('should render verification email with all props', async () => {
      const html = await renderEmailVerification({
        verifyUrl: 'https://app.test.com/verify?token=abc',
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      expect(html).toBeString()
      expect(html).toContain('Test Academy')
      expect(html).toContain('https://app.test.com/verify?token=abc')
    })

    it('should include English translations', async () => {
      const html = await renderEmailVerification({
        verifyUrl: 'https://app.test.com/verify',
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      assertContainsTranslation(html, {
        title: enTranslations.verification.title,
        button: enTranslations.verification.button,
      })
      expect(html).toContain(enTranslations.verification.expiry)
    })

    it('should include Russian translations', async () => {
      const html = await renderEmailVerification({
        verifyUrl: 'https://app.test.com/verify',
        schoolName: TEST_SCHOOL_NAME,
        t: ruTranslations,
      })

      assertContainsTranslation(html, {
        title: ruTranslations.verification.title,
        button: ruTranslations.verification.button,
      })
      expect(html).toContain(ruTranslations.verification.expiry)
    })

    it('should render valid HTML structure', async () => {
      const html = await renderEmailVerification({
        verifyUrl: 'https://app.test.com/verify',
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      assertValidEmailStructure(html)
    })

    it('should include verification button/link', async () => {
      const html = await renderEmailVerification({
        verifyUrl: 'https://app.test.com/verify?token=xyz',
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      // Should contain the verification URL
      expect(html).toContain('verify?token=xyz')
    })
  })

  describe('renderPasswordReset()', () => {
    it('should render password reset email', async () => {
      const html = await renderPasswordReset({
        resetUrl: 'https://app.test.com/reset?token=xyz',
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      expect(html).toContain('Reset')
      expect(html).toContain('https://app.test.com/reset?token=xyz')
    })

    it('should include English translations', async () => {
      const html = await renderPasswordReset({
        resetUrl: 'https://app.test.com/reset',
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      assertContainsTranslation(html, {
        title: enTranslations.passwordReset.title,
        button: enTranslations.passwordReset.button,
      })
      expect(html).toContain(enTranslations.passwordReset.expiry)
    })

    it('should include Russian translations', async () => {
      const html = await renderPasswordReset({
        resetUrl: 'https://app.test.com/reset',
        schoolName: TEST_SCHOOL_NAME,
        t: ruTranslations,
      })

      assertContainsTranslation(html, {
        title: ruTranslations.passwordReset.title,
        button: ruTranslations.passwordReset.button,
      })
      expect(html).toContain(ruTranslations.passwordReset.expiry)
    })

    it('should render valid HTML structure', async () => {
      const html = await renderPasswordReset({
        resetUrl: 'https://app.test.com/reset',
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      assertValidEmailStructure(html)
    })
  })

  describe('renderEnrollment()', () => {
    it('should render enrollment email with course title', async () => {
      const html = await renderEnrollment({
        courseTitle: 'Advanced TypeScript',
        courseUrl: 'https://app.test.com/dashboard',
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      expect(html).toContain('Advanced TypeScript')
      expect(html).toContain('https://app.test.com/dashboard')
    })

    it('should include English translations', async () => {
      const html = await renderEnrollment({
        courseTitle: 'Test Course',
        courseUrl: 'https://app.test.com/dashboard',
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      assertContainsTranslation(html, {
        title: enTranslations.enrollment.title,
        button: enTranslations.enrollment.button,
      })
      expect(html).toContain(enTranslations.enrollment.message)
    })

    it('should include Russian translations', async () => {
      const html = await renderEnrollment({
        courseTitle: 'Test Course',
        courseUrl: 'https://app.test.com/dashboard',
        schoolName: TEST_SCHOOL_NAME,
        t: ruTranslations,
      })

      assertContainsTranslation(html, {
        title: ruTranslations.enrollment.title,
        button: ruTranslations.enrollment.button,
      })
      expect(html).toContain(ruTranslations.enrollment.message)
    })

    it('should render valid HTML structure', async () => {
      const html = await renderEnrollment({
        courseTitle: 'Test Course',
        courseUrl: 'https://app.test.com/dashboard',
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      assertValidEmailStructure(html)
    })

    it('should escape HTML in course title', async () => {
      const html = await renderEnrollment({
        courseTitle: '<script>alert("xss")</script>',
        courseUrl: 'https://app.test.com/dashboard',
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      // React Email should escape the HTML
      expect(html).not.toContain('<script>alert')
    })
  })

  describe('renderTestEmail()', () => {
    it('should render test email', async () => {
      const html = await renderTestEmail({
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      expect(html).toContain('Test')
    })

    it('should include English translations', async () => {
      const html = await renderTestEmail({
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      assertContainsTranslation(html, {
        title: enTranslations.test.title,
      })
      expect(html).toContain(enTranslations.test.message)
    })

    it('should include Russian translations', async () => {
      const html = await renderTestEmail({
        schoolName: TEST_SCHOOL_NAME,
        t: ruTranslations,
      })

      assertContainsTranslation(html, {
        title: ruTranslations.test.title,
      })
      expect(html).toContain(ruTranslations.test.message)
    })

    it('should render valid HTML structure', async () => {
      const html = await renderTestEmail({
        schoolName: TEST_SCHOOL_NAME,
        t: enTranslations,
      })

      assertValidEmailStructure(html)
    })
  })
})

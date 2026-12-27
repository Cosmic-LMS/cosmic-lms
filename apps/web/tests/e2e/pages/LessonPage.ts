// Lesson Page Object

import type { Page, Locator } from '@playwright/test'
import { BasePage } from './BasePage.js'

export class LessonPage extends BasePage {
  private lessonId: string

  constructor(page: Page, lessonId: string) {
    super(page)
    this.lessonId = lessonId
  }

  async goto(): Promise<void> {
    await this.page.goto(`/lesson/${this.lessonId}`)
  }

  async waitForLoad(): Promise<void> {
    // Wait for lesson content to load - look for lesson title h1 inside the content area
    // or check if redirected to login
    try {
      await this.page.waitForURL(/\/lesson\//, { timeout: 5000 })
      // Wait for either the lesson title or error message
      await this.page.waitForSelector('h1.text-2xl, h1.text-3xl, .text-red-400', { timeout: 10000 })
    } catch {
      // May have been redirected to login
      const url = this.page.url()
      if (url.includes('/login')) {
        throw new Error('Redirected to login - user may not have access')
      }
      throw new Error('Lesson page did not load')
    }
  }

  /**
   * Get lesson title
   */
  getLessonTitle(): Locator {
    return this.page.locator('h1').first()
  }

  /**
   * Get video player iframe
   */
  getVideoPlayer(): Locator {
    return this.page.locator('iframe')
  }

  /**
   * Get course structure sidebar (the one without vertical-menu testid)
   */
  getCourseStructure(): Locator {
    return this.page.locator('aside.w-full.lg\\:w-\\[360px\\]')
  }

  /**
   * Get progress bar
   */
  getProgressBar(): Locator {
    return this.page.locator('.bg-gradient-to-r.from-indigo-500')
  }

  /**
   * Get all test blocks
   */
  getTestBlocks(): Locator {
    return this.page.locator('[class*="bg-\\[\\#0d1117\\]"]')
  }

  /**
   * Get test question text
   */
  getTestQuestion(): Locator {
    return this.page.locator('h3.text-xl')
  }

  /**
   * Get test options (for multiple choice)
   */
  getTestOptions(): Locator {
    return this.page.locator('[class*="cursor-pointer"][class*="rounded-lg"]')
  }

  /**
   * Select a test option by text
   */
  async selectOption(optionText: string): Promise<void> {
    await this.page.locator(`text=${optionText}`).click()
  }

  /**
   * Get submit button for tests
   */
  getSubmitButton(): Locator {
    return this.page.locator('[data-testid="test-submit-button"]')
  }

  /**
   * Submit test answer
   */
  async submitAnswer(): Promise<void> {
    await this.getSubmitButton().click()
  }

  /**
   * Get retry button (shown after failed attempt)
   */
  getRetryButton(): Locator {
    return this.page.locator('[data-testid="test-retry-button"]')
  }

  /**
   * Get feedback message
   */
  getFeedbackMessage(): Locator {
    return this.page.locator('[class*="text-emerald"], [class*="text-red"]')
  }

  /**
   * Get complete lesson button
   */
  getCompleteLessonButton(): Locator {
    return this.page.locator('[data-testid="complete-lesson-button"]')
  }

  /**
   * Get next lesson button
   */
  getNextLessonButton(): Locator {
    return this.page.locator('[data-testid="next-lesson-button"]')
  }

  /**
   * Get "Lesson Completed" indicator
   */
  getLessonCompletedIndicator(): Locator {
    return this.page.locator('[data-testid="lesson-completed-indicator"]')
  }

  /**
   * Complete the lesson
   */
  async completeLesson(): Promise<void> {
    await this.getCompleteLessonButton().click()
  }

  /**
   * Navigate to next lesson
   */
  async goToNextLesson(): Promise<void> {
    await this.getNextLessonButton().click()
  }

  /**
   * Check if lesson is completed
   */
  async isLessonCompleted(): Promise<boolean> {
    const indicator = this.getLessonCompletedIndicator()
    return await indicator.isVisible().catch(() => false)
  }

  /**
   * Get interactive button blocks (content reveal buttons)
   */
  getButtonBlocks(): Locator {
    // Button blocks have specific styling and text patterns
    return this.page.locator('button').filter({ hasText: /Continue|Продолжить|Далее|next section|Show final/i })
  }

  /**
   * Get all visible content blocks
   */
  getVisibleContentBlocks(): Locator {
    return this.page.locator('.space-y-8 > div')
  }

  /**
   * Click continue/interactive button
   */
  async clickContinueButton(): Promise<void> {
    const button = this.getButtonBlocks().first()
    await button.waitFor({ state: 'visible', timeout: 5000 })
    await button.click()
  }

  /**
   * Click a button block by its text
   */
  async clickButtonByText(text: string): Promise<void> {
    const button = this.page.locator('button').filter({ hasText: text })
    await button.waitFor({ state: 'visible', timeout: 5000 })
    await button.click()
  }

  /**
   * Check if specific text content is visible
   */
  async isContentVisible(text: string): Promise<boolean> {
    const element = this.page.locator(`text=${text}`)
    return await element.isVisible().catch(() => false)
  }

  /**
   * Wait for new content to appear after button click
   */
  async waitForContentReveal(expectedText: string, timeout = 5000): Promise<void> {
    await this.page.locator(`text=${expectedText}`).waitFor({ state: 'visible', timeout })
  }

  /**
   * Check if complete lesson button is visible
   */
  async isCompleteLessonButtonVisible(): Promise<boolean> {
    return await this.getCompleteLessonButton().isVisible().catch(() => false)
  }

  /**
   * Check if next lesson button is visible
   */
  async isNextLessonButtonVisible(): Promise<boolean> {
    return await this.getNextLessonButton().isVisible().catch(() => false)
  }

  /**
   * Get current URL lesson ID
   */
  getCurrentLessonId(): string {
    const url = this.page.url()
    const match = url.match(/\/lesson\/(\d+)/)
    return match ? match[1]! : ''
  }

  /**
   * Get loading indicator
   */
  getLoadingIndicator(): Locator {
    return this.page.locator('.animate-spin')
  }

  /**
   * Get error message
   */
  getErrorMessage(): Locator {
    return this.page.locator('.text-red-400')
  }

  /**
   * Check if access is denied (403)
   */
  async isAccessDenied(): Promise<boolean> {
    const errorText = await this.getErrorMessage().textContent().catch(() => '')
    return errorText?.includes('403') || errorText?.includes('denied') || errorText?.includes('запрещен') || false
  }

  /**
   * Get section in course structure by name
   */
  getSectionByName(name: string): Locator {
    return this.page.locator(`text=${name}`)
  }

  /**
   * Get lesson link in course structure
   */
  getLessonLink(lessonTitle: string): Locator {
    return this.page.locator(`a:has-text("${lessonTitle}")`)
  }

  /**
   * Navigate to specific lesson via sidebar
   */
  async navigateToLesson(lessonTitle: string): Promise<void> {
    await this.getLessonLink(lessonTitle).click()
  }
}

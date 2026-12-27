// Base Page Object class

import type { Page, Locator } from '@playwright/test'

export abstract class BasePage {
  protected readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  /**
   * Navigate to this page
   */
  abstract goto(): Promise<void>

  /**
   * Wait for page to be loaded
   */
  abstract waitForLoad(): Promise<void>

  /**
   * Get page title
   */
  getTitle(): Locator {
    return this.page.locator('h2')
  }

  /**
   * Get language switcher button
   */
  getLanguageSwitcher(): Locator {
    return this.page.getByRole('button', { name: /switch to/i })
  }

  /**
   * Get home link (logo/app name)
   */
  getHomeLink(): Locator {
    return this.page.locator('h1').first()
  }

  /**
   * Navigate to home page
   * Returns Promise<void> to avoid circular dependency
   * Use HomePage class directly for type safety
   */
  async goToHome(): Promise<void> {
    await this.getHomeLink().click()
    await this.page.waitForURL('/')
  }

  /**
   * Get current URL
   */
  getUrl(): string {
    return this.page.url()
  }
}


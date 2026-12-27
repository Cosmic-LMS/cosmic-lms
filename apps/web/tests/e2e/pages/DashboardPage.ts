// Dashboard Page Object

import { BasePage } from './BasePage.js'

export class DashboardPage extends BasePage {
  async goto(): Promise<void> {
    await this.page.goto('/dashboard')
  }

  async waitForLoad(): Promise<void> {
    // If not authenticated, will redirect to login
    try {
      await this.page.waitForURL(/.*dashboard/, { timeout: 3000 })
    } catch {
      // Redirected to login - return login page instead
      await this.page.waitForURL(/.*login/)
      throw new Error('Not authenticated - redirected to login')
    }
  }

  /**
   * Check if user is authenticated (not redirected to login)
   */
  async isAuthenticated(): Promise<boolean> {
    const url = this.page.url()
    return !url.includes('/login')
  }

  async openUserMenu() {
    const trigger = this.page.getByTestId('user-menu-trigger')
    await trigger.click()
    await this.page.locator('[data-testid="user-menu-settings"]').waitFor({ state: 'visible' })
  }

  async clickSettings() {
    await this.page.getByTestId('user-menu-settings').click()
  }

  async clickLogout() {
    await this.page.getByTestId('user-menu-logout').click()
  }
}


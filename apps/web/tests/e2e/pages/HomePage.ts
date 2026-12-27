// Home Page Object

import { BasePage } from './BasePage.js'
import { AuthPage } from './AuthPage.js'

export class HomePage extends BasePage {
  async goto(): Promise<void> {
    await this.page.goto('/')
  }

  async waitForLoad(): Promise<void> {
    await this.page.waitForURL('/')
  }

  /**
   * Navigate to login page
   */
  async goToLogin(): Promise<AuthPage> {
    await this.page.goto('/login')
    return new AuthPage(this.page, 'login')
  }

  /**
   * Navigate to register page
   */
  async goToRegister(): Promise<AuthPage> {
    await this.page.goto('/register')
    return new AuthPage(this.page, 'register')
  }
}


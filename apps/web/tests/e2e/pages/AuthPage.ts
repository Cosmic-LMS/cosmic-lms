// Auth Page Object - handles both login and register pages

import { type Page, type Locator, expect } from '@playwright/test'
import { BasePage } from './BasePage.js'
import { DashboardPage } from './DashboardPage.js'

export type AuthPageType = 'login' | 'register'

export class AuthPage extends BasePage {
  // Common page elements
  private readonly emailInput: Locator
  private readonly passwordInput: Locator
  private readonly submitButton: Locator
  private readonly alternateLink: Locator // Link to switch between login/register
  private readonly staffToggle: Locator // Toggle for staff login
  
  // Register-specific elements (optional)
  private readonly firstNameInput?: Locator
  private readonly lastNameInput?: Locator
  
  private readonly pageType: AuthPageType

  constructor(page: Page, pageType?: AuthPageType) {
    super(page)
    
    // Determine page type from URL if not provided
    this.pageType = pageType || (page.url().includes('/register') ? 'register' : 'login')
    
    // Common elements
    this.emailInput = page.getByLabel(/email/i)
    this.passwordInput = page.getByLabel(/password/i)
    this.staffToggle = page.getByTestId('staff-login-toggle')
    
    // Submit button text differs based on page type
    if (this.pageType === 'register') {
      this.submitButton = page.locator('button[type="submit"]').filter({ hasText: /sign up|register|зарегистрироваться/i })
      this.alternateLink = page.getByRole('link', { name: /sign in|login|войти/i })
    } else {
      this.submitButton = page.locator('button[type="submit"]').filter({ hasText: /sign in|войти/i })
      this.alternateLink = page.getByRole('link', { name: /sign up|register/i })
    }
    
    // Register-specific fields
    if (this.pageType === 'register') {
      try {
        this.firstNameInput = page.getByLabel(/first.*name|имя/i).first()
        this.lastNameInput = page.getByLabel(/last.*name|фамилия/i).first()
      } catch {
        // Fields may not exist
      }
    }
  }

  async goto(): Promise<void> {
    await this.page.goto(this.pageType === 'register' ? '/register' : '/login')
  }

  async waitForLoad(): Promise<void> {
    const urlPattern = this.pageType === 'register' ? /.*register/ : /.*login/
    await this.page.waitForURL(urlPattern)
    await this.emailInput.waitFor({ state: 'visible' })
  }

  /**
   * Get current page type
   */
  getPageType(): AuthPageType {
    return this.pageType
  }

  /**
   * Check if this is login page
   */
  isLoginPage(): boolean {
    return this.pageType === 'login'
  }

  /**
   * Check if this is register page
   */
  isRegisterPage(): boolean {
    return this.pageType === 'register'
  }

  // Getters for elements
  getEmailInput(): Locator {
    return this.emailInput
  }

  getPasswordInput(): Locator {
    return this.passwordInput
  }

  getSubmitButton(): Locator {
    return this.submitButton
  }

  getAlternateLink(): Locator {
    return this.alternateLink
  }

  getFirstNameInput(): Locator | undefined {
    return this.firstNameInput
  }

  getLastNameInput(): Locator | undefined {
    return this.lastNameInput
  }

  // Actions
  /**
   * Fill form with credentials
   */
  async fillForm(
    email: string,
    password: string,
    options?: { firstName?: string; lastName?: string }
  ): Promise<void> {
    await this.emailInput.fill(email)
    await this.passwordInput.fill(password)
    
    // Fill optional fields for register page
    if (this.pageType === 'register' && options) {
      if (options.firstName && this.firstNameInput) {
        await this.firstNameInput.fill(options.firstName)
      }
      if (options.lastName && this.lastNameInput) {
        await this.lastNameInput.fill(options.lastName)
      }
    }
  }

  /**
   * Submit form
   */
  async submit(): Promise<void> {
    await this.submitButton.click()
  }

  /**
   * Perform login
   * Returns DashboardPage on success or AuthPage if failed
   */
  async login(email: string, password: string, type: 'staff' | 'student' = 'student'): Promise<DashboardPage | AuthPage> {
    if (this.pageType !== 'login') {
      throw new Error('Cannot perform login on register page. Use switchToLogin() first.')
    }
    
    // Wait for the staff toggle to be visible before attempting to switch
    await this.staffToggle.waitFor({ state: 'visible', timeout: 5000 })
    
    // Switch to correct login type if needed
    const currentState = await this.staffToggle.getAttribute('data-state')
    
    if (type === 'staff' && currentState !== 'staff') {
      // Currently on student login, need to switch to staff
      await this.staffToggle.click()
      // Wait for state attribute to update
      await expect(this.staffToggle).toHaveAttribute('data-state', 'staff', { timeout: 2000 })
      // Wait for React to re-render the form
      await this.page.waitForTimeout(300)
    } else if (type === 'student' && currentState !== 'student') {
      // Currently on staff login, need to switch to student
      await this.staffToggle.click()
      // Wait for state attribute to update
      await expect(this.staffToggle).toHaveAttribute('data-state', 'student', { timeout: 2000 })
      // Wait for React to re-render the form
      await this.page.waitForTimeout(300)
    }
    
    await this.fillForm(email, password)
    await this.submit()
    
    // Wait for navigation or stay on login page
    try {
      // Wait for URL to change away from login/register pages
      await this.page.waitForURL(
        (url) => !url.pathname.includes('/login') && !url.pathname.includes('/register'),
        { timeout: 5000 }
      )
      
      // Double-check we're not on auth pages before returning DashboardPage
      const currentUrl = this.page.url()
      if (currentUrl.includes('/login') || currentUrl.includes('/register')) {
        return new AuthPage(this.page, 'login')
      }
      
      return new DashboardPage(this.page)
    } catch {
      // Still on login page - login failed
      return new AuthPage(this.page, 'login')
    }
  }

  /**
   * Perform registration
   * Returns AuthPage (login) on success or AuthPage (register) if failed
   */
  async register(
    email: string,
    password: string,
    options?: { firstName?: string; lastName?: string }
  ): Promise<AuthPage> {
    if (this.pageType !== 'register') {
      throw new Error('Cannot perform registration on login page. Use switchToRegister() first.')
    }
    
    await this.fillForm(email, password, options)
    await this.submit()
    
    // Wait for navigation to login page or stay on register page
    try {
      await this.page.waitForURL(/.*login/, { timeout: 5000 })
      return new AuthPage(this.page, 'login')
    } catch {
      // Still on register page - registration failed
      return new AuthPage(this.page, 'register')
    }
  }

  /**
   * Switch to login page
   */
  async switchToLogin(): Promise<AuthPage> {
    if (this.pageType === 'login') {
      return this
    }
    
    await this.alternateLink.click()
    await this.page.waitForURL(/.*login/)
    return new AuthPage(this.page, 'login')
  }

  /**
   * Switch to register page
   */
  async switchToRegister(): Promise<AuthPage> {
    if (this.pageType === 'register') {
      return this
    }
    
    await this.alternateLink.click()
    await this.page.waitForURL(/.*register/)
    return new AuthPage(this.page, 'register')
  }

  /**
   * Check if form has required validation
   */
  async hasRequiredValidation(): Promise<boolean> {
    const emailRequired = await this.emailInput.getAttribute('required')
    const passwordRequired = await this.passwordInput.getAttribute('required')
    return emailRequired !== null && passwordRequired !== null
  }
}


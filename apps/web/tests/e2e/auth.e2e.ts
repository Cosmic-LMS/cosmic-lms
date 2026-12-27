import { test, expect } from '@playwright/test'
import { deleteTestUser, createRegisteredTestUser } from './helpers'
import { AuthPage, HomePage, DashboardPage } from './pages'
import { INVALID_EMAIL, INVALID_PASSWORD } from './helpers/test-data'

test.describe('Authentication Flow', () => {
  let authPage: AuthPage

  test.beforeEach(async ({ page }) => {
    authPage = new AuthPage(page, 'login')
    await authPage.goto()
    await authPage.waitForLoad()
  })

  test('should display login page', async ({ page }) => {
    // Check that login page is visible
    await expect(page).toHaveURL(/.*login/)
    expect(authPage.isLoginPage()).toBe(true)

    // Check for key elements
    await expect(authPage.getTitle()).toBeVisible()
    await expect(authPage.getEmailInput()).toBeVisible()
    await expect(authPage.getPasswordInput()).toBeVisible()
    await expect(authPage.getSubmitButton()).toBeVisible()
  })

  test('should navigate to register page', async ({ page }) => {
    const registerPage = await authPage.switchToRegister()
    await registerPage.waitForLoad()
    
    await expect(page).toHaveURL(/.*register/)
    expect(registerPage.isRegisterPage()).toBe(true)
    await expect(registerPage.getTitle()).toBeVisible()
  })

  test('should show HTML5 validation for empty required fields', async ({ page }) => {
    // Try to submit empty form
    await authPage.submit()

    // HTML5 validation should prevent submission
    await expect(page).toHaveURL(/.*login/)

    // Check that inputs are marked as invalid
    const hasValidation = await authPage.hasRequiredValidation()
    expect(hasValidation).toBe(true)
  })

  test('should fill and submit login form', async ({ page }) => {
    // Create a unique test user via factory
    const credentials = await createRegisteredTestUser({ label: 'auth-flow' })

    try {
      // Fill in form
      await authPage.fillForm(credentials.email, credentials.password)
      
      // Verify values are filled
      await expect(authPage.getEmailInput()).toHaveValue(credentials.email)
      await expect(authPage.getPasswordInput()).toHaveValue(credentials.password)
      
      // Submit form and get result page
      const resultPage = await authPage.login(credentials.email, credentials.password)
      
      // If login successful, should navigate away from login page
      if (resultPage instanceof DashboardPage) {
        await expect(page).not.toHaveURL(/.*login/)
      }
    } finally {
      // Clean up
      await deleteTestUser(credentials.email)
    }
  })

  test('should handle login with invalid credentials', async ({ page }) => {
    // Try to login with non-existent user
    const resultPage = await authPage.login(INVALID_EMAIL, INVALID_PASSWORD)
    
    // Should remain on login page after failed attempt
    expect(resultPage).toBeInstanceOf(AuthPage)
    expect((resultPage as AuthPage).isLoginPage()).toBe(true)
    await expect(page).toHaveURL(/.*login/)
    await expect(authPage.getEmailInput()).toBeVisible()
  })

  test('should navigate back to home from login', async ({ page }) => {
    await authPage.goToHome()
    const homePage = new HomePage(page)
    await homePage.waitForLoad()
    await expect(page).toHaveURL('/')
  })
})

test.describe('Navigation', () => {
  test('should navigate to home page', async ({ page }) => {
    const homePage = new HomePage(page)
    await homePage.goto()
    await homePage.waitForLoad()
    await expect(page).toHaveURL('/')
  })

  test('should navigate to login page', async ({ page }) => {
    const authPage = new AuthPage(page, 'login')
    await authPage.goto()
    await authPage.waitForLoad()
    await expect(page).toHaveURL(/.*login/)
    expect(authPage.isLoginPage()).toBe(true)
    await expect(authPage.getTitle()).toBeVisible()
  })

  test('should navigate to register page', async ({ page }) => {
    const authPage = new AuthPage(page, 'register')
    await authPage.goto()
    await authPage.waitForLoad()
    await expect(page).toHaveURL(/.*register/)
    expect(authPage.isRegisterPage()).toBe(true)
    await expect(authPage.getTitle()).toBeVisible()
  })

  test('should redirect to login when accessing dashboard unauthenticated', async ({ page }) => {
    const dashboardPage = new DashboardPage(page)
    
    try {
      await dashboardPage.goto()
      await dashboardPage.waitForLoad()
    } catch {
      // Expected to redirect to login
    }
    
    await expect(page).toHaveURL(/\/login/)
    const authPage = new AuthPage(page, 'login')
    await expect(authPage.getTitle()).toHaveText(/sign in/i)
  })
})

test.describe('Language Switcher', () => {
  test('should display language switcher on auth pages', async ({ page }) => {
    const authPage = new AuthPage(page, 'login')
    await authPage.goto()
    await authPage.waitForLoad()

    // Language switcher should be visible
    await expect(authPage.getLanguageSwitcher()).toBeVisible()
    await expect(authPage.getLanguageSwitcher()).toHaveText(/EN|RU/)
  })
})


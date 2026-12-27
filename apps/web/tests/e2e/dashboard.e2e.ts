import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { DashboardPage } from './pages'
import { deleteTestUser, createAuthenticatedSession } from './helpers'

const loginAsNewUser = async (page: Page, label: string) => {
  const { credentials } = await createAuthenticatedSession(page, { label })
  const dashboardPage = new DashboardPage(page)
  await page.goto('/dashboard')
  await dashboardPage.waitForLoad()
  return { dashboardPage, credentials }
}

test.describe('Dashboard experience', () => {
  test('student sees dashboard layout without editor access', async ({ page }) => {
    const { credentials } = await loginAsNewUser(page, 'dashboard-layout')
    try {
      await expect(page.locator('[data-testid="vertical-menu"]')).toBeVisible()

      // Students should not see editor entry
      await expect(page.locator('text=Редактор')).toHaveCount(0)

      // User menu should be visible
      await expect(page.getByTestId('user-menu-trigger')).toBeVisible()

      // Open user menu to check if email is displayed
      await page.getByTestId('user-menu-trigger').click()
      // Email should be visible in the dropdown as userEmail (text-slate-400 class)
      await expect(page.locator('p.text-slate-400').filter({ hasText: credentials.email })).toBeVisible()
    } finally {
      await deleteTestUser(credentials.email)
    }
  })



  test('user can open settings from user menu', async ({ page }) => {
    const { dashboardPage, credentials } = await loginAsNewUser(page, 'dashboard-settings')
    try {
      await dashboardPage.openUserMenu()
      // Verify settings button is visible
      await expect(page.getByTestId('user-menu-settings')).toBeVisible()
      // Click settings (menu should close)
      await dashboardPage.clickSettings()
      // Menu should be closed after click
      await expect(page.getByTestId('user-menu-settings')).not.toBeVisible()
      // Should navigate to settings page
      await expect(page).toHaveURL(/\/settings/, { timeout: 10000 })
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('user can logout via user menu', async ({ page, context }) => {
    const { dashboardPage, credentials } = await loginAsNewUser(page, 'dashboard-logout')
    try {
      await dashboardPage.openUserMenu()
      await dashboardPage.clickLogout()
      await page.waitForURL((url) => /\/login/.test(url.pathname) || url.pathname === '/', { timeout: 5000 })

      const cookies = await context.cookies()
      const authCookie = cookies.find(cookie => cookie.name === 'auth_token')
      expect(authCookie).toBeUndefined()
    } finally {
      await deleteTestUser(credentials.email)
    }
  })
})


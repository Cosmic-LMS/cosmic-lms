import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { deleteTestUser, createAuthenticatedSession } from './helpers'

const navigateToSettings = async (page: Page, label: string) => {
  const { credentials } = await createAuthenticatedSession(page, { label })
  await page.goto('/settings')
  await page.waitForLoadState('networkidle')
  return { credentials }
}

test.describe('Settings Page - Profile', () => {

  test('should display settings page with account section', async ({ page }) => {
    const { credentials } = await navigateToSettings(page, 'settings-display')
    try {
      // Verify we're on settings page
      await expect(page).toHaveURL(/\/settings/)

      // Settings header should be visible
      await expect(page.getByRole('heading', { level: 1 })).toContainText(/settings/i)

      // Account section should be visible
      await expect(page.getByRole('heading', { name: /account|аккаунт/i })).toBeVisible()

      // Form fields should be visible
      await expect(page.locator('#firstName')).toBeVisible()
      await expect(page.locator('#lastName')).toBeVisible()

      // Email field should be visible and disabled
      const emailInput = page.locator('input[type="email"]')
      await expect(emailInput).toBeVisible()
      await expect(emailInput).toBeDisabled()
      await expect(emailInput).toHaveValue(credentials.email)
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('should pre-fill form with user data', async ({ page }) => {
    const { credentials } = await navigateToSettings(page, 'settings-prefill')
    try {
      // First name and last name should be pre-filled if user has them
      // Default test user has firstName: 'Test', lastName: 'User'
      await expect(page.locator('#firstName')).toHaveValue('Test')
      await expect(page.locator('#lastName')).toHaveValue('User')
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('should enable save button only when changes are made', async ({ page }) => {
    const { credentials } = await navigateToSettings(page, 'settings-save-button')
    try {
      // Save button should initially be disabled (no changes)
      const saveButton = page.getByRole('button', { name: /save|сохранить/i })
      await expect(saveButton).toBeDisabled()

      // Make a change
      await page.locator('#firstName').fill('NewName')

      // Save button should now be enabled
      await expect(saveButton).toBeEnabled()

      // Revert to original value
      await page.locator('#firstName').fill('Test')

      // Save button should be disabled again
      await expect(saveButton).toBeDisabled()
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('should update first name', async ({ page }) => {
    const { credentials } = await navigateToSettings(page, 'settings-update-first')
    try {
      const firstNameInput = page.locator('#firstName')
      const saveButton = page.getByRole('button', { name: /save|сохранить/i })

      // Update first name
      await firstNameInput.clear()
      await firstNameInput.fill('UpdatedFirstName')

      // Click save
      await saveButton.click()

      // Wait for page reload (our implementation reloads on save)
      await page.waitForLoadState('networkidle')

      // After reload, navigate back to settings if needed
      if (!page.url().includes('/settings')) {
        await page.goto('/settings')
        await page.waitForLoadState('networkidle')
      }

      // Verify the new value persisted
      await expect(page.locator('#firstName')).toHaveValue('UpdatedFirstName')
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('should update last name', async ({ page }) => {
    const { credentials } = await navigateToSettings(page, 'settings-update-last')
    try {
      const lastNameInput = page.locator('#lastName')
      const saveButton = page.getByRole('button', { name: /save|сохранить/i })

      // Update last name
      await lastNameInput.clear()
      await lastNameInput.fill('UpdatedLastName')

      // Click save
      await saveButton.click()

      // Wait for page reload
      await page.waitForLoadState('networkidle')

      // After reload, navigate back to settings if needed
      if (!page.url().includes('/settings')) {
        await page.goto('/settings')
        await page.waitForLoadState('networkidle')
      }

      // Verify the new value persisted
      await expect(page.locator('#lastName')).toHaveValue('UpdatedLastName')
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('should update both first and last name', async ({ page }) => {
    const { credentials } = await navigateToSettings(page, 'settings-update-both')
    try {
      const firstNameInput = page.locator('#firstName')
      const lastNameInput = page.locator('#lastName')
      const saveButton = page.getByRole('button', { name: /save|сохранить/i })

      // Update both fields
      await firstNameInput.clear()
      await firstNameInput.fill('NewFirst')
      await lastNameInput.clear()
      await lastNameInput.fill('NewLast')

      // Click save
      await saveButton.click()

      // Wait for page reload
      await page.waitForLoadState('networkidle')

      // After reload, navigate back to settings if needed
      if (!page.url().includes('/settings')) {
        await page.goto('/settings')
        await page.waitForLoadState('networkidle')
      }

      // Verify both values persisted
      await expect(page.locator('#firstName')).toHaveValue('NewFirst')
      await expect(page.locator('#lastName')).toHaveValue('NewLast')
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('should allow clearing name fields', async ({ page }) => {
    const { credentials } = await navigateToSettings(page, 'settings-clear-names')
    try {
      const firstNameInput = page.locator('#firstName')
      const lastNameInput = page.locator('#lastName')
      const saveButton = page.getByRole('button', { name: /save|сохранить/i })

      // Clear both fields
      await firstNameInput.clear()
      await lastNameInput.clear()

      // Click save
      await saveButton.click()

      // Wait for page reload
      await page.waitForLoadState('networkidle')

      // After reload, navigate back to settings if needed
      if (!page.url().includes('/settings')) {
        await page.goto('/settings')
        await page.waitForLoadState('networkidle')
      }

      // Verify fields are empty
      await expect(page.locator('#firstName')).toHaveValue('')
      await expect(page.locator('#lastName')).toHaveValue('')
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('should navigate back to dashboard via back button', async ({ page }) => {
    const { credentials } = await navigateToSettings(page, 'settings-back-nav')
    try {
      // Click back button (ArrowLeft icon button)
      const backButton = page.locator('button').filter({ has: page.locator('svg.lucide-arrow-left') })
      await backButton.click()

      // Should navigate to dashboard
      await expect(page).toHaveURL(/\/dashboard/)
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('should respect maxLength on input fields', async ({ page }) => {
    const { credentials } = await navigateToSettings(page, 'settings-maxlength')
    try {
      const firstNameInput = page.locator('#firstName')
      
      // Check maxLength attribute
      await expect(firstNameInput).toHaveAttribute('maxLength', '100')
      await expect(page.locator('#lastName')).toHaveAttribute('maxLength', '100')
    } finally {
      await deleteTestUser(credentials.email)
    }
  })
})

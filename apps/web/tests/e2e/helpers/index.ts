// Re-export all E2E helpers

export * from './api-client.js'
export * from './auth-client.js'
export * from './curriculum-client.js'
export * from './test-data.js'
export * from './test-factory.js'

import type { Page } from '@playwright/test'
// Backward compatibility - export legacy functions
import { createAuthClient } from './auth-client.js'
import { createTestUserCredentials } from './test-factory.js'
import type { TestUserOverrides } from './test-factory.js'

const authClient = createAuthClient()
const AUTH_COOKIE_NAME = 'auth_token'
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000'
const BASE_URL_OBJECT = new URL(BASE_URL)
const COOKIE_EXPIRES_IN_SECONDS = 60 * 60 // 1 hour is enough for a test run

export const registerTestUser = authClient.registerUser
export const deleteTestUser = authClient.deleteUser
export const updateUserRoles = authClient.updateUserRoles
export const loginTestUser = authClient.loginUser


export const createRegisteredTestUser = async (overrides = {}) => {
  const credentials = createTestUserCredentials(overrides)
  const userType: 'staff' | 'student' = credentials.roles && credentials.roles.length > 0 ? 'staff' : 'student'

  // Register user with roles if provided
  await registerTestUser(credentials.email, credentials.password, credentials.roles, userType)

  // In dev mode, verify roles are set correctly, and update if necessary
  if (credentials.roles && credentials.roles.length > 0) {
    try {
      const loginResponse = await loginTestUser(credentials.email, credentials.password, 'staff')
      const userRoles = loginResponse?.user?.roles

      // Check if roles match what we expected
      const rolesMatch = Array.isArray(userRoles) &&
        userRoles.length === credentials.roles.length &&
        userRoles.every(role => credentials.roles!.includes(role))

      if (!rolesMatch) {
        // Roles not set correctly during registration, update via API
        await updateUserRoles(credentials.email, credentials.roles)
      }
    } catch (error) {
      console.warn('Failed to verify/update user roles, proceeding anyway:', error)
    }
  }

  return { ...credentials, type: userType }
}

export const createAuthenticatedSession = async (page: Page, overrides: TestUserOverrides = {}) => {
  const credentials = await createRegisteredTestUser(overrides)
  const userType = credentials.type || 'student'
  
  const authResponse = await loginTestUser(credentials.email, credentials.password, userType)
  const token = authResponse?.token
  const userId = authResponse?.user?.id

  if (!token || typeof token !== 'string') {
    throw new Error('Failed to obtain auth token for test user')
  }

  // Ensure no stale cookies remain from previous tests
  await page.context().clearCookies()

  await page.context().addCookies([
    {
      name: AUTH_COOKIE_NAME,
      value: token,
      domain: BASE_URL_OBJECT.hostname,
      path: '/',
      httpOnly: true,
      secure: BASE_URL_OBJECT.protocol === 'https:',
      sameSite: 'Lax',
      expires: Math.floor(Date.now() / 1000) + COOKIE_EXPIRES_IN_SECONDS,
    },
  ])

  return { credentials, token, userId }
}


// Assertion helpers for integration tests

import type { AuthResponse } from './types.js'
import { expect } from 'bun:test'

export const expectAuthSuccess = (data: AuthResponse, expectedEmail?: string) => {
  expect(data).toHaveProperty('message')
  expect(data).toHaveProperty('user')
  expect(data).toHaveProperty('token')
  if (expectedEmail) {
    expect(data.user.email).toBe(expectedEmail)
  }
  expect(data.user.passwordHash).toBeUndefined()
}


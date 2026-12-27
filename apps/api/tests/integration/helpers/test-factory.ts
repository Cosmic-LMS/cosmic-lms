// Utility functions to generate unique test data for integration tests

const DEFAULT_DOMAIN = 'example.com'

const randomToken = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

const sanitizeLabel = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export interface TestUserOptions {
  label?: string
  email?: string
  password?: string
  firstName?: string
  lastName?: string
}

export interface TestUserData {
  email: string
  password: string
  firstName: string
  lastName: string
}

export const generateTestEmail = (label = 'user'): string => {
  const slug = sanitizeLabel(label || 'user') || 'user'
  const token = randomToken()
  return `test@${slug}-${token}.${DEFAULT_DOMAIN}`
}

export const generateTestPassword = (): string => `Passw0rd!${Math.random().toString(36).slice(2, 6)}`

export const createTestUserData = (options: TestUserOptions = {}): TestUserData => {
  const { label = 'user' } = options
  return {
    email: options.email ?? generateTestEmail(label),
    password: options.password ?? generateTestPassword(),
    firstName: options.firstName ?? 'Test',
    lastName: options.lastName ?? 'User',
  }
}

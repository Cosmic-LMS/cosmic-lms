const DEFAULT_DOMAIN = 'example.com'
let userCounter = 0

const randomString = () => Math.random().toString(36).slice(2, 8)

export interface TestUserOverrides {
  label?: string
  email?: string
  password?: string
  firstName?: string
  lastName?: string
  domain?: string
  roles?: string[]
}

export interface TestUserCredentials {
  email: string
  password: string
  firstName?: string
  lastName?: string
  roles?: string[]
}

export const createTestUserCredentials = (overrides: TestUserOverrides = {}): TestUserCredentials => {
  const label = overrides.label ?? 'user'
  const domain = overrides.domain ?? DEFAULT_DOMAIN
  const uniqueToken = `${Date.now()}-${userCounter++}-${randomString()}`

  const email = overrides.email ?? `test+${label}-${uniqueToken}@${domain}`
  const password = overrides.password ?? `Passw0rd!${randomString()}`

  return {
    email,
    password,
    firstName: overrides.firstName ?? 'Test',
    lastName: overrides.lastName ?? 'User',
    roles: overrides.roles,
  }
}

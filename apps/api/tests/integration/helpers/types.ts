// Types for integration tests

export interface RegisterData {
  email: string
  password: string
  firstName?: string
  lastName?: string
  roles?: string[]  // Ignored by the API; promote via /auth/roles after registering
}

export interface LoginData {
  email: string
  password: string
  staffFallback?: boolean
}

export interface AuthResponse {
  message?: string
  user?: any
  token?: string
  error?: string
}


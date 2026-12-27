// Re-export everything from the validation directory
export * from './validation/index'

export function validateEmail(email: string): boolean {
  // Check for spaces first (not allowed in email)
  if (/\s/.test(email)) {
    return false
  }
  // Check for consecutive dots (not allowed)
  if (/\.\./.test(email)) {
    return false
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

export function validatePassword(password: string): { valid: boolean; error?: string } {
  if (password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters' }
  }

  if (password.length > 128) {
    return { valid: false, error: 'Password must be less than 128 characters' }
  }

  // Optional: Add more password strength requirements
  // if (!/[A-Z]/.test(password)) {
  //   return { valid: false, error: 'Password must contain at least one uppercase letter' }
  // }
  // if (!/[a-z]/.test(password)) {
  //   return { valid: false, error: 'Password must contain at least one lowercase letter' }
  // }
  // if (!/[0-9]/.test(password)) {
  //   return { valid: false, error: 'Password must contain at least one number' }
  // }

  return { valid: true }
}

export function sanitizeString(input: string, maxLength: number): string {
  return input.trim().slice(0, maxLength)
}


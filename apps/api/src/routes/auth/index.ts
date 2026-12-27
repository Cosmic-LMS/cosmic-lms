import { Hono } from 'hono'
import type { AuthContext } from './_helpers'

import system from './system'
import login from './login'
import register from './register'
import password from './password'
import emailVerification from './email-verification'
import roles from './roles'
import checkEmail from './check-email'
import google from './google'

const auth = new Hono<AuthContext>()

// Mount all auth routes
auth.route('/', system)
auth.route('/', login)
auth.route('/', register)
auth.route('/password', password)
auth.route('/verify-email', emailVerification)
auth.route('/', roles)
auth.route('/', checkEmail)
auth.route('/google', google)

export default auth

// Re-export helpers for use in cloud edition overrides
export {
  handleAuthError,
  getLocaleFromHeader,
  normalizeEmail,
  getDefaultTenant,
  getDefaultTenantId,
  validateAuthInput,
  findUserByEmailForPasswordReset,
  findUserByPasswordResetToken,
  type AuthContext,
  type PasswordResetUser,
  type TokenLookupUser,
} from './_helpers'

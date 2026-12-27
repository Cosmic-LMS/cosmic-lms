import * as bcrypt from 'bcryptjs'
import * as jwt from 'jsonwebtoken'
import { env } from '../config/env'

const JWT_EXPIRES_IN = '7d'
const TEMP_TOKEN_EXPIRES_IN = '5m'
const SECRET = env.JWT_SECRET

export type UserType = 'staff' | 'student'

export interface TokenPayload {
  userId: string
  email: string
  roles: string[]
  tenantId: string
  tenantSlug: string
  userType: UserType
  /** Issued-at (seconds), set by jsonwebtoken */
  iat?: number
}

export interface TempTokenPayload {
  email: string
  type: UserType
  purpose: 'tenant_selection'
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

export function generateToken(
  userId: string,
  email: string,
  roles: string[],
  tenantId: string,
  tenantSlug: string,
  userType: UserType
): string {
  return jwt.sign(
    { userId, email, roles, tenantId, tenantSlug, userType },
    SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  )
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, SECRET) as TokenPayload
    return decoded
  } catch {
    return null
  }
}

export function generateTempToken(email: string, type: UserType): string {
  return jwt.sign(
    { email, type, purpose: 'tenant_selection' } as TempTokenPayload,
    SECRET,
    { expiresIn: TEMP_TOKEN_EXPIRES_IN }
  )
}

export function verifyTempToken(token: string): { email: string; type: UserType } | null {
  try {
    const decoded = jwt.verify(token, SECRET) as TempTokenPayload
    if (decoded.purpose !== 'tenant_selection') {
      return null
    }
    return { email: decoded.email, type: decoded.type }
  } catch {
    return null
  }
}


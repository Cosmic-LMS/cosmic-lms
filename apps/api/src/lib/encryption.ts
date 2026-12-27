import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 16
const AUTH_TAG_LENGTH = 16

/**
 * Encrypt a string using AES-256-GCM
 * @param text - Plain text to encrypt
 * @param key - 32-byte encryption key (hex or base64)
 * @returns Encrypted string in format: iv:authTag:encryptedData (all in hex)
 */
export function encrypt(text: string, key: string): string {
  // Convert key to buffer (supports hex or base64)
  const keyBuffer = Buffer.from(key, 'hex').length === 32
    ? Buffer.from(key, 'hex')
    : Buffer.from(key, 'base64')

  if (keyBuffer.length !== 32) {
    throw new Error('Encryption key must be 32 bytes')
  }

  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, keyBuffer, iv)

  let encrypted = cipher.update(text, 'utf8', 'hex')
  encrypted += cipher.final('hex')

  const authTag = cipher.getAuthTag()

  // Return iv:authTag:encrypted (all in hex)
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`
}

/**
 * Decrypt a string encrypted with encrypt()
 * @param encryptedData - Encrypted string in format: iv:authTag:encryptedData
 * @param key - 32-byte encryption key (hex or base64)
 * @returns Decrypted plain text
 */
export function decrypt(encryptedData: string, key: string): string {
  // Convert key to buffer
  const keyBuffer = Buffer.from(key, 'hex').length === 32
    ? Buffer.from(key, 'hex')
    : Buffer.from(key, 'base64')

  if (keyBuffer.length !== 32) {
    throw new Error('Encryption key must be 32 bytes')
  }

  // Split the encrypted data
  const parts = encryptedData.split(':')
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted data format')
  }

  const iv = Buffer.from(parts[0]!, 'hex')
  const authTag = Buffer.from(parts[1]!, 'hex')
  const encrypted = parts[2]!

  const decipher = createDecipheriv(ALGORITHM, keyBuffer, iv)
  decipher.setAuthTag(authTag)

  let decrypted = decipher.update(encrypted, 'hex', 'utf8')
  decrypted += decipher.final('utf8')

  return decrypted
}

/**
 * Generate a random 32-byte encryption key
 * @param format - Output format: 'hex' or 'base64'
 * @returns Random encryption key
 */
export function generateEncryptionKey(format: 'hex' | 'base64' = 'hex'): string {
  const key = randomBytes(32)
  return format === 'hex' ? key.toString('hex') : key.toString('base64')
}

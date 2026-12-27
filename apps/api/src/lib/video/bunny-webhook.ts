import { createHmac, timingSafeEqual } from 'crypto'

/**
 * Verify a Bunny Stream webhook.
 *
 * Bunny cannot send custom headers — a library's webhook config is a URL and
 * nothing else — so authenticity comes from a signature instead of a shared
 * secret. `X-BunnyStream-Signature` is an HMAC-SHA256 of the exact raw request
 * body, keyed with that library's read-only API key, hex encoded.
 *
 * The body must be the bytes as received. Parsing and re-serialising JSON
 * changes them (key order, spacing) and the signature stops matching.
 */
export function verifyBunnySignature(
  rawBody: string,
  signature: string,
  signingKey: string
): boolean {
  const expected = createHmac('sha256', signingKey).update(rawBody, 'utf8').digest('hex')
  const received = signature.trim().toLowerCase()

  // timingSafeEqual throws when lengths differ, and the throw itself would leak
  // that fact — compare lengths first and bail quietly.
  if (received.length !== expected.length) return false

  return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(received, 'utf8'))
}

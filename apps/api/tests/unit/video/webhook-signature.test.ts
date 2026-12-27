import { describe, it, expect } from 'bun:test'
import { createHmac } from 'crypto'
import { verifyBunnySignature } from '../../../src/lib/video/bunny-webhook'

// Bunny signs Stream webhooks with HMAC-SHA256 over the raw request body,
// keyed with the library's read-only API key, hex encoded. These tests pin that
// contract: getting it wrong either rejects every real callback or accepts
// forged ones.
const KEY = 'read-only-api-key'
const BODY = JSON.stringify({ VideoLibraryId: 657025, VideoGuid: 'abc-123', Status: 3 })

const sign = (body: string, key = KEY) => createHmac('sha256', key).update(body, 'utf8').digest('hex')

describe('verifyBunnySignature', () => {
  it('accepts a signature produced with the library key', () => {
    expect(verifyBunnySignature(BODY, sign(BODY), KEY)).toBe(true)
  })

  it('accepts an uppercase signature', () => {
    expect(verifyBunnySignature(BODY, sign(BODY).toUpperCase(), KEY)).toBe(true)
  })

  it('rejects a signature made with a different key', () => {
    expect(verifyBunnySignature(BODY, sign(BODY, 'someone-elses-key'), KEY)).toBe(false)
  })

  it('rejects when the body was modified in transit', () => {
    const signature = sign(BODY)
    const tampered = JSON.stringify({ VideoLibraryId: 657025, VideoGuid: 'abc-123', Status: 5 })
    expect(verifyBunnySignature(tampered, signature, KEY)).toBe(false)
  })

  it('rejects re-serialised JSON, which is why the raw body is used', () => {
    // Same data, different bytes: JSON.parse + JSON.stringify with spacing.
    const reserialised = JSON.stringify(JSON.parse(BODY), null, 2)
    expect(verifyBunnySignature(reserialised, sign(BODY), KEY)).toBe(false)
  })

  it('rejects garbage of the wrong length without throwing', () => {
    expect(verifyBunnySignature(BODY, 'deadbeef', KEY)).toBe(false)
    expect(verifyBunnySignature(BODY, '', KEY)).toBe(false)
  })
})

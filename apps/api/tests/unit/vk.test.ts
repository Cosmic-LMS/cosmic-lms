import { describe, it, expect } from 'bun:test'
import {
  vkSessionId,
  isVkSession,
  vkPeerIdFromSession,
  pickTenantSession,
  tenantSessionId,
  describeVkAttachments,
  formatVkReply,
  VK_SESSION_PREFIX,
} from '../../src/lib/vk-session'

describe('VK support channel helpers', () => {
  describe('session ids', () => {
    it('builds a prefixed session id from a peer id', () => {
      expect(vkSessionId(12345)).toBe(`${VK_SESSION_PREFIX}12345`)
      expect(vkSessionId('67890')).toBe(`${VK_SESSION_PREFIX}67890`)
    })

    it('recognises VK sessions and ignores others', () => {
      expect(isVkSession('vk-12345')).toBe(true)
      expect(isVkSession('tg-12345')).toBe(false)
      // Web widget sessions are plain UUIDs
      expect(isVkSession('22ab22f0-68d1-498a-a831-bdc0295269da')).toBe(false)
      expect(isVkSession(null)).toBe(false)
      expect(isVkSession(undefined)).toBe(false)
    })

    it('round-trips a peer id', () => {
      expect(vkPeerIdFromSession(vkSessionId(777))).toBe(777)
    })

    it('returns null for non-VK sessions', () => {
      expect(vkPeerIdFromSession('tg-555')).toBeNull()
      expect(vkPeerIdFromSession('22ab22f0-68d1-498a-a831-bdc0295269da')).toBeNull()
      expect(vkPeerIdFromSession(null)).toBeNull()
    })

    it('returns null when the peer id is not numeric', () => {
      expect(vkPeerIdFromSession('vk-abc')).toBeNull()
      expect(vkPeerIdFromSession('vk-')).toBeNull()
    })
  })

  describe('describeVkAttachments', () => {
    it('returns null when there is nothing attached', () => {
      expect(describeVkAttachments(undefined)).toBeNull()
      expect(describeVkAttachments([])).toBeNull()
      expect(describeVkAttachments('not an array')).toBeNull()
    })

    it('names known attachment types in Russian', () => {
      expect(describeVkAttachments([{ type: 'photo' }])).toBe('[фото — смотреть в VK]')
      expect(describeVkAttachments([{ type: 'audio_message' }])).toBe('[голосовое — смотреть в VK]')
    })

    it('lists several attachments', () => {
      expect(describeVkAttachments([{ type: 'photo' }, { type: 'doc' }]))
        .toBe('[фото, документ — смотреть в VK]')
    })

    it('passes through unknown types rather than dropping them', () => {
      expect(describeVkAttachments([{ type: 'graffiti' }])).toBe('[graffiti — смотреть в VK]')
    })

    it('falls back to a generic label when types are missing', () => {
      expect(describeVkAttachments([{ id: 1 }])).toBe('[вложение]')
    })
  })

  describe('operator replies', () => {
    it('signs the reply with the operator name below the text', () => {
      expect(formatVkReply('Привет', 'Никита')).toBe('Привет\n\n--\nНикита')
    })

    it('sends just the text when there is no operator name', () => {
      expect(formatVkReply('Привет', null)).toBe('Привет')
      expect(formatVkReply('Привет', '  ')).toBe('Привет')
    })

    it('points to the site chat when the reply has only an attachment', () => {
      expect(formatVkReply(null, 'Никита')).toBe('[вложение — смотрите в чате на сайте]\n\n--\nНикита')
    })
  })
})

describe('tenant-scoped support sessions', () => {
  const A = '00000000-0000-0000-0000-00000000000a'
  const B = '00000000-0000-0000-0000-00000000000b'

  it('parses the VK peer id from a tenant-qualified session id', () => {
    expect(vkPeerIdFromSession(tenantSessionId(vkSessionId(777), A))).toBe(777)
  })

  it('reuses a legacy conversation only for the tenant that owns it', async () => {
    const rows: Record<string, { tenantId: string; id: string }> = { 'tg-5': { tenantId: A, id: 'legacy' } }
    const find = async (sid: string) => rows[sid] ?? null

    const forA = await pickTenantSession('tg-5', A, find)
    expect(forA).toEqual({ sessionId: 'tg-5', conversation: rows['tg-5']! })

    // Same Telegram user writing to school B must NOT land in school A's chat
    const forB = await pickTenantSession('tg-5', B, find)
    expect(forB.sessionId).toBe(`tg-5:${B}`)
    expect(forB.conversation).toBeNull()

    rows[`tg-5:${B}`] = { tenantId: B, id: 'scoped' }
    expect((await pickTenantSession('tg-5', B, find)).conversation?.id).toBe('scoped')
  })
})

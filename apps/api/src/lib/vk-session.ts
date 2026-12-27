/**
 * Pure helpers for the VK support channel — session id encoding and attachment
 * labelling. Kept free of prisma/env imports so they stay unit-testable.
 */

/** Conversations opened from VK are keyed by this prefix in `session_id`. */
export const VK_SESSION_PREFIX = 'vk-'

export function vkSessionId(peerId: number | string): string {
  return `${VK_SESSION_PREFIX}${peerId}`
}

/**
 * `session_id` is globally unique, but Telegram chat ids and VK peer ids are
 * not tenant-specific: the same person writing to two schools' bots used to
 * land in ONE conversation owned by whichever school they wrote to first.
 * New conversations therefore get a tenant-qualified key `<base>:<tenantId>`.
 * Legacy unqualified keys stay valid, but only for the tenant that owns them
 * (see pickTenantSession).
 */
export function tenantSessionId(baseSessionId: string, tenantId: string): string {
  return `${baseSessionId}:${tenantId}`
}

/**
 * Pick the support session key for `tenantId`: reuse the legacy unqualified
 * conversation only when it already belongs to this tenant, otherwise use the
 * tenant-qualified key. `find` looks a conversation up by session id.
 */
export async function pickTenantSession<T extends { tenantId: string }>(
  baseSessionId: string,
  tenantId: string,
  find: (sessionId: string) => Promise<T | null>,
): Promise<{ sessionId: string; conversation: T | null }> {
  const legacy = await find(baseSessionId)
  if (legacy && legacy.tenantId === tenantId) {
    return { sessionId: baseSessionId, conversation: legacy }
  }
  const sessionId = tenantSessionId(baseSessionId, tenantId)
  const scoped = await find(sessionId)
  return { sessionId, conversation: scoped && scoped.tenantId === tenantId ? scoped : null }
}

export function isVkSession(sessionId: string | null | undefined): boolean {
  return !!sessionId?.startsWith(VK_SESSION_PREFIX)
}

/** Extract the VK peer id from a session id, or null if it isn't a VK one. */
export function vkPeerIdFromSession(sessionId: string | null | undefined): number | null {
  if (!isVkSession(sessionId)) return null
  // Strip the optional tenant qualifier (`vk-<peer>:<tenantId>`)
  const raw = sessionId!.slice(VK_SESSION_PREFIX.length).split(':')[0]!
  if (!raw.trim()) return null
  const peerId = Number(raw)
  return Number.isFinite(peerId) ? peerId : null
}

/**
 * Describe non-text content so the operator at least knows something came in.
 * VK attachments aren't relayed yet (sending media back requires uploading to
 * VK's own servers) — see BSCH-225.
 */
export function describeVkAttachments(attachments: unknown): string | null {
  if (!Array.isArray(attachments) || attachments.length === 0) return null
  const kinds = attachments
    .map((a) => (a && typeof a === 'object' ? (a as { type?: string }).type : null))
    .filter((t): t is string => !!t)
  if (kinds.length === 0) return '[вложение]'
  const labels: Record<string, string> = {
    photo: 'фото',
    doc: 'документ',
    audio_message: 'голосовое',
    video: 'видео',
    sticker: 'стикер',
    link: 'ссылка',
    wall: 'запись',
  }
  const named = kinds.map((k) => labels[k] || k)
  return `[${named.join(', ')} — смотреть в VK]`
}

/**
 * Text of an operator reply delivered to VK. VK has no formatting, so the
 * operator's name goes below the text as an email-style signature rather than
 * as a "Name: " prefix that reads like part of the message.
 */
export function formatVkReply(text: string | null | undefined, supportName: string | null | undefined): string {
  const body = text?.trim() || '[вложение — смотрите в чате на сайте]'
  const name = supportName?.trim()
  return name ? `${body}\n\n--\n${name}` : body
}

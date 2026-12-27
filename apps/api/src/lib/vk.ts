/**
 * VK Community API client for the support chat.
 *
 * Visitors who write to the VK community land in the same support chat as the
 * web widget and Telegram: incoming messages arrive via Callback API
 * (`/webhook/vk/:tenantId`), get forwarded to Telegram, and admin replies are
 * delivered back through `messages.send`.
 */

import { prisma } from './prisma'
import { parseTenantMetadata } from './metadata'
import { decrypt } from './encryption'
import { env } from '../config/env'

const VK_API = 'https://api.vk.com/method'
const VK_API_VERSION = '5.199'

// Session-id and attachment helpers live in vk-session.ts (no prisma/env
// imports, so they stay unit-testable); re-exported here for callers.
export {
  VK_SESSION_PREFIX,
  vkSessionId,
  isVkSession,
  vkPeerIdFromSession,
  describeVkAttachments,
  formatVkReply,
  pickTenantSession,
  tenantSessionId,
} from './vk-session'

export interface VkConfig {
  groupToken: string
  groupId?: number
  confirmationString?: string
  secret?: string
}

/**
 * Read the tenant's VK integration config and decrypt the community token.
 * Returns null when VK isn't configured — callers treat that as "no VK".
 */
export async function getVkConfig(tenantId: string): Promise<VkConfig | null> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { metadata: true },
  })
  if (!tenant) return null

  const vk = parseTenantMetadata(tenant.metadata).vk
  if (!vk?.groupToken) return null

  if (!env.ENCRYPTION_KEY) {
    console.error('ENCRYPTION_KEY not set, cannot decrypt VK group token')
    return null
  }

  try {
    return {
      groupToken: decrypt(vk.groupToken, env.ENCRYPTION_KEY),
      groupId: vk.groupId,
      confirmationString: vk.confirmationString,
      secret: vk.secret,
    }
  } catch {
    console.error('Failed to decrypt VK group token for tenant:', tenantId)
    return null
  }
}

interface VkResponse<T> {
  response?: T
  error?: { error_code: number; error_msg: string }
}

async function callVk<T>(
  groupToken: string,
  method: string,
  params: Record<string, string | number>
): Promise<VkResponse<T>> {
  const body = new URLSearchParams({
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    access_token: groupToken,
    v: VK_API_VERSION,
  })

  let response: Response
  try {
    response = await fetch(`${VK_API}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
  } catch (err) {
    // Keep the token out of the logs — the URL carries it in the body, but
    // fetch errors can still surface request details.
    throw new Error(`VK ${method} failed: ${(err as Error).message}`)
  }

  return response.json() as Promise<VkResponse<T>>
}

/**
 * Send a message to a VK peer. Returns the new message id, or null on failure —
 * a dead VK reply must never break the Telegram webhook that triggered it.
 */
export async function sendVkMessage(
  groupToken: string,
  peerId: number,
  text: string
): Promise<number | null> {
  try {
    // random_id makes the send idempotent on VK's side if we ever retry.
    const randomId = Math.floor(Math.random() * 2_000_000_000)
    const result = await callVk<number>(groupToken, 'messages.send', {
      peer_id: peerId,
      message: text,
      random_id: randomId,
    })

    if (result.error) {
      console.warn(`[vk] messages.send rejected: ${result.error.error_code} ${result.error.error_msg}`)
      return null
    }
    return result.response ?? null
  } catch (err) {
    console.warn('[vk] messages.send failed:', (err as Error).message)
    return null
  }
}

export interface VkSender {
  id: number
  firstName?: string
  lastName?: string
}

/**
 * Resolve a display name for a VK user. Falls back to null so callers can use
 * a generic label instead — a missing name must not drop the message.
 */
export async function getVkUserName(groupToken: string, userId: number): Promise<string | null> {
  if (userId <= 0) return null // negative ids are communities, not users
  try {
    const result = await callVk<Array<{ first_name?: string; last_name?: string }>>(
      groupToken,
      'users.get',
      { user_ids: userId }
    )
    if (result.error || !result.response?.[0]) return null
    const user = result.response[0]
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim()
    return name || null
  } catch {
    return null
  }
}


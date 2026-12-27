/**
 * Forwarding support messages into the admin's Telegram chat.
 *
 * Lives in lib/ rather than in the support routes because several inbound
 * channels feed the same chat: the landing widget (`/support/anon/messages`),
 * the support bot itself, and the VK community webhook.
 */

import { prisma } from './prisma'
import { parseTenantMetadata } from './metadata'
import {
  getBotToken,
  getSupportBotToken,
  sendMessageWithId,
  sendPhotoBuffer,
  escapeHtml,
} from './telegram'

/**
 * Forward a support message to the admin's Telegram chat and remember the
 * resulting message id, which is what lets an admin reply by replying to it.
 */
export async function forwardToTelegram(
  tenantId: string,
  conversationId: string,
  messageId: string,
  data: {
    label: string
    text: string
    pageUrl?: string | null
    pageTitle?: string | null
    image?: { buffer: Buffer; fileName: string } | null
  }
) {
  // Prefer support bot, fall back to main bot
  const botToken = await getSupportBotToken(tenantId) || await getBotToken(tenantId)
  if (!botToken) return

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { metadata: true },
  })
  if (!tenant) return

  const metadata = parseTenantMetadata(tenant.metadata)
  const supportChatId = metadata.telegram?.supportChatId
  if (!supportChatId) return

  let header = `💬 <b>${escapeHtml(data.label)}</b>`
  if (data.pageUrl) {
    const linkLabel = data.pageTitle || data.pageUrl.replace(/^https?:\/\/[^/]+/, '')
    header += `\n📍 <a href="${escapeHtml(data.pageUrl)}">${escapeHtml(linkLabel)}</a>`
  }

  let telegramMsgId: number | null
  if (data.image) {
    // Photo + optional caption (Telegram caption limit is 1024 chars; truncate if needed)
    const captionBody = data.text ? `\n\n${escapeHtml(data.text)}` : ''
    let caption = header + captionBody
    if (caption.length > 1024) caption = caption.slice(0, 1021) + '…'
    telegramMsgId = await sendPhotoBuffer(botToken, supportChatId, data.image.buffer, data.image.fileName, caption)
  } else {
    const telegramText = header + `\n\n${escapeHtml(data.text)}`
    telegramMsgId = await sendMessageWithId(botToken, supportChatId, telegramText)
  }

  if (telegramMsgId) {
    await prisma.supportMessage.update({
      where: { id: messageId },
      data: { telegramMsgId },
    })
  }
}

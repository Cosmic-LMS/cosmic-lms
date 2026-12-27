import { Hono, type Context } from 'hono'
import { prisma } from '../lib/prisma'
import { parseTenantMetadata } from '../lib/metadata'
import { env } from '../config/env'
import {
  getBotToken, getSupportBotToken, getWebhookSecret,
  sendMessage, sendMessageWithId, sendPhoto, forwardMessage,
  editMessageText, editMessageCaption,
  getTelegramFile, downloadTelegramFile,
  parseStaffMeta, parseStudentMeta,
  getTenantLocale, t, escapeHtml, formatDateInTz, resolveTimezone,
  answerWidgetQuery, notifyHomeworkUpdate,
} from '../lib/telegram'
import { TAKE_PREFIX, type TakeAnswer } from '../lib/homework-widget'
import { storeTenantFile } from '../lib/storage/active-storage'
import { forwardToTelegram } from '../lib/support-forward'
import {
  getVkConfig, sendVkMessage, getVkUserName,
  vkSessionId, vkPeerIdFromSession, describeVkAttachments, formatVkReply, pickTenantSession,
} from '../lib/vk'

const webhook = new Hono()

/**
 * If a Telegram message contains a photo or image-document, download it and
 * upload to the tenant's S3. Returns the stored media info or null.
 *
 * Voice/video/sticker/etc. are intentionally not handled here — the chat UI
 * has no widget for them; they fall back to a `[вложение]` text placeholder.
 */
type StoredTelegramImage = { mediaUrl: string; mediaType: string; fileId: string }

/** Placeholder stored instead of an image we couldn't save, so the web chat shows something was sent */
const IMAGE_NOT_SAVED_NOTE = '⚠️ [фото не загрузилось]'

/**
 * Like uploadTelegramImage, but tells "there was no image" apart from "there
 * was an image and storing it failed" — the latter must stay visible to the
 * admin instead of silently becoming a text-only message.
 */
async function storeTelegramImage(
  botToken: string,
  message: any,
  tenantId: string,
  conversationId: string
): Promise<{ media: StoredTelegramImage | null; failed: boolean; fileId: string | null }> {
  const fileId = Array.isArray(message.photo) && message.photo.length > 0
    ? message.photo[message.photo.length - 1]?.file_id ?? null
    : message.document?.mime_type?.startsWith('image/') ? message.document.file_id ?? null : null
  if (!fileId) return { media: null, failed: false, fileId: null }
  const media = await uploadTelegramImage(botToken, message, tenantId, conversationId)
  return { media, failed: !media, fileId }
}

async function uploadTelegramImage(
  botToken: string,
  message: any,
  tenantId: string,
  conversationId: string
): Promise<StoredTelegramImage | null> {
  let fileId: string | null = null
  let mimeType = 'image/jpeg'
  let fileName = `tg_${message.message_id}.jpg`

  if (Array.isArray(message.photo) && message.photo.length > 0) {
    // Pick the largest photo size (last entry)
    const largest = message.photo[message.photo.length - 1]
    fileId = largest?.file_id ?? null
    fileName = `tg_photo_${largest?.file_unique_id ?? message.message_id}.jpg`
  } else if (message.document?.mime_type?.startsWith('image/')) {
    fileId = message.document.file_id
    mimeType = message.document.mime_type
    fileName = message.document.file_name || `tg_doc_${message.message_id}`
  }

  if (!fileId) return null

  try {
    const fileInfo = await getTelegramFile(botToken, fileId)
    if (!fileInfo) return null

    const buffer = await downloadTelegramFile(botToken, fileInfo.filePath)
    if (!buffer) return null

    const result = await storeTenantFile(tenantId, buffer, {
      fileName,
      mimeType,
      entityType: 'support_message',
      entityId: conversationId,
      field: 'media',
    })

    if (!result.success) {
      console.warn(`[webhook] Telegram image not stored for tenant ${tenantId}: ${result.error}`)
      return null
    }
    return { mediaUrl: result.file.url, mediaType: mimeType, fileId }
  } catch (err) {
    console.error('Failed to upload Telegram image:', err)
    return null
  }
}

async function getSupportName(tenantId: string): Promise<string | undefined> {
  const tenantData = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { metadata: true },
  })
  return parseTenantMetadata(tenantData?.metadata).supportLinks?.name
}

function supportReplyHeader(supportName: string | undefined): string {
  return supportName ? `💬 <b>${escapeHtml(supportName)}</b>` : '💬'
}

/** Student's chat with the support bot: linked account first, then anonymous Telegram visitor */
async function resolveStudentSupportChatId(conversation: {
  studentId: string | null
  telegramChatId: string | number | bigint | null
}): Promise<number | null> {
  if (conversation.studentId) {
    const student = await prisma.student.findUnique({
      where: { id: conversation.studentId },
      select: { metadata: true },
    })
    const studentMeta = parseStudentMeta(student?.metadata)
    return studentMeta.supportBotChatId ? Number(studentMeta.supportBotChatId) : null
  }
  return conversation.telegramChatId ? Number(conversation.telegramChatId) : null
}

/**
 * Admin edited a reply in the support chat — mirror the new text into the web
 * chat and into the copy already delivered to the student's Telegram.
 * VK copies stay as sent: we don't keep VK message ids.
 */
async function handleAdminReplyEdit(botToken: string, tenantId: string, edited: any): Promise<void> {
  if (!edited?.chat?.id || !edited.message_id) return

  // message_id is only unique per chat — without this a student editing their
  // own DM could match an admin reply with the same id.
  const tenantData = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { metadata: true },
  })
  const tenantMeta = parseTenantMetadata(tenantData?.metadata)
  const supportChatId = tenantMeta.telegram?.supportChatId
  if (!supportChatId || String(edited.chat.id) !== String(supportChatId)) return

  const reply = await prisma.supportMessage.findFirst({
    where: {
      adminTgMsgId: edited.message_id,
      sender: 'admin',
      conversation: { tenantId },
    },
    select: {
      id: true,
      text: true,
      mediaUrl: true,
      deliveredTgMsgId: true,
      conversation: { select: { studentId: true, telegramChatId: true, sessionId: true } },
    },
  })
  if (!reply) return

  const text: string = edited.text || edited.caption || ''
  const hasMedia = !!(edited.photo || edited.document || edited.voice || edited.video || edited.video_note || edited.sticker || edited.audio || edited.animation)
  const newText = text || (hasMedia && !reply.mediaUrl ? '[вложение]' : '')
  if (newText === reply.text) return
  if (!newText && !reply.mediaUrl) return

  await prisma.supportMessage.update({
    where: { id: reply.id },
    data: { text: newText, editedAt: new Date() },
  })

  if (!reply.deliveredTgMsgId || vkPeerIdFromSession(reply.conversation.sessionId) !== null) return

  const studentChatId = await resolveStudentSupportChatId(reply.conversation)
  if (!studentChatId) return

  const header = supportReplyHeader(tenantMeta.supportLinks?.name)
  const body = text ? `${header}\n\n${escapeHtml(text)}` : header

  // Photo replies were delivered with a caption, but fall back to a plain text
  // message when the file_id send failed — try the likely kind first.
  const edits = reply.mediaUrl
    ? [editMessageCaption, editMessageText]
    : [editMessageText]
  for (const edit of edits) {
    const ok = await edit(botToken, studentChatId, reply.deliveredTgMsgId, body).catch(() => false)
    if (ok) return
  }
}

// ──────────────────────────────────────────────────
// Telegram update intake — shared by both bots
// ──────────────────────────────────────────────────

/**
 * Telegram re-delivers an update until the webhook answers 200 within its
 * timeout, and our webhooks arrive through the Cloud Run relay, which gives up
 * even sooner (502). Handlers call slow things — S3 uploads, Telegram via the
 * relay — so a stuck dependency used to turn one student message into an
 * endless stream of copies in the support chat (03.11.2026: 47 copies while
 * Beget S3 hung for ~400s per upload).
 *
 * So we acknowledge first and process in the background, and we drop updates
 * we've already seen in case Telegram retried before the ack got through.
 */
const SEEN_UPDATE_TTL_MS = 60 * 60 * 1000
const seenUpdates = new Map<string, number>()

function isDuplicateUpdate(botToken: string, updateId: unknown): boolean {
  if (typeof updateId !== 'number') return false
  // update_id is per bot; the part of the token before ':' is the bot id
  const key = `${botToken.split(':')[0]}:${updateId}`
  const now = Date.now()
  if (seenUpdates.size > 5000) {
    for (const [k, at] of seenUpdates) {
      if (now - at > SEEN_UPDATE_TTL_MS) seenUpdates.delete(k)
    }
  }
  if (seenUpdates.has(key)) return true
  seenUpdates.set(key, now)
  return false
}

async function acceptTelegramUpdate(
  c: Context,
  resolveToken: (tenantId: string) => Promise<string | null>,
  handle: (tenantId: string, botToken: string, body: any) => Promise<void>,
  label: string
) {
  const tenantId = c.req.param('tenantId')!

  try {
    const botToken = await resolveToken(tenantId)
    if (!botToken) return c.json({ ok: true })

    const secretHeader = c.req.header('x-telegram-bot-api-secret-token')
    if (secretHeader !== getWebhookSecret(botToken)) {
      return c.json({ ok: true })
    }

    const body = await c.req.json()
    if (isDuplicateUpdate(botToken, body?.update_id)) {
      console.warn(`${label}: dropping re-delivered update ${body.update_id}`)
      return c.json({ ok: true })
    }

    void handle(tenantId, botToken, body).catch((error) => {
      console.error(`${label} error:`, error)
    })
  } catch (error) {
    console.error(`${label} error:`, error)
  }

  return c.json({ ok: true })
}

/**
 * "Take for review" tapped inside a homework widget card. Same rules as
 * POST /assignments/:id/take: reviewer role, tenant, per-reviewer course list,
 * and only a `waiting` assignment — claimed atomically so two reviewers tapping
 * at once can't both win. Telegram drops the query after 15s, so answer first
 * and refresh the cards afterwards.
 */
async function handleWidgetQuery(tenantId: string, botToken: string, query: any): Promise<void> {
  const queryId: string | undefined = query?.id
  if (!queryId) return
  const answer = (code: TakeAnswer) => answerWidgetQuery(botToken, queryId, code).catch(() => false)

  const data: string = typeof query.data === 'string' ? query.data : ''
  const fromId: number | undefined = query.from?.id
  if (!data.startsWith(TAKE_PREFIX) || !fromId) {
    await answer('err')
    return
  }
  const assignmentId = data.slice(TAKE_PREFIX.length)

  try {
    const staff = await prisma.staff.findFirst({
      where: { tenantId, isActive: true, metadata: { path: ['telegramChatId'], equals: fromId } },
    })
    if (!staff || !(staff.roles.includes('teacher') || staff.roles.includes('admin'))) {
      await answer('unlinked')
      return
    }

    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { project: { include: { course: true } } },
    })
    if (!assignment || assignment.project.course.tenantId !== tenantId) {
      await answer('gone')
      return
    }

    if (!staff.roles.includes('admin')) {
      const allowed = parseStaffMeta(staff.metadata).reviewCourseIds
      if (Array.isArray(allowed) && allowed.length > 0 && !allowed.includes(assignment.project.course.id)) {
        await answer('denied')
        return
      }
    }

    if (assignment.status === 'on_review' && assignment.reviewerId === staff.id) {
      await answer('ok') // idempotent re-tap
      return
    }

    const claimed = await prisma.assignment.updateMany({
      where: { id: assignmentId, status: 'waiting' },
      data: { reviewerId: staff.id, status: 'on_review' },
    })
    if (claimed.count === 0) {
      await answer(assignment.status === 'on_review' ? 'taken' : 'gone')
      return
    }

    await answer('ok')

    const student = await prisma.student.findUnique({
      where: { id: assignment.studentId },
      select: { firstName: true, lastName: true, email: true },
    })
    if (!student) return
    const meta = parseStaffMeta(staff.metadata)
    await notifyHomeworkUpdate(tenantId, {
      studentName: `${student.firstName || ''} ${student.lastName || ''}`.trim(),
      studentEmail: student.email,
      projectTitle: assignment.project.title,
      courseTitle: assignment.project.course.title,
      courseId: assignment.project.course.id,
      assignmentId,
      event: {
        type: 'taken',
        takenBy: `${staff.firstName || ''} ${staff.lastName || ''}`.trim() || staff.email,
        takenByUsername: typeof meta.telegramUsername === 'string' ? meta.telegramUsername : undefined,
      },
    })
  } catch (error) {
    console.error('Widget take error:', error)
    await answer('err')
  }
}

// ──────────────────────────────────────────────────
// Main bot webhook — homework notifications + /start linking
// ──────────────────────────────────────────────────
webhook.post('/telegram/:tenantId', (c) =>
  acceptTelegramUpdate(c, getBotToken, handleMainBotUpdate, 'Telegram webhook')
)

/** Main bot update: homework notifications + /start linking. Runs after the webhook has already been acknowledged. */
async function handleMainBotUpdate(tenantId: string, botToken: string, body: any): Promise<void> {
  if (body?.widget_query) {
    await handleWidgetQuery(tenantId, botToken, body.widget_query)
    return
  }

  const message = body?.message
  if (!message?.text || !message?.chat?.id) {
    return
  }

  const text: string = message.text
  const chatId: number = message.chat.id

  // Handle /pending — list reviews pending for this reviewer
  if (text === '/pending' || text.startsWith('/pending ')) {
    const locale = await getTenantLocale(tenantId)
    const m = t(locale)

    const staff = await prisma.staff.findFirst({
      where: {
        tenantId,
        isActive: true,
        metadata: { path: ['telegramChatId'], equals: chatId },
      },
      select: { id: true, roles: true, metadata: true },
    })

    if (!staff) {
      await sendMessage(botToken, chatId, m.pendingNotLinked)
      return
    }

    // Lazy-sync username (usernames can change)
    const meta = parseStaffMeta(staff.metadata)
    const tgUsername: string | undefined = message.from?.username
    if (tgUsername && meta.telegramUsername !== tgUsername) {
      await prisma.staff.update({
        where: { id: staff.id },
        data: { metadata: { ...meta, telegramUsername: tgUsername } },
      })
    }

    const isAdmin = Array.isArray(staff.roles) && staff.roles.includes('admin')
    const reviewCourseIds = Array.isArray(meta.reviewCourseIds) ? meta.reviewCourseIds as number[] : null

    const pendingTenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { metadata: true } })
    const tz = resolveTimezone(meta, parseTenantMetadata(pendingTenant?.metadata))

    const includeInfo = {
      student: { select: { firstName: true, lastName: true, email: true } },
      project: { select: { title: true, course: { select: { id: true, title: true, tenantId: true } } } },
    } as const

    const [mine, free] = await Promise.all([
      prisma.assignment.findMany({
        where: {
          reviewerId: staff.id,
          status: { in: ['waiting', 'on_review'] },
          project: { course: { tenantId } },
        },
        include: includeInfo,
        orderBy: { submittedAt: 'asc' },
        take: 30,
      }),
      prisma.assignment.findMany({
        where: {
          reviewerId: null,
          status: 'waiting',
          project: {
            course: {
              tenantId,
              ...(!isAdmin && reviewCourseIds && reviewCourseIds.length > 0
                ? { id: { in: reviewCourseIds } }
                : {}),
            },
          },
        },
        include: includeInfo,
        orderBy: { submittedAt: 'asc' },
        take: 30,
      }),
    ])

    const fmtAssignment = (a: typeof mine[number], idx: number): string => {
      const student = a.student
      const studentName = [student.firstName, student.lastName].filter(Boolean).join(' ') || student.email
      const link = `${env.APP_URL}/review/${a.id}`
      const date = formatDateInTz(a.submittedAt.toISOString(), tz, true)
      return `${idx + 1}. <a href="${link}">${escapeHtml(studentName)}</a> — ${escapeHtml(a.project.title)} · <i>${escapeHtml(a.project.course.title)}</i> · ${date}`
    }

    let reply = ''
    reply += `<b>👤 ${m.pendingMine} (${mine.length})</b>\n`
    reply += mine.length > 0 ? mine.map(fmtAssignment).join('\n') : `<i>${m.pendingEmpty}</i>`
    reply += `\n\n<b>🆓 ${m.pendingFree} (${free.length})</b>\n`
    reply += free.length > 0 ? free.map(fmtAssignment).join('\n') : `<i>${m.pendingEmpty}</i>`

    await sendMessage(botToken, chatId, reply)
    return
  }

  // Handle /start (with or without link token)
  if (text === '/start' || text.startsWith('/start ')) {
    const linkToken = text.startsWith('/start ') ? text.slice(7).trim() : ''

    const [locale, staffMembers, students] = await Promise.all([
      getTenantLocale(tenantId),
      prisma.staff.findMany({
        where: { tenantId },
        select: { id: true, metadata: true, firstName: true, email: true },
      }),
      prisma.student.findMany({
        where: { tenantId },
        select: { id: true, metadata: true, firstName: true, email: true },
      }),
    ])

    const m = t(locale)
    const now = new Date()

    // Collect all pending (non-expired) link records
    type PendingRecord = {
      type: 'staff' | 'student'
      id: string
      token: string
      meta: Record<string, unknown>
      name: string
    }
    const pending: PendingRecord[] = []

    for (const s of staffMembers) {
      const meta = parseStaffMeta(s.metadata)
      if (meta.telegramLinkToken && (!meta.telegramLinkExpiresAt || new Date(meta.telegramLinkExpiresAt) > now)) {
        pending.push({ type: 'staff', id: s.id, token: meta.telegramLinkToken, meta, name: s.firstName || s.email })
      }
    }
    for (const st of students) {
      const meta = parseStudentMeta(st.metadata)
      if (meta.telegramLinkToken && (!meta.telegramLinkExpiresAt || new Date(meta.telegramLinkExpiresAt) > now)) {
        pending.push({ type: 'student', id: st.id, token: meta.telegramLinkToken, meta, name: st.firstName || st.email })
      }
    }

    // Find matching record: by exact token, or auto-match if bare /start and exactly one pending
    let match: PendingRecord | undefined
    if (linkToken) {
      match = pending.find((p) => p.token === linkToken)
      if (!match) {
        // Token provided but not found — check if it was expired
        const allStaffTokens = staffMembers.map((s) => parseStaffMeta(s.metadata)).filter((m) => m.telegramLinkToken === linkToken)
        const allStudentTokens = students.map((s) => parseStudentMeta(s.metadata)).filter((m) => m.telegramLinkToken === linkToken)
        if (allStaffTokens.length > 0 || allStudentTokens.length > 0) {
          await sendMessage(botToken, chatId, m.linkExpired)
        } else {
          await sendMessage(botToken, chatId, m.linkInvalid)
        }
        return
      }
    } else if (pending.length === 1) {
      // Bare /start with exactly one pending link — auto-match
      match = pending[0]
    } else {
      // Bare /start, zero or multiple pending — ask to copy command
      await sendMessage(botToken, chatId, m.bareStart)
      return
    }

    // Save chatId + username, clean up tokens
    const tgUsername: string | undefined = message.from?.username
    const { telegramLinkToken, telegramLinkExpiresAt, ...rest } = match!.meta as Record<string, unknown> & {
      telegramLinkToken?: string
      telegramLinkExpiresAt?: string
    }
    const updateData = {
      metadata: {
        ...rest,
        telegramChatId: chatId,
        ...(tgUsername ? { telegramUsername: tgUsername } : {}),
      },
    }

    if (match!.type === 'staff') {
      await prisma.staff.update({ where: { id: match!.id }, data: updateData })
    } else {
      await prisma.student.update({ where: { id: match!.id }, data: updateData })
    }

    // Also link the other record (staff/student) if same email has a pending token
    const matchEmail = match!.type === 'staff'
      ? staffMembers.find((s) => s.id === match!.id)?.email
      : students.find((s) => s.id === match!.id)?.email
    if (matchEmail) {
      const otherPending = pending.find((p) => p.type !== match!.type && p.id !== match!.id &&
        ((p.type === 'staff' && staffMembers.find((s) => s.id === p.id)?.email === matchEmail) ||
         (p.type === 'student' && students.find((s) => s.id === p.id)?.email === matchEmail)))
      if (otherPending) {
        const { telegramLinkToken: _t, telegramLinkExpiresAt: _e, ...otherRest } = otherPending.meta as Record<string, unknown> & {
          telegramLinkToken?: string
          telegramLinkExpiresAt?: string
        }
        const otherUpdate = {
          metadata: {
            ...otherRest,
            telegramChatId: chatId,
            ...(tgUsername ? { telegramUsername: tgUsername } : {}),
          },
        }
        if (otherPending.type === 'staff') {
          await prisma.staff.update({ where: { id: otherPending.id }, data: otherUpdate })
        } else {
          await prisma.student.update({ where: { id: otherPending.id }, data: otherUpdate })
        }
      }
    }

    await sendMessage(botToken, chatId, m.connected(match!.name))
  }
}

// ──────────────────────────────────────────────────
// Support bot webhook — student ↔ admin chat
// ──────────────────────────────────────────────────
webhook.post('/telegram-support/:tenantId', (c) =>
  acceptTelegramUpdate(c, getSupportBotToken, handleSupportBotUpdate, 'Support bot webhook')
)

/** Support bot update: student ↔ admin chat. Runs after the webhook has already been acknowledged. */
async function handleSupportBotUpdate(tenantId: string, botToken: string, body: any): Promise<void> {
  if (body?.edited_message) {
    await handleAdminReplyEdit(botToken, tenantId, body.edited_message)
    return
  }

  const message = body?.message
  if (!message?.chat?.id) {
    return
  }

  const text: string = message.text || message.caption || ''
  const chatId: number = message.chat.id
  const hasMedia = !!(message.photo || message.document || message.voice || message.video || message.video_note || message.sticker || message.audio || message.animation)

  // --- /bans command: list all banned conversations ---
  if (text.trim() === '/bans') {
    const banned = await prisma.supportConversation.findMany({
      where: { tenantId, status: 'banned' },
      select: {
        id: true,
        visitorName: true,
        telegramChatId: true,
        student: { select: { firstName: true, lastName: true, email: true } },
        updatedAt: true,
      },
      orderBy: { updatedAt: 'desc' },
    })

    if (banned.length === 0) {
      await sendMessage(botToken, chatId, 'Заблокированных нет.')
      return
    }

    const bansTenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { metadata: true } })
    const bansTz = resolveTimezone(null, parseTenantMetadata(bansTenant?.metadata))

    // Fetch ban reasons (last system message per conversation)
    const banMessages = await prisma.supportMessage.findMany({
      where: {
        conversationId: { in: banned.map((b) => b.id) },
        sender: 'system',
        text: { startsWith: 'ban' },
      },
      orderBy: { createdAt: 'desc' },
      select: { conversationId: true, text: true },
    })
    const reasonMap = new Map<string, string>()
    for (const m of banMessages) {
      if (!reasonMap.has(m.conversationId)) {
        const reason = m.text.startsWith('ban: ') ? m.text.slice(5) : ''
        if (reason) reasonMap.set(m.conversationId, reason)
      }
    }

    let list = `🚫 <b>Заблокированные (${banned.length})</b>\n\n`
    for (const b of banned) {
      let name: string
      if (b.student) {
        const fullName = [b.student.firstName, b.student.lastName].filter(Boolean).join(' ')
        name = fullName && fullName !== b.student.email
          ? `${fullName} (${b.student.email})`
          : b.student.email
      } else {
        name = b.visitorName || `tg:${b.telegramChatId}`
      }
      // date-only line; reuse the tz formatter (DD.MM.YYYY) and drop the time part
      const date = formatDateInTz(b.updatedAt.toISOString(), bansTz).split(',')[0]
      const reason = reasonMap.get(b.id)
      list += `• ${escapeHtml(name)} — ${date}`
      if (reason) list += ` (${escapeHtml(reason)})`
      list += '\n'
    }

    await sendMessage(botToken, chatId, list)
    return
  }

  // --- /ban and /unban commands ---
  const trimmedText = text.trim()
  const isBanCmd = trimmedText === '/ban' || trimmedText.startsWith('/ban ')
  const isUnbanCmd = trimmedText === '/unban'
  if ((isBanCmd || isUnbanCmd) && message.reply_to_message?.message_id) {
    const isBan = isBanCmd
    const banReason = isBan ? trimmedText.slice(4).trim() : ''
    const originalMsgId = message.reply_to_message.message_id

    const originalMessage = await prisma.supportMessage.findFirst({
      where: { telegramMsgId: originalMsgId },
      select: {
        conversationId: true,
        conversation: {
          select: {
            tenantId: true,
            visitorName: true,
            student: { select: { firstName: true, lastName: true, email: true } },
          },
        },
      },
    })

    if (originalMessage && originalMessage.conversation.tenantId === tenantId) {
      await prisma.supportConversation.update({
        where: { id: originalMessage.conversationId },
        data: { status: isBan ? 'banned' : 'open' },
      })

      // Save ban/unban as system message (reason is preserved for /bans list)
      if (isBan) {
        await prisma.supportMessage.create({
          data: {
            conversationId: originalMessage.conversationId,
            sender: 'system',
            text: banReason ? `ban: ${banReason}` : 'ban',
          },
        })
      }

      const conv = originalMessage.conversation
      let personLabel: string
      if (conv.student) {
        const name = [conv.student.firstName, conv.student.lastName].filter(Boolean).join(' ')
        personLabel = name || conv.student.email
      } else {
        personLabel = conv.visitorName || 'Анонимный посетитель'
      }

      let confirmText: string
      if (isBan) {
        confirmText = `🚫 <b>${escapeHtml(personLabel)}</b> заблокирован.`
        if (banReason) confirmText += ` Причина: ${escapeHtml(banReason)}`
      } else {
        confirmText = `✅ <b>${escapeHtml(personLabel)}</b> разблокирован.`
      }
      await sendMessage(botToken, chatId, confirmText)
    } else {
      await sendMessage(botToken, chatId, 'Не удалось найти диалог для этого сообщения.')
    }

    return
  }

  // --- /history command: show full conversation when replying to a forwarded message ---
  if (text.trim() === '/history' && message.reply_to_message?.message_id) {
    const originalMsgId = message.reply_to_message.message_id

    const originalMessage = await prisma.supportMessage.findFirst({
      where: { telegramMsgId: originalMsgId },
      select: {
        conversationId: true,
        conversation: {
          select: {
            studentId: true,
            tenantId: true,
            visitorName: true,
            student: { select: { firstName: true, lastName: true, email: true } },
          },
        },
      },
    })

    if (originalMessage && originalMessage.conversation.tenantId === tenantId) {
      const conv = originalMessage.conversation
      let personLabel: string
      if (conv.student) {
        const name = [conv.student.firstName, conv.student.lastName].filter(Boolean).join(' ')
        personLabel = name && name !== conv.student.email
          ? `${name} (${conv.student.email})`
          : conv.student.email
      } else {
        personLabel = conv.visitorName || 'Анонимный посетитель'
      }

      const allMessages = await prisma.supportMessage.findMany({
        where: { conversationId: originalMessage.conversationId },
        select: { sender: true, text: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      })

      if (allMessages.length === 0) {
        await sendMessage(botToken, chatId, 'Нет сообщений в этом диалоге.')
        return
      }

      const historyTenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { metadata: true } })
      const historyTz = resolveTimezone(null, parseTenantMetadata(historyTenant?.metadata))

      // Format conversation history
      let history = `📋 <b>Диалог с ${escapeHtml(personLabel)}</b>\n`
      history += `<i>${allMessages.length} сообщ.</i>\n\n`

      for (const msg of allMessages) {
        const time = formatDateInTz(msg.createdAt.toISOString(), historyTz, true)
        const prefix = msg.sender === 'student' ? '👤' : '💬'
        history += `${prefix} <i>${time}</i>\n${escapeHtml(msg.text)}\n\n`
      }

      // Telegram limit is 4096 chars — split if needed
      const MAX_LEN = 4000
      if (history.length <= MAX_LEN) {
        await sendMessage(botToken, chatId, history)
      } else {
        // Send in chunks, splitting on double newline boundaries
        let remaining = history
        while (remaining.length > 0) {
          if (remaining.length <= MAX_LEN) {
            await sendMessage(botToken, chatId, remaining)
            break
          }
          let cutIdx = remaining.lastIndexOf('\n\n', MAX_LEN)
          if (cutIdx <= 0) cutIdx = MAX_LEN
          await sendMessage(botToken, chatId, remaining.slice(0, cutIdx))
          remaining = remaining.slice(cutIdx).replace(/^\n+/, '')
        }
      }

      return
    }

    await sendMessage(botToken, chatId, 'Не удалось найти диалог для этого сообщения.')
    return
  }

  // --- Admin reply to forwarded support message ---
  if (message.reply_to_message?.message_id) {
    const originalMsgId = message.reply_to_message.message_id

    const originalMessage = await prisma.supportMessage.findFirst({
      where: { telegramMsgId: originalMsgId },
      select: {
        conversationId: true,
        conversation: { select: { studentId: true, tenantId: true, telegramChatId: true, sessionId: true } },
      },
    })

    if (originalMessage && originalMessage.conversation.tenantId === tenantId) {
      // Try to extract image (photo or image-document) and upload to S3
      const { media, failed: imageNotSaved, fileId: imageFileId } = hasMedia
        ? await storeTelegramImage(botToken, message, tenantId, originalMessage.conversationId)
        : { media: null, failed: false, fileId: null }

      // text (caption) may be empty; placeholder only if media exists but isn't an image we stored.
      // The student still gets the photo (re-sent by file_id below) — only the web copy is missing.
      const adminText = imageNotSaved
        ? [text, IMAGE_NOT_SAVED_NOTE].filter(Boolean).join('\n\n')
        : text || (hasMedia && !media ? '[вложение]' : '')
      if (!adminText && !media) return

      const savedReply = await prisma.supportMessage.create({
        data: {
          conversationId: originalMessage.conversationId,
          sender: 'admin',
          text: adminText,
          mediaUrl: media?.mediaUrl ?? null,
          mediaType: media?.mediaType ?? null,
          adminTgMsgId: message.message_id,
        },
        select: { id: true },
      })

      await prisma.supportConversation.update({
        where: { id: originalMessage.conversationId },
        data: { updatedAt: new Date() },
      })

      const supportName = await getSupportName(tenantId)
      const header = supportReplyHeader(supportName)
      const captionText = text ? `${header}\n\n${escapeHtml(text)}` : header
      const replyText = text ? `${header}\n\n${escapeHtml(text)}` : ''

      // Conversation started in VK — deliver the reply there instead. VK has
      // no HTML formatting, so send plain text signed with the operator's name.
      const vkPeerId = vkPeerIdFromSession(originalMessage.conversation.sessionId)
      if (vkPeerId !== null) {
        const vkConfig = await getVkConfig(tenantId)
        if (vkConfig) {
          await sendVkMessage(vkConfig.groupToken, vkPeerId, formatVkReply(text, supportName))
        }
        return
      }

      const studentChatId = await resolveStudentSupportChatId(originalMessage.conversation)

      if (studentChatId) {
        let deliveredTgMsgId: number | null = null
        if (imageFileId) {
          // Use Telegram's own file_id (not the S3 URL) — the same bot can re-send
          // it without downloading anything. Avoids depending on S3 being publicly
          // reachable from Telegram's servers, and still works when storing it failed.
          deliveredTgMsgId = await sendPhoto(botToken, studentChatId, imageFileId, captionText).catch(() => null)
          // Belt-and-suspenders: if file_id delivery failed (e.g. expired), still
          // send the caption text so the student isn't left with nothing.
          if (!deliveredTgMsgId && replyText) {
            deliveredTgMsgId = await sendMessageWithId(botToken, studentChatId, replyText).catch(() => null)
          }
        } else if (replyText) {
          deliveredTgMsgId = await sendMessageWithId(botToken, studentChatId, replyText).catch(() => null)
        }

        if (deliveredTgMsgId) {
          await prisma.supportMessage.update({
            where: { id: savedReply.id },
            data: { deliveredTgMsgId },
          })
        }
      }

      return
    }
  }

  // --- /start (with or without deep link payload) — link student to support bot ---
  if (message.text && (text === '/start' || text.startsWith('/start '))) {
    // Auto-link: find student whose telegramChatId matches (already linked via main bot)
    const student = await prisma.student.findFirst({
      where: {
        tenantId,
        metadata: { path: ['telegramChatId'], equals: chatId },
      },
      select: { id: true, firstName: true, email: true, metadata: true },
    })

    const locale = await getTenantLocale(tenantId)
    const m = t(locale)

    if (student) {
      // Save support bot chatId (may differ from main bot chatId, but for same user it's the same)
      const meta = parseStudentMeta(student.metadata)
      if (!meta.supportBotChatId || meta.supportBotChatId !== chatId) {
        await prisma.student.update({
          where: { id: student.id },
          data: { metadata: { ...meta, supportBotChatId: chatId } },
        })
      }

      const name = student.firstName || student.email
      await sendMessage(botToken, chatId, m.supportWelcome(name))
    } else {
      // Not linked — still welcome, they can write without an account
      const fromName = message.from?.first_name || 'друг'
      await sendMessage(botToken, chatId, m.supportWelcome(fromName))
    }

    return
  }

  // --- Student sends a support message ---
  if (message.chat.type !== 'private') {
    return
  }

  // Ignore empty messages (no text, no caption, no media)
  if (!text && !hasMedia) {
    return
  }

  // Find student by supportBotChatId first, then by telegramChatId
  let student = await prisma.student.findFirst({
    where: {
      tenantId,
      metadata: { path: ['supportBotChatId'], equals: chatId },
    },
    select: { id: true, firstName: true, lastName: true, email: true },
  })

  if (!student) {
    // Fallback: maybe they linked main bot but haven't sent /start to support bot yet
    student = await prisma.student.findFirst({
      where: {
        tenantId,
        metadata: { path: ['telegramChatId'], equals: chatId },
      },
      select: { id: true, firstName: true, lastName: true, email: true },
    })

    // Auto-link supportBotChatId
    if (student) {
      const fullStudent = await prisma.student.findUnique({
        where: { id: student.id },
        select: { metadata: true },
      })
      const meta = parseStudentMeta(fullStudent?.metadata)
      await prisma.student.update({
        where: { id: student.id },
        data: { metadata: { ...meta, supportBotChatId: chatId } },
      })
    }
  }

  // Find or create conversation
  let conversation: any
  if (student) {
    conversation = await prisma.supportConversation.findUnique({
      where: { studentId: student.id },
    })
    if (!conversation) {
      conversation = await prisma.supportConversation.create({
        data: { tenantId, studentId: student.id },
      })
    }
  } else {
    // Anonymous Telegram user — use sessionId based on chatId
    const picked = await pickTenantSession(`tg-${chatId}`, tenantId, (sessionId) =>
      prisma.supportConversation.findUnique({ where: { sessionId } }),
    )
    const sessionId = picked.sessionId
    conversation = picked.conversation
    if (!conversation) {
      const fromUser = message.from
      const visitorName = [fromUser?.first_name, fromUser?.last_name].filter(Boolean).join(' ') || null
      conversation = await prisma.supportConversation.create({
        data: { tenantId, sessionId, visitorName, telegramChatId: chatId },
      })
    } else if (!conversation.telegramChatId) {
      await prisma.supportConversation.update({
        where: { id: conversation.id },
        data: { telegramChatId: chatId },
      })
      conversation.telegramChatId = chatId
    }
  }

  // Silently ignore banned conversations
  if (conversation.status === 'banned') {
    return
  }

  // Try to extract image (photo or image-document) and upload to S3
  const { media, failed: imageNotSaved } = hasMedia
    ? await storeTelegramImage(botToken, message, tenantId, conversation.id)
    : { media: null, failed: false }

  // Save message (text + optional media). An image we couldn't store gets an
  // explicit note so the web chat doesn't pass it off as a text-only message;
  // other non-image media keeps the generic placeholder.
  const dbText = imageNotSaved
    ? [text, IMAGE_NOT_SAVED_NOTE].filter(Boolean).join('\n\n')
    : text || (hasMedia && !media ? '[вложение]' : '')
  const supportMessage = await prisma.supportMessage.create({
    data: {
      conversationId: conversation.id,
      sender: 'student',
      text: dbText,
      mediaUrl: media?.mediaUrl ?? null,
      mediaType: media?.mediaType ?? null,
    },
    select: { id: true },
  })

  // Forward to admin's support chat (using support bot)
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { metadata: true },
  })
  const tenantMeta = parseTenantMetadata(tenant?.metadata)
  const supportChatId = tenantMeta.telegram?.supportChatId

  if (supportChatId) {
    const fromUser = message.from
    const tgUserId = fromUser?.id
    const tgUsername = fromUser?.username

    let label: string
    if (student) {
      const studentName = [student.firstName, student.lastName].filter(Boolean).join(' ') || student.email
      label = studentName !== student.email
        ? `${escapeHtml(studentName)} (${escapeHtml(student.email)})`
        : escapeHtml(student.email)
    } else {
      const tgName = [fromUser?.first_name, fromUser?.last_name].filter(Boolean).join(' ') || 'Telegram user'
      label = `📱 ${escapeHtml(tgName)}`
    }

    // Clickable link to sender's Telegram profile
    let profileLink = ''
    if (tgUsername) {
      profileLink = `\n👤 <a href="https://t.me/${escapeHtml(tgUsername)}">@${escapeHtml(tgUsername)}</a>`
    } else if (tgUserId) {
      profileLink = `\n👤 <a href="tg://user?id=${tgUserId}">Профиль</a>`
    }

    let telegramMsgId: number | null = null

    if (hasMedia) {
      // Send header label first, then forward original message with media.
      // The forward shows the photo here regardless; the warning is about the web chat.
      const notSavedLine = imageNotSaved ? '\n⚠️ Фото не сохранилось — в веб-чате его не будет' : ''
      const headerText = `💬 <b>${label}</b>${profileLink}\n📱 Telegram${notSavedLine}`
      await sendMessage(botToken, supportChatId, headerText)

      // Forward original message so admin sees the actual photo/document/voice/etc.
      telegramMsgId = await forwardMessage(botToken, supportChatId, chatId, message.message_id)
    } else {
      // Text-only: current behavior — formatted message
      const telegramText = `💬 <b>${label}</b>${profileLink}\n📱 Telegram\n\n${escapeHtml(text)}`
      telegramMsgId = await sendMessageWithId(botToken, supportChatId, telegramText)
    }

    if (telegramMsgId) {
      await prisma.supportMessage.update({
        where: { id: supportMessage.id },
        data: { telegramMsgId },
      })
    }
  }
}

/**
 * VK Callback API — community messages join the support chat as a third channel.
 *
 * VK expects a bare "ok" body (not JSON) for every event, and the confirmation
 * string verbatim during setup. Anything else makes VK disable the callback.
 */
webhook.post('/vk/:tenantId', async (c) => {
  const tenantId = c.req.param('tenantId')

  try {
    const config = await getVkConfig(tenantId)
    if (!config) return c.text('ok')

    const body = await c.req.json().catch(() => null)
    if (!body?.type) return c.text('ok')

    // Confirmation handshake — VK asks for this once when the callback is added
    if (body.type === 'confirmation') {
      return c.text(config.confirmationString || 'ok')
    }

    // Secret guards against anyone POSTing fake messages at this public route
    if (config.secret && body.secret !== config.secret) {
      return c.text('ok')
    }

    if (body.type !== 'message_new') return c.text('ok')

    // VK 5.x nests the message under object.message; older payloads put it directly
    const message = body.object?.message ?? body.object
    const peerId: number | undefined = message?.peer_id ?? message?.from_id
    if (!peerId) return c.text('ok')

    // Ignore the community's own outgoing messages, including our replies —
    // otherwise every answer bounces straight back into the support chat.
    if (message?.out === 1) return c.text('ok')

    const text: string = (message?.text || '').trim()
    const attachmentNote = describeVkAttachments(message?.attachments)
    const messageText = [text, attachmentNote].filter(Boolean).join('\n')
    if (!messageText) return c.text('ok')

    const picked = await pickTenantSession(vkSessionId(peerId), tenantId, (sid) =>
      prisma.supportConversation.findUnique({ where: { sessionId: sid } }),
    )
    const sessionId = picked.sessionId
    let conversation = picked.conversation

    if (!conversation) {
      const visitorName = await getVkUserName(config.groupToken, Number(message?.from_id ?? peerId))
      conversation = await prisma.supportConversation.create({
        data: {
          tenantId,
          sessionId,
          visitorName,
        },
      })
    }

    // Banned conversations are dropped silently, same as the other channels
    if (conversation.status === 'banned') return c.text('ok')

    const supportMessage = await prisma.supportMessage.create({
      data: {
        conversationId: conversation.id,
        sender: 'student',
        text: messageText,
      },
    })

    await prisma.supportConversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    })

    const displayName = conversation.visitorName || `VK id${peerId}`
    await forwardToTelegram(tenantId, conversation.id, supportMessage.id, {
      label: `🅥 ${displayName}`,
      text: messageText,
      pageUrl: `https://vk.com/gim${config.groupId ?? ''}?sel=${peerId}`,
      pageTitle: 'Открыть диалог в VK',
    })

    return c.text('ok')
  } catch (error) {
    console.error('VK webhook error:', error)
    // Still "ok" — a 500 makes VK retry and eventually disable the callback
    return c.text('ok')
  }
})

export default webhook

import { Hono, type Context } from 'hono'
import { prisma } from '../../lib/prisma'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { parseTenantMetadata, updateTenantMetadata } from '../../lib/metadata'
import { encrypt } from '../../lib/encryption'
import { env } from '../../config/env'
import { verifyBot, setWebhook, setCommands, deleteWebhook, getBotToken, getSupportBotToken, parseStaffMeta, parseStudentMeta, getTenantLocale, t, sendMessage } from '../../lib/telegram'
import { invalidateSupportConfigCache } from '../support'
import { nanoid } from 'nanoid'

type SettingsContext = { Variables: { user: UserContext } }

const telegram = new Hono<SettingsContext>()

/**
 * URL prefix Telegram delivers webhooks to; routes append `/telegram/<tenantId>`
 * or `/telegram-support/<tenantId>`. TELEGRAM_WEBHOOK_BASE_URL is the full
 * prefix and wins: when Telegram can't reach the API host directly (prod
 * receives webhooks through the egress relay's `/hook` ingress), the request
 * origin is a dead URL and re-saving a bot would silently cut off incoming
 * messages.
 */
function resolveWebhookBase(c: Context<SettingsContext>, webhookBaseUrl?: string): string {
  if (process.env.TELEGRAM_WEBHOOK_BASE_URL) {
    return process.env.TELEGRAM_WEBHOOK_BASE_URL.replace(/\/+$/, '')
  }
  if (webhookBaseUrl) return `${webhookBaseUrl.replace(/\/+$/, '')}/webhook`

  // Derive from X-Forwarded headers (behind proxy) or request URL
  const forwardedProto = c.req.header('x-forwarded-proto')
  const forwardedHost = c.req.header('x-forwarded-host')
  const origin = forwardedProto && forwardedHost
    ? `${forwardedProto}://${forwardedHost}`
    : new URL(c.req.url).origin
  return `${origin}/webhook`
}

// ============ ADMIN: BOT CONFIGURATION ============

// Get Telegram bot configuration status
telegram.get('/', requireAdmin, async (c) => {
  try {
    const user = c.get('user')

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    return c.json({
      configured: !!metadata.telegram?.botToken,
      botUsername: metadata.telegram?.botUsername || null,
    })
  } catch (error) {
    console.error('Error fetching Telegram config:', error)
    return c.json({ error: 'Failed to fetch Telegram configuration' }, 500)
  }
})

// Save Telegram bot token
telegram.post('/', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { botToken, webhookBaseUrl } = body as { botToken?: string; webhookBaseUrl?: string }

    if (!botToken || typeof botToken !== 'string' || !botToken.trim()) {
      return c.json({ error: 'Bot token is required' }, 400)
    }

    if (!env.ENCRYPTION_KEY) {
      return c.json({ error: 'ENCRYPTION_KEY not configured on server' }, 500)
    }

    // Verify bot token
    const botInfo = await verifyBot(botToken.trim())
    if (!botInfo) {
      return c.json({ error: 'Invalid bot token. Could not connect to Telegram.' }, 400)
    }

    // Try to set webhook (requires public HTTPS URL)
    const webhookBase = resolveWebhookBase(c, webhookBaseUrl)

    // Only set webhook if the URL is HTTPS (Telegram requires it)
    if (webhookBase.startsWith('https://')) {
      const webhookUrl = `${webhookBase}/telegram/${user.tenantId}`
      const locale = await getTenantLocale(user.tenantId)
      const m = t(locale)
      const [webhookSet] = await Promise.all([
        setWebhook(botToken.trim(), webhookUrl),
        setCommands(botToken.trim(), [
          { command: 'pending', description: m.pendingCommandDesc },
        ]),
      ])
      if (!webhookSet) {
        console.warn('Failed to set Telegram webhook at:', webhookUrl)
      }
    } else {
      console.warn('Skipping Telegram webhook setup: non-HTTPS origin:', webhookBase)
    }

    // Encrypt and save
    const encryptedToken = encrypt(botToken.trim(), env.ENCRYPTION_KEY)

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    // Merge: `telegram` also holds supportChatId, which this form doesn't manage
    const currentTelegram = parseTenantMetadata(tenant.metadata).telegram
    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          telegram: {
            ...currentTelegram,
            botToken: encryptedToken,
            botUsername: botInfo.username || '',
          },
        }),
      },
    })

    invalidateSupportConfigCache(user.tenantId)

    return c.json({
      message: 'Telegram bot configured successfully',
      botUsername: botInfo.username || '',
    })
  } catch (error) {
    console.error('Error saving Telegram config:', error)
    return c.json({ error: 'Failed to save Telegram configuration' }, 500)
  }
})

// Delete Telegram bot configuration
telegram.delete('/', requireAdmin, async (c) => {
  try {
    const user = c.get('user')

    // Try to remove webhook
    const botToken = await getBotToken(user.tenantId)
    if (botToken) {
      await deleteWebhook(botToken)
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    // Keep supportChatId — it belongs to the support chat, not to this bot
    const supportChatId = parseTenantMetadata(tenant.metadata).telegram?.supportChatId
    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          telegram: supportChatId ? { supportChatId } : undefined,
        }),
      },
    })

    // Clean up telegramChatId from all staff in this tenant
    const staffMembers = await prisma.staff.findMany({
      where: { tenantId: user.tenantId },
      select: { id: true, metadata: true },
    })
    for (const s of staffMembers) {
      const meta = parseStaffMeta(s.metadata)
      if (meta.telegramChatId || meta.telegramLinkToken) {
        const { telegramChatId, telegramLinkToken, telegramLinkExpiresAt, ...rest } = meta
        await prisma.staff.update({
          where: { id: s.id },
          data: { metadata: rest },
        })
      }
    }

    // Clean up telegramChatId from all students in this tenant
    const students = await prisma.student.findMany({
      where: { tenantId: user.tenantId },
      select: { id: true, metadata: true },
    })
    for (const s of students) {
      const meta = parseStudentMeta(s.metadata)
      if (meta.telegramChatId || meta.telegramLinkToken) {
        const { telegramChatId, telegramLinkToken, telegramLinkExpiresAt, ...rest } = meta
        await prisma.student.update({
          where: { id: s.id },
          data: { metadata: rest },
        })
      }
    }

    invalidateSupportConfigCache(user.tenantId)
    return c.json({ message: 'Telegram configuration deleted successfully' })
  } catch (error) {
    console.error('Error deleting Telegram config:', error)
    return c.json({ error: 'Failed to delete Telegram configuration' }, 500)
  }
})

// ============ ADMIN: SUPPORT BOT CONFIGURATION ============

/** Telegram chat of the admin making the request, if they linked the notification bot */
async function getOwnTelegramChatId(user: UserContext): Promise<number | null> {
  if (user.type !== 'staff') return null
  const staff = await prisma.staff.findUnique({
    where: { id: user.userId },
    select: { metadata: true },
  })
  const chatId = parseStaffMeta(staff?.metadata).telegramChatId
  return chatId ? Number(chatId) : null
}

// Get support bot config status
telegram.get('/support-bot', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })
    if (!tenant) return c.json({ error: 'Tenant not found' }, 404)

    const metadata = parseTenantMetadata(tenant.metadata)
    return c.json({
      configured: !!metadata.supportBot?.botToken,
      botUsername: metadata.supportBot?.botUsername || null,
      supportChatId: metadata.telegram?.supportChatId ?? null,
      ownChatId: await getOwnTelegramChatId(user),
    })
  } catch (error) {
    console.error('Error fetching support bot config:', error)
    return c.json({ error: 'Failed to fetch support bot configuration' }, 500)
  }
})

// Save support bot token
telegram.post('/support-bot', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { botToken, webhookBaseUrl } = body as { botToken?: string; webhookBaseUrl?: string }

    if (!botToken || typeof botToken !== 'string' || !botToken.trim()) {
      return c.json({ error: 'Bot token is required' }, 400)
    }

    if (!env.ENCRYPTION_KEY) {
      return c.json({ error: 'ENCRYPTION_KEY not configured on server' }, 500)
    }

    const botInfo = await verifyBot(botToken.trim())
    if (!botInfo) {
      return c.json({ error: 'Invalid bot token. Could not connect to Telegram.' }, 400)
    }

    // Set webhook for support bot
    const webhookBase = resolveWebhookBase(c, webhookBaseUrl)

    if (webhookBase.startsWith('https://')) {
      const webhookUrl = `${webhookBase}/telegram-support/${user.tenantId}`
      const [webhookSet] = await Promise.all([
        setWebhook(botToken.trim(), webhookUrl),
        setCommands(botToken.trim(), [
          { command: 'history', description: 'Показать диалог (реплай на сообщение)' },
          { command: 'bans', description: 'Список заблокированных' },
          { command: 'ban', description: 'Заблокировать (реплай на сообщение)' },
          { command: 'unban', description: 'Разблокировать (реплай на сообщение)' },
        ]),
      ])
      if (!webhookSet) {
        console.warn('Failed to set support bot webhook at:', webhookUrl)
      }
    }

    const encryptedToken = encrypt(botToken.trim(), env.ENCRYPTION_KEY)

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })
    if (!tenant) return c.json({ error: 'Tenant not found' }, 404)

    // Without a support chat the widget stays hidden — default it to the admin
    // who is setting the bot up, when they've linked their Telegram
    const currentTelegram = parseTenantMetadata(tenant.metadata).telegram
    const ownChatId = currentTelegram?.supportChatId ? null : await getOwnTelegramChatId(user)

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          supportBot: {
            botToken: encryptedToken,
            botUsername: botInfo.username || '',
          },
          ...(ownChatId ? { telegram: { ...currentTelegram, supportChatId: ownChatId } } : {}),
        }),
      },
    })
    invalidateSupportConfigCache(user.tenantId)

    return c.json({
      message: 'Support bot configured successfully',
      botUsername: botInfo.username || '',
      supportChatId: currentTelegram?.supportChatId ?? ownChatId,
    })
  } catch (error) {
    console.error('Error saving support bot config:', error)
    return c.json({ error: 'Failed to save support bot configuration' }, 500)
  }
})

// Set the chat support requests are forwarded to (null clears it)
telegram.put('/support-chat', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json().catch(() => ({}))
    const raw = (body as { supportChatId?: unknown }).supportChatId
    const value = raw === null || raw === undefined ? '' : String(raw).trim()

    if (value && !/^-?\d{1,20}$/.test(value)) {
      return c.json({ error: 'invalid_chat_id' }, 400)
    }
    const supportChatId = value ? Number(value) : null

    // Prove the bot can actually write there — a wrong id or a chat that never
    // pressed /start would otherwise swallow every support request silently
    if (supportChatId) {
      const botToken = await getSupportBotToken(user.tenantId) || await getBotToken(user.tenantId)
      if (botToken) {
        const locale = await getTenantLocale(user.tenantId)
        const text = locale === 'ru'
          ? '✅ Сюда будут приходить обращения в поддержку'
          : '✅ Support requests will arrive in this chat'
        const sent = await sendMessage(botToken, supportChatId, text).catch(() => false)
        if (!sent) return c.json({ error: 'chat_unreachable' }, 400)
      }
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })
    if (!tenant) return c.json({ error: 'Tenant not found' }, 404)

    const { supportChatId: _previous, ...restTelegram } = parseTenantMetadata(tenant.metadata).telegram ?? {}
    const nextTelegram = supportChatId ? { ...restTelegram, supportChatId } : restTelegram

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          telegram: Object.keys(nextTelegram).length > 0 ? nextTelegram : undefined,
        }),
      },
    })
    invalidateSupportConfigCache(user.tenantId)

    return c.json({ supportChatId })
  } catch (error) {
    console.error('Error saving support chat:', error)
    return c.json({ error: 'Failed to save support chat' }, 500)
  }
})

// Delete support bot configuration
telegram.delete('/support-bot', requireAdmin, async (c) => {
  try {
    const user = c.get('user')

    const supportBotToken = await getSupportBotToken(user.tenantId)
    if (supportBotToken) {
      await deleteWebhook(supportBotToken)
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })
    if (!tenant) return c.json({ error: 'Tenant not found' }, 404)

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          supportBot: undefined,
        }),
      },
    })

    // Clean up supportBotChatId from all students in this tenant (batch)
    await prisma.$executeRaw`
      UPDATE students
      SET metadata = metadata - 'supportBotChatId'
      WHERE tenant_id = ${user.tenantId}::uuid
        AND metadata ? 'supportBotChatId'
    `

    invalidateSupportConfigCache(user.tenantId)
    return c.json({ message: 'Support bot configuration deleted successfully' })
  } catch (error) {
    console.error('Error deleting support bot config:', error)
    return c.json({ error: 'Failed to delete support bot configuration' }, 500)
  }
})

// ============ USER: LINK/UNLINK TELEGRAM (works for both staff and students) ============

// Helper: find user's staff and student records
async function findUserRecords(tenantId: string, email: string) {
  const [staff, student] = await Promise.all([
    prisma.staff.findFirst({
      where: { tenantId, email },
      select: { id: true, metadata: true },
    }),
    prisma.student.findFirst({
      where: { tenantId, email },
      select: { id: true, metadata: true },
    }),
  ])
  return { staff, student }
}

// Helper: save link token to both staff and student records
async function saveLinkToken(
  staff: { id: string; metadata: unknown } | null,
  student: { id: string; metadata: unknown } | null,
  linkToken: string,
  expiresAt: string
) {
  const promises: Promise<unknown>[] = []

  if (staff) {
    const meta = parseStaffMeta(staff.metadata)
    promises.push(prisma.staff.update({
      where: { id: staff.id },
      data: {
        metadata: { ...meta, telegramLinkToken: linkToken, telegramLinkExpiresAt: expiresAt },
      },
    }))
  }

  if (student) {
    const meta = parseStudentMeta(student.metadata)
    promises.push(prisma.student.update({
      where: { id: student.id },
      data: {
        metadata: { ...meta, telegramLinkToken: linkToken, telegramLinkExpiresAt: expiresAt },
      },
    }))
  }

  await Promise.all(promises)
}

// Helper: remove chatId from both staff and student records
async function removeChatId(
  staff: { id: string; metadata: unknown } | null,
  student: { id: string; metadata: unknown } | null,
) {
  const promises: Promise<unknown>[] = []

  if (staff) {
    const { telegramChatId, telegramLinkToken, telegramLinkExpiresAt, ...rest } = parseStaffMeta(staff.metadata)
    promises.push(prisma.staff.update({
      where: { id: staff.id },
      data: { metadata: rest },
    }))
  }

  if (student) {
    const { telegramChatId, telegramLinkToken, telegramLinkExpiresAt, ...rest } = parseStudentMeta(student.metadata)
    promises.push(prisma.student.update({
      where: { id: student.id },
      data: { metadata: rest },
    }))
  }

  await Promise.all(promises)
}

// Generate Telegram link for current user
telegram.post('/link', async (c) => {
  try {
    const user = c.get('user')

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const tenantMeta = parseTenantMetadata(tenant.metadata)
    if (!tenantMeta.telegram?.botToken || !tenantMeta.telegram?.botUsername) {
      return c.json({ error: 'Telegram bot is not configured' }, 400)
    }

    const { staff, student } = await findUserRecords(user.tenantId, user.email)

    if (!staff && !student) {
      return c.json({ error: 'User not found' }, 404)
    }

    const linkToken = nanoid(32)
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()

    await saveLinkToken(staff, student, linkToken, expiresAt)

    const deepLink = `https://t.me/${tenantMeta.telegram.botUsername}?start=${linkToken}`

    return c.json({ deepLink, expiresAt })
  } catch (error) {
    console.error('Error generating Telegram link:', error)
    return c.json({ error: 'Failed to generate Telegram link' }, 500)
  }
})

// Verify Telegram link — checks if webhook already saved telegramChatId
telegram.post('/verify', async (c) => {
  try {
    const user = c.get('user')

    const { staff, student } = await findUserRecords(user.tenantId, user.email)

    const staffMeta = parseStaffMeta(staff?.metadata)
    const studentMeta = parseStudentMeta(student?.metadata)

    if (staffMeta.telegramChatId || studentMeta.telegramChatId) {
      return c.json({ connected: true })
    }

    const linkToken = staffMeta.telegramLinkToken || studentMeta.telegramLinkToken
    if (!linkToken) {
      return c.json({ connected: false, error: 'No pending link. Generate a new link first.' })
    }

    const expiresAt = staffMeta.telegramLinkExpiresAt || studentMeta.telegramLinkExpiresAt
    if (expiresAt && new Date(expiresAt) < new Date()) {
      return c.json({ connected: false, error: 'Link expired. Generate a new one.' })
    }

    return c.json({ connected: false })
  } catch (error) {
    console.error('Error verifying Telegram link:', error)
    return c.json({ error: 'Failed to verify Telegram link' }, 500)
  }
})

// Get current Telegram connection status
telegram.get('/link', async (c) => {
  try {
    const user = c.get('user')

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })

    const tenantMeta = tenant ? parseTenantMetadata(tenant.metadata) : {}
    const botConfigured = !!(tenantMeta.telegram?.botToken && tenantMeta.telegram?.botUsername)

    const { staff, student } = await findUserRecords(user.tenantId, user.email)

    const staffMeta = parseStaffMeta(staff?.metadata)
    const studentMeta = parseStudentMeta(student?.metadata)
    const connected = !!(staffMeta.telegramChatId || studentMeta.telegramChatId)

    return c.json({ botConfigured, connected })
  } catch (error) {
    console.error('Error fetching Telegram link status:', error)
    return c.json({ error: 'Failed to fetch Telegram status' }, 500)
  }
})

// Disconnect Telegram
telegram.delete('/link', async (c) => {
  try {
    const user = c.get('user')

    const { staff, student } = await findUserRecords(user.tenantId, user.email)

    if (!staff && !student) {
      return c.json({ error: 'User not found' }, 404)
    }

    await removeChatId(staff, student)

    return c.json({ message: 'Telegram disconnected' })
  } catch (error) {
    console.error('Error disconnecting Telegram:', error)
    return c.json({ error: 'Failed to disconnect Telegram' }, 500)
  }
})

export default telegram

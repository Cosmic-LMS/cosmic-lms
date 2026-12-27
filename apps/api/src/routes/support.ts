import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import { authMiddleware } from '../middleware/auth'
import { rateLimit } from '../middleware/rateLimit'
import { prisma } from '../lib/prisma'
import { parseTenantMetadata } from '../lib/metadata'
import { forwardToTelegram } from '../lib/support-forward'
import { verifyToken } from '../lib/auth'
import { storeTenantFile } from '../lib/storage/active-storage'
import { PLAN_LIMIT_ERROR_CODE } from '../lib/plan-limits'
import { UserContext } from '../types/hono'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024 // 10 MB
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

type SupportContext = { Variables: { user: UserContext } }

const support = new Hono<SupportContext>()

// In-memory cache for support config (changes rarely)
const configCache = new Map<string, { data: { enabled: boolean; supportBotUsername: string | null }; expiresAt: number }>()
const CONFIG_CACHE_TTL = 5 * 60 * 1000 // 5 minutes

/** Drop the cached widget config so a settings change shows up immediately */
export function invalidateSupportConfigCache(tenantId: string) {
  configCache.delete(tenantId)
}

// Auth is applied per-route (config is public, messages require auth)

/**
 * Resolve the student ID for the current user.
 * Staff users may have a linked student profile (staff.studentId).
 * Regular students: userId IS the studentId.
 */
async function resolveStudentId(user: any): Promise<string | null> {
  if (!user?.userId || !user?.tenantId) return null

  if (user.type === 'student') return user.userId

  // Staff user — check if they have a linked student profile
  const staff = await prisma.staff.findUnique({
    where: { id: user.userId },
    select: { studentId: true },
  })
  return staff?.studentId || null
}

const MESSAGE_SELECT = {
  id: true, sender: true, text: true, mediaUrl: true, mediaType: true, createdAt: true, editedAt: true,
} as const

/**
 * Poll filter for `?after=`. With `edits=1` also returns messages edited since
 * the cursor — opt-in, because older clients (the external landing widget)
 * append every returned message and would render edited ones twice.
 */
function afterFilter(after: string | undefined, withEdits: boolean) {
  if (!after) return {}
  const since = new Date(after)
  return withEdits
    ? { OR: [{ createdAt: { gt: since } }, { editedAt: { gt: since } }] }
    : { createdAt: { gt: since } }
}

/**
 * GET /support/messages?after=ISO_DATE
 * Returns messages for the current user's support conversation
 */
support.get('/messages', authMiddleware, async (c) => {
  const user = c.get('user')
  const studentId = await resolveStudentId(user)
  if (!studentId) {
    return c.json({ messages: [], conversationId: null })
  }

  const after = c.req.query('after')

  const conversation = await prisma.supportConversation.findUnique({
    where: { studentId },
  })

  if (!conversation) {
    return c.json({ messages: [], conversationId: null })
  }

  const messages = await prisma.supportMessage.findMany({
    where: {
      conversationId: conversation.id,
      ...afterFilter(after, c.req.query('edits') === '1'),
    },
    select: MESSAGE_SELECT,
    orderBy: { createdAt: 'asc' },
  })

  return c.json({ messages, conversationId: conversation.id })
})

/**
 * POST /support/messages
 * Student sends a support message. Accepts either:
 *  - JSON: { text, pageUrl?, pageTitle? }   — text-only
 *  - multipart/form-data: text?, pageUrl?, pageTitle?, file?  — text and/or image
 */
support.post('/messages', authMiddleware, async (c) => {
  const user = c.get('user')
  const studentId = await resolveStudentId(user)
  if (!studentId) {
    return c.json({ error: 'Could not resolve student profile' }, 403)
  }

  let text = ''
  let pageUrl: string | null = null
  let pageTitle: string | null = null
  let file: File | null = null

  const contentType = c.req.header('content-type') || ''
  if (contentType.includes('multipart/form-data')) {
    const form = await c.req.formData()
    text = (form.get('text') as string | null)?.trim() || ''
    pageUrl = (form.get('pageUrl') as string | null)?.trim() || null
    pageTitle = (form.get('pageTitle') as string | null)?.trim() || null
    const f = form.get('file')
    if (f instanceof File && f.size > 0) file = f
  } else {
    const body = await c.req.json()
    text = body.text?.trim() || ''
    pageUrl = body.pageUrl?.trim() || null
    pageTitle = body.pageTitle?.trim() || null
  }

  if (!text && !file) {
    return c.json({ error: 'Message must have text or an image' }, 400)
  }
  if (text.length > 2000) {
    return c.json({ error: 'Message too long' }, 400)
  }
  if (file) {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      return c.json({ error: `Unsupported image type: ${file.type}` }, 400)
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return c.json({ error: 'Image too large (max 10MB)' }, 400)
    }
  }

  // Find or create conversation
  let conversation = await prisma.supportConversation.findUnique({
    where: { studentId },
  })

  if (!conversation) {
    conversation = await prisma.supportConversation.create({
      data: {
        tenantId: user.tenantId,
        studentId,
      },
    })
  }

  // Upload image to S3 if present
  let mediaUrl: string | null = null
  let mediaType: string | null = null
  let imageBuffer: Buffer | null = null
  if (file) {
    imageBuffer = Buffer.from(await file.arrayBuffer())
    const result = await storeTenantFile(user.tenantId, imageBuffer, {
      fileName: file.name || `web_${Date.now()}.jpg`,
      mimeType: file.type,
      entityType: 'support_message',
      entityId: conversation.id,
      field: 'media',
      uploadedBy: user.userId,
    })
    if (!result.success) {
      // The school's quota is full. Plan details are the school's business, so
      // the student only learns that the picture did not go through.
      if (result.planLimit) {
        return c.json({ error: 'Images cannot be attached right now', code: PLAN_LIMIT_ERROR_CODE }, 402)
      }
      return c.json({ error: result.error || 'Image upload failed' }, 500)
    }
    mediaUrl = result.file.url
    mediaType = file.type
  }

  // Create message
  const message = await prisma.supportMessage.create({
    data: {
      conversationId: conversation.id,
      sender: 'student',
      text,
      mediaUrl,
      mediaType,
    },
    select: { id: true, sender: true, text: true, mediaUrl: true, mediaType: true, createdAt: true },
  })

  // Fetch student details for Telegram message
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { firstName: true, lastName: true, email: true },
  })

  // Forward to Telegram (fire-and-forget)
  const studentName = [student?.firstName, student?.lastName].filter(Boolean).join(' ') || student?.email || user.email
  const studentEmail = student?.email || user.email
  const label = studentName !== studentEmail ? `${studentName} (${studentEmail})` : studentEmail
  forwardToTelegram(user.tenantId, conversation.id, message.id, {
    label,
    text,
    pageUrl,
    pageTitle,
    image: imageBuffer && file ? { buffer: imageBuffer, fileName: file.name || 'image.jpg' } : null,
  }).catch(err => console.error('Failed to forward support message to Telegram:', err))

  return c.json({ message, conversationId: conversation.id })
})

/**
 * GET /support/config
 * Returns whether in-app support chat is available.
 * Public endpoint — works without auth (resolves tenant from token or default).
 */
support.get('/config', async (c) => {
  // Try to get tenantId from token if present, otherwise use default tenant
  let tenantId: string | undefined

  const authHeader = c.req.header('Authorization')
  let token: string | undefined
  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1]
  }
  if (!token) {
    token = getCookie(c, 'auth_token')
  }

  if (token) {
    const decoded = verifyToken(token)
    tenantId = decoded?.tenantId
  }

  if (!tenantId) {
    // Fallback: default tenant (community edition / single-tenant)
    const defaultTenant = await prisma.tenant.findFirst({
      select: { id: true },
    })
    tenantId = defaultTenant?.id
  }

  if (!tenantId) return c.json({ enabled: false })

  // Check cache first
  const cached = configCache.get(tenantId)
  if (cached && cached.expiresAt > Date.now()) {
    return c.json(cached.data)
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { metadata: true },
  })

  if (!tenant) return c.json({ enabled: false })

  const metadata = parseTenantMetadata(tenant.metadata)
  // Support chat requires a supportChatId (where messages are forwarded)
  // AND either a support bot or main bot token to send them
  const hasSupportChatId = !!metadata.telegram?.supportChatId
  const hasBotToken = !!(metadata.supportBot?.botToken || metadata.telegram?.botToken)
  const enabled = hasSupportChatId && hasBotToken

  const result = {
    enabled,
    supportBotUsername: metadata.supportBot?.botUsername || null,
  }

  configCache.set(tenantId, { data: result, expiresAt: Date.now() + CONFIG_CACHE_TTL })

  return c.json(result)
})

// forwardToTelegram now lives in lib/support-forward.ts — the VK webhook feeds
// the same support chat and can't import from a routes module.

// ============ ANONYMOUS SUPPORT ============

/**
 * Resolve tenant by slug (for anonymous visitors)
 */
async function resolveTenantBySlug(slug: string): Promise<string | null> {
  if (!slug) return null
  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true },
  })
  return tenant?.id || null
}

/**
 * Anonymous session ids are bearer secrets: whoever knows one reads the whole
 * conversation, including operator replies. Telegram/VK conversations use
 * predictable `tg-<chatId>` / `vk-<peerId>` keys in the same column, so those
 * prefixes are reserved and short (guessable) ids are refused.
 */
const ANON_SESSION_MIN_LENGTH = 16
function isValidAnonSessionId(sessionId: string | undefined | null): sessionId is string {
  if (!sessionId || sessionId.length < ANON_SESSION_MIN_LENGTH || sessionId.length > 100) return false
  if (sessionId.startsWith('tg-') || sessionId.startsWith('vk-')) return false
  return true
}

/**
 * GET /support/anon/messages?sessionId=xxx&after=ISO_DATE
 * Returns messages for an anonymous conversation
 */
support.get('/anon/messages', async (c) => {
  const sessionId = c.req.query('sessionId')
  if (!isValidAnonSessionId(sessionId)) return c.json({ messages: [] })

  const after = c.req.query('after')

  const conversation = await prisma.supportConversation.findUnique({
    where: { sessionId },
  })

  // Only conversations started from the anonymous widget (no student account)
  if (!conversation || conversation.studentId) return c.json({ messages: [] })

  const messages = await prisma.supportMessage.findMany({
    where: {
      conversationId: conversation.id,
      ...afterFilter(after, c.req.query('edits') === '1'),
    },
    select: MESSAGE_SELECT,
    orderBy: { createdAt: 'asc' },
  })

  return c.json({ messages })
})

/**
 * POST /support/anon/messages
 * Anonymous visitor sends a support message
 */
// Public endpoint that forwards into the school's Telegram: cap per IP
const anonSupportRateLimit = rateLimit({ windowMs: 60 * 1000, max: 20 }, 'support-anon')

support.post('/anon/messages', anonSupportRateLimit, async (c) => {
  const body = await c.req.json()
  const sessionId = body.sessionId?.trim()
  const text = body.text?.trim()
  const visitorName = body.visitorName?.trim() || null
  const tenantSlug = body.tenantSlug?.trim()
  const pageUrl = body.pageUrl?.trim() || null

  if (!sessionId || !text || text.length > 2000) {
    return c.json({ error: 'sessionId and text are required' }, 400)
  }
  if (!isValidAnonSessionId(sessionId)) {
    return c.json({ error: 'Invalid sessionId' }, 400)
  }

  // Resolve tenant
  let tenantId: string | null = null
  if (tenantSlug) {
    tenantId = await resolveTenantBySlug(tenantSlug)
  }
  if (!tenantId) {
    const defaultTenant = await prisma.tenant.findFirst({ select: { id: true } })
    tenantId = defaultTenant?.id || null
  }
  if (!tenantId) return c.json({ error: 'Tenant not found' }, 400)

  // Find or create anonymous conversation
  let conversation = await prisma.supportConversation.findUnique({
    where: { sessionId },
  })

  if (conversation && (conversation.tenantId !== tenantId || conversation.studentId)) {
    // Someone else's conversation (another school, or a signed-in student's)
    return c.json({ error: 'Invalid sessionId' }, 400)
  }

  if (!conversation) {
    conversation = await prisma.supportConversation.create({
      data: {
        tenantId,
        sessionId,
        visitorName,
      },
    })
  } else if (visitorName && !conversation.visitorName) {
    conversation = await prisma.supportConversation.update({
      where: { id: conversation.id },
      data: { visitorName },
    })
  }

  // Create message
  const message = await prisma.supportMessage.create({
    data: {
      conversationId: conversation.id,
      sender: 'student',
      text,
    },
    select: { id: true, sender: true, text: true, mediaUrl: true, mediaType: true, createdAt: true },
  })

  // Forward to Telegram
  const displayName = visitorName || 'Посетитель сайта'
  forwardToTelegram(tenantId, conversation.id, message.id, {
    label: `🌐 ${displayName}`,
    text,
    pageUrl,
  }).catch(err => console.error('Failed to forward anon support message to Telegram:', err))

  return c.json({ message })
})

export default support

import { prisma } from './prisma'
import { parseTenantMetadata } from './metadata'
import { decrypt } from './encryption'
import { env } from '../config/env'
import { renderHomeworkWidgetHtml, type CardAttempt, type CardStatus, type HomeworkCardView } from './homework-widget'

type TelegramLocale = 'ru' | 'en'

const messages = {
  ru: {
    newSubmission: '<b>📝 Новая домашняя работа</b>',
    reworkSubmission: '<b>🔄 Доработка отправлена</b>',
    takenForReview: '<b>👀 Работа на проверке</b>',
    reviewedPassed: '<b>✅ Работа проверена — Принято</b>',
    reviewedRework: '<b>🔄 Работа проверена — На доработку</b>',
    reviewedFailed: '<b>❌ Работа проверена — Не принято</b>',
    studentSubmitted: '<b>Домашняя работа отправлена</b>',
    studentReworkSubmitted: '<b>Доработка отправлена</b>',
    studentReviewed: 'Домашняя работа проверена',
    student: 'Студент',
    project: 'Проект',
    course: 'Курс',
    reviewer: 'Ревьюер',
    status: 'Статус',
    open: 'Открыть',
    awaitingReview: 'Теперь ждем проверку ревьюером.',
    awaitingReviewShort: 'ожидает проверки',
    statusPassed: 'Принята',
    statusRework: 'На доработку',
    statusFailed: 'Не принята',
    submitted: 'Отправлена',
    taken: 'Взята',
    reviewed: 'Проверена',
    reviewedShort: 'проверена',
    reviewHistory: 'История проверок',
    rework: 'Доработка',
    score: 'Балл',
    preserved: 'не сгорела',
    linkExpired: 'Ссылка истекла. Сгенерируйте новую в настройках.',
    linkInvalid: 'Неверная или устаревшая ссылка. Сгенерируйте новую в настройках.',
    bareStart: 'Чтобы подключить уведомления, скопируйте команду со страницы настроек на сайте и отправьте её сюда.',
    connected: (name: string) => `Подключено! Вы будете получать уведомления о домашних работах, ${escapeHtml(name)}.`,
    supportNotLinked: 'Твой Telegram не привязан к аккаунту. Привяжи его в настройках профиля на сайте.',
    supportReceived: '✅ Сообщение отправлено в поддержку.',
    supportReply: '💬 <b>Поддержка</b>',
    supportWelcome: (name: string) => `Привет, ${escapeHtml(name)}! Напиши сюда своё сообщение — мы ответим как можно скорее.`,
    pendingMine: 'На мне',
    pendingFree: 'Свободные',
    pendingEmpty: 'пусто',
    pendingNotLinked: 'Твой Telegram не привязан к аккаунту ревьюера. Привяжи его на странице настроек.',
    pendingCommandDesc: 'Работы на проверке у меня + свободные',
  },
  en: {
    newSubmission: '<b>📝 New homework submission</b>',
    reworkSubmission: '<b>🔄 Rework submitted</b>',
    takenForReview: '<b>👀 Under review</b>',
    reviewedPassed: '<b>✅ Reviewed — Passed</b>',
    reviewedRework: '<b>🔄 Reviewed — Needs rework</b>',
    reviewedFailed: '<b>❌ Reviewed — Failed</b>',
    studentSubmitted: '<b>Homework submitted</b>',
    studentReworkSubmitted: '<b>Rework submitted</b>',
    studentReviewed: 'Homework reviewed',
    student: 'Student',
    project: 'Project',
    course: 'Course',
    reviewer: 'Reviewer',
    status: 'Status',
    open: 'Open',
    awaitingReview: 'Awaiting reviewer feedback.',
    awaitingReviewShort: 'awaiting review',
    statusPassed: 'Passed',
    statusRework: 'Needs rework',
    statusFailed: 'Failed',
    submitted: 'Submitted',
    taken: 'Taken',
    reviewed: 'Reviewed',
    reviewedShort: 'reviewed',
    reviewHistory: 'Review history',
    rework: 'Rework',
    score: 'Score',
    preserved: 'not counted',
    linkExpired: 'Link expired. Please generate a new one in settings.',
    linkInvalid: 'Invalid or expired link. Please generate a new one in settings.',
    bareStart: 'To connect notifications, copy the command from the settings page on the website and send it here.',
    connected: (name: string) => `Connected! You will receive homework notifications, ${escapeHtml(name)}.`,
    supportNotLinked: 'Your Telegram is not linked to an account. Link it in your profile settings on the website.',
    supportReceived: '✅ Message sent to support.',
    supportReply: '💬 <b>Support</b>',
    supportWelcome: (name: string) => `Hi, ${escapeHtml(name)}! Send your message here — we'll reply as soon as possible.`,
    pendingMine: 'On me',
    pendingFree: 'Free to take',
    pendingEmpty: 'empty',
    pendingNotLinked: 'Your Telegram is not linked to a reviewer account. Please link it on the settings page.',
    pendingCommandDesc: 'Homework on me + free to take',
  },
} as const

export function t(locale: TelegramLocale) {
  return messages[locale] || messages.en
}

function formatStudentLabel(name: string, email: string): string {
  if (name && name !== email) {
    return `${escapeHtml(name)} (${escapeHtml(email)})`
  }
  return escapeHtml(email)
}

// RU networks drop traffic to api.telegram.org (SYN dropped / TLS handshake
// stalls, regardless of SNI), so prod routes through the Cloud Run egress relay:
// TELEGRAM_API_URL=https://<relay>/tg + TELEGRAM_RELAY_KEY. Direct when unset.
const TELEGRAM_API_BASE = (process.env.TELEGRAM_API_URL || 'https://api.telegram.org').replace(/\/+$/, '')
const TELEGRAM_API = `${TELEGRAM_API_BASE}/bot`

function relayHeaders(): Record<string, string> {
  const key = process.env.TELEGRAM_RELAY_KEY
  return key ? { 'x-relay-key': key } : {}
}

/**
 * fetch() wrapper that strips the request URL out of failures. Bun attaches the
 * full URL — including the bot token — to network errors, which then lands in
 * the logs verbatim.
 */
async function telegramFetch(url: string, init: RequestInit, what: string): Promise<Response> {
  try {
    // A hung relay or Telegram shouldn't hold the caller indefinitely
    return await fetch(url, { signal: AbortSignal.timeout(30_000), ...init })
  } catch (err) {
    throw new Error(`Telegram ${what} failed: ${(err as Error).message}`)
  }
}

interface TelegramUser {
  id: number
  is_bot: boolean
  first_name: string
  username?: string
}

interface TelegramResponse<T> {
  ok: boolean
  result?: T
  description?: string
}

/**
 * Parse metadata safely (works for staff and student)
 */
export function parseStaffMeta(metadata: unknown): Record<string, any> {
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    return metadata as Record<string, any>
  }
  return {}
}

export const parseStudentMeta = parseStaffMeta

/**
 * Get tenant locale (defaults to 'ru')
 */
export async function getTenantLocale(tenantId: string): Promise<TelegramLocale> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { metadata: true },
  })
  if (!tenant) return 'ru'
  const metadata = parseTenantMetadata(tenant.metadata)
  const locale = metadata.locale as string | undefined
  return locale === 'ru' ? 'ru' : 'en'
}

/**
 * Get decrypted bot token for a tenant (homework notifications bot)
 */
export async function getBotToken(tenantId: string): Promise<string | null> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { metadata: true },
  })
  if (!tenant) return null

  const metadata = parseTenantMetadata(tenant.metadata)
  if (!metadata.telegram?.botToken) return null

  if (!env.ENCRYPTION_KEY) {
    console.error('ENCRYPTION_KEY not set, cannot decrypt Telegram bot token')
    return null
  }

  try {
    return decrypt(metadata.telegram.botToken, env.ENCRYPTION_KEY)
  } catch {
    console.error('Failed to decrypt Telegram bot token for tenant:', tenantId)
    return null
  }
}

/**
 * Get decrypted support bot token for a tenant (support chat bot)
 */
export async function getSupportBotToken(tenantId: string): Promise<string | null> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { metadata: true },
  })
  if (!tenant) return null

  const metadata = parseTenantMetadata(tenant.metadata)
  if (!metadata.supportBot?.botToken) return null

  if (!env.ENCRYPTION_KEY) {
    console.error('ENCRYPTION_KEY not set, cannot decrypt support bot token')
    return null
  }

  try {
    return decrypt(metadata.supportBot.botToken, env.ENCRYPTION_KEY)
  } catch {
    console.error('Failed to decrypt support bot token for tenant:', tenantId)
    return null
  }
}

/**
 * Derive a webhook secret from bot token (deterministic, no extra storage needed)
 */
export function getWebhookSecret(botToken: string): string {
  // Use first 32 chars of bot token hash as secret
  // Bun has native crypto
  const encoder = new TextEncoder()
  const data = encoder.encode(botToken + ':webhook-secret')
  let hash = 0
  for (const byte of data) {
    hash = ((hash << 5) - hash + byte) | 0
  }
  return Math.abs(hash).toString(36).padStart(8, '0')
}

/**
 * Call Telegram Bot API
 */
async function callTelegram<T>(
  botToken: string,
  method: string,
  body?: Record<string, unknown>
): Promise<TelegramResponse<T>> {
  const url = `${TELEGRAM_API}${botToken}/${method}`
  const response = await telegramFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...relayHeaders() },
    body: body ? JSON.stringify(body) : undefined,
  }, method)
  return response.json() as Promise<TelegramResponse<T>>
}

/**
 * Get recent updates from Telegram (only works when webhook is NOT set)
 */
export async function getUpdates(botToken: string, offset?: number): Promise<any[]> {
  const result = await callTelegram<any[]>(botToken, 'getUpdates', {
    timeout: 0,
    ...(offset !== undefined && { offset }),
  })
  return result.ok ? result.result! : []
}

/**
 * Verify bot token and get bot info
 */
export async function verifyBot(botToken: string): Promise<TelegramUser | null> {
  const result = await callTelegram<TelegramUser>(botToken, 'getMe')
  return result.ok ? result.result! : null
}

/**
 * Set webhook URL for the bot
 */
export async function setWebhook(
  botToken: string,
  webhookUrl: string
): Promise<boolean> {
  const secret = getWebhookSecret(botToken)
  const result = await callTelegram<boolean>(botToken, 'setWebhook', {
    url: webhookUrl,
    // edited_message: support-bot admins fix typos in replies already sent to students
    // widget_query: the "Take" button inside homework widget cards
    allowed_updates: ['message', 'edited_message', 'widget_query'],
    secret_token: secret,
  })
  return result.ok
}

/**
 * Register bot commands menu (shown in Telegram UI)
 */
export async function setCommands(
  botToken: string,
  commands: { command: string; description: string }[]
): Promise<boolean> {
  const result = await callTelegram<boolean>(botToken, 'setMyCommands', {
    commands,
  })
  return result.ok
}

/**
 * Remove webhook
 */
export async function deleteWebhook(botToken: string): Promise<boolean> {
  const result = await callTelegram<boolean>(botToken, 'deleteWebhook')
  return result.ok
}

/**
 * Send a text message to a Telegram chat
 */
export async function sendMessage(
  botToken: string,
  chatId: number | string,
  text: string,
  parseMode: 'HTML' | 'Markdown' = 'HTML'
): Promise<boolean> {
  const result = await callTelegram(botToken, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: parseMode,
  })
  return result.ok
}

/**
 * Send a message and return the Telegram message_id (for reply mapping)
 */
export async function sendMessageWithId(
  botToken: string,
  chatId: number | string,
  text: string,
  parseMode: 'HTML' | 'Markdown' = 'HTML'
): Promise<number | null> {
  const result = await callTelegram<{ message_id: number }>(botToken, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: parseMode,
  })
  return result.ok && result.result ? result.result.message_id : null
}

/**
 * Replace the text of a previously sent text message
 */
export async function editMessageText(
  botToken: string,
  chatId: number | string,
  messageId: number,
  text: string
): Promise<boolean> {
  const result = await callTelegram(botToken, 'editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML',
  })
  return result.ok
}

/**
 * Replace the caption of a previously sent media message
 */
export async function editMessageCaption(
  botToken: string,
  chatId: number | string,
  messageId: number,
  caption: string
): Promise<boolean> {
  const result = await callTelegram(botToken, 'editMessageCaption', {
    chat_id: chatId,
    message_id: messageId,
    caption,
    parse_mode: 'HTML',
  })
  return result.ok
}

/**
 * Send an HTML widget message (Bot API 10.4). Private chats only in production.
 * Returns the message_id, or null with the API's reason logged.
 */
export async function sendWidget(
  botToken: string,
  chatId: number | string,
  params: {
    html: string
    caption?: string
    replyMarkup?: Record<string, unknown>
    allowQueries?: boolean
  }
): Promise<number | null> {
  const result = await callTelegram<{ message_id: number }>(botToken, 'sendWidget', {
    chat_id: chatId,
    html: params.html,
    caption: params.caption,
    parse_mode: params.caption ? 'HTML' : undefined,
    allow_queries: params.allowQueries || undefined,
    reply_markup: params.replyMarkup,
  })
  if (!result.ok) {
    console.warn('Telegram sendWidget failed:', result.description)
    return null
  }
  return result.result?.message_id ?? null
}

/**
 * Answer a widget query (must happen within 15 seconds). `data` ≤1024 bytes
 * reaches only the widget that asked.
 */
export async function answerWidgetQuery(
  botToken: string,
  widgetQueryId: string,
  data?: string
): Promise<boolean> {
  const result = await callTelegram(botToken, 'answerWidgetQuery', {
    widget_query_id: widgetQueryId,
    data,
  })
  return result.ok
}

/**
 * Delete a previously sent message
 */
export async function deleteMessage(
  botToken: string,
  chatId: number | string,
  messageId: number
): Promise<boolean> {
  const result = await callTelegram(botToken, 'deleteMessage', {
    chat_id: chatId,
    message_id: messageId,
  })
  return result.ok
}

// ─── Timeline-based homework notifications (one message per assignment) ───

export interface ReviewEntry {
  reviewedAt: string
  reviewResult: 'passed' | 'rework' | 'failed'
  reviewScore?: number | null
  preserved?: boolean // attempt didn't count (no access etc.)
}

export interface ReworkEntry {
  reworkAt: string
  review?: ReviewEntry
}

export interface HomeworkTimeline {
  submittedAt?: string
  takenAt?: string
  takenBy?: string
  takenByUsername?: string
  firstReview?: ReviewEntry
  reworks?: ReworkEntry[]
}

export type HomeworkEvent =
  | { type: 'submitted' }
  | { type: 'taken'; takenBy: string; takenByUsername?: string }
  | { type: 'reviewed'; reviewResult: 'passed' | 'rework' | 'failed'; reviewScore?: number | null; preserved?: boolean }
  | { type: 'rework' }
  // Student corrected an already-submitted work that nobody has taken yet
  | { type: 'edited' }

export interface HomeworkNotifyData {
  studentName: string
  studentEmail: string
  projectTitle: string
  courseTitle: string
  courseId: number
  assignmentId: string
  event: HomeworkEvent
}

/**
 * Resolve the IANA timezone for a recipient: user metadata → tenant metadata → UTC.
 * `metadata.timezone` is an IANA name like `Europe/Moscow` (no schema migration —
 * stored in the existing Json `metadata` field of Staff/Student/Tenant).
 */
export function resolveTimezone(
  userMeta?: Record<string, any> | null,
  tenantMeta?: Record<string, any> | null
): string {
  const tz = userMeta?.timezone || tenantMeta?.timezone
  return typeof tz === 'string' && tz.trim() ? tz : 'UTC'
}

/**
 * Format an ISO timestamp in the given IANA timezone via Intl.DateTimeFormat.
 * Falls back to UTC if the timezone is invalid (Intl throws RangeError).
 * `short` omits the year (used in compact attempt lines).
 */
export function formatDateInTz(iso: string, tz: string, short = false): string {
  const opts: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: '2-digit',
    ...(short ? {} : { year: 'numeric' }),
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    // Show the offset (e.g. "GMT+3") on the full form so readers know which zone the time is in.
    ...(short ? {} : { timeZoneName: 'short' }),
  }
  const format = (zone: string) => {
    // ru-RU renders "DD.MM.YYYY, HH:MM GMT+3" / "DD.MM, HH:MM" — matches the previous output shape
    const parts = new Intl.DateTimeFormat('ru-RU', { ...opts, timeZone: zone }).formatToParts(new Date(iso))
    const get = (type: string) => parts.find(p => p.type === type)?.value ?? ''
    const date = short
      ? `${get('day')}.${get('month')}`
      : `${get('day')}.${get('month')}.${get('year')}`
    const tzName = get('timeZoneName')
    return `${date}, ${get('hour')}:${get('minute')}${tzName ? ` ${tzName}` : ''}`
  }
  try {
    return format(tz)
  } catch {
    return format('UTC')
  }
}

const attemptEmojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟']

function applyEvent(timeline: HomeworkTimeline, event: HomeworkEvent): HomeworkTimeline {
  const now = new Date().toISOString()
  switch (event.type) {
    case 'submitted':
      return { ...timeline, submittedAt: now }
    case 'taken':
      return { ...timeline, takenAt: now, takenBy: event.takenBy, takenByUsername: event.takenByUsername }
    case 'reviewed': {
      const review: ReviewEntry = {
        reviewedAt: now,
        reviewResult: event.reviewResult,
        reviewScore: event.reviewScore ?? null,
        preserved: event.preserved ?? false,
      }
      const reworks = timeline.reworks ?? []
      // If there are reworks, attach review to the latest one
      if (reworks.length > 0) {
        const updated = [...reworks]
        const last = updated[updated.length - 1]!
        updated[updated.length - 1] = { ...last, review }
        return { ...timeline, reworks: updated }
      }
      // Otherwise it's the first review
      return { ...timeline, firstReview: review }
    }
    case 'rework': {
      const reworks = timeline.reworks ?? []
      return { ...timeline, reworks: [...reworks, { reworkAt: now }] }
    }
    case 'edited': {
      // The student rewrote the pending attempt — move its timestamp, don't add
      // a new one. Only the still-unreviewed latest attempt can be edited.
      const reworks = timeline.reworks ?? []
      if (reworks.length > 0) {
        const updated = [...reworks]
        const last = updated[updated.length - 1]!
        updated[updated.length - 1] = { ...last, reworkAt: now }
        return { ...timeline, reworks: updated }
      }
      return { ...timeline, submittedAt: now }
    }
  }
}

function getLatestReview(tl: HomeworkTimeline): ReviewEntry | undefined {
  const reworks = tl.reworks ?? []
  for (let i = reworks.length - 1; i >= 0; i--) {
    if (reworks[i]!.review) return reworks[i]!.review
  }
  return tl.firstReview
}

function getHomeworkTitle(m: ReturnType<typeof t>, tl: HomeworkTimeline): string {
  const reworks = tl.reworks ?? []
  const lastRework = reworks[reworks.length - 1]

  // Latest rework without review yet → rework submitted
  if (lastRework && !lastRework.review) return m.reworkSubmission

  const latest = getLatestReview(tl)
  if (latest) {
    if (latest.reviewResult === 'passed') return m.reviewedPassed
    if (latest.reviewResult === 'rework') return m.reviewedRework
    return m.reviewedFailed
  }

  if (tl.takenAt) return m.takenForReview
  return m.newSubmission
}

function formatAttemptLine(
  m: ReturnType<typeof t>,
  num: number,
  submittedAt: string,
  tz: string,
  review?: ReviewEntry
): string {
  const emoji = attemptEmojis[num - 1] ?? `${num}.`

  if (!review) {
    return `${emoji} ${formatDateInTz(submittedAt, tz, true)} → ${m.awaitingReviewShort}`
  }

  let resultEmoji: string
  let label: string
  if (review.reviewResult === 'passed') {
    resultEmoji = '✅'; label = m.statusPassed
  } else if (review.reviewResult === 'rework') {
    resultEmoji = '🔄'; label = m.statusRework
  } else {
    resultEmoji = '❌'; label = m.statusFailed
  }

  let line = `${emoji} ${formatDateInTz(submittedAt, tz, true)} → ${m.reviewedShort} ${formatDateInTz(review.reviewedAt, tz, true)} — ${resultEmoji} ${label}`
  if (review.reviewScore != null) line += ` (${review.reviewScore}%)`
  if (review.preserved) line += ` · ${m.preserved}`
  return line
}

function renderHomeworkMessage(
  locale: TelegramLocale,
  assignmentId: string,
  info: { studentName: string; studentEmail: string; projectTitle: string; courseTitle: string },
  tl: HomeworkTimeline,
  tz: string
): string {
  const m = t(locale)
  const reviewUrl = `${env.APP_URL}/review/${assignmentId}`
  const latest = getLatestReview(tl)

  let text = `${getHomeworkTitle(m, tl)}`
  if (latest?.reviewResult === 'passed' && latest.reviewScore != null) {
    text += ` (${latest.reviewScore}%)`
  }
  text += '\n\n'

  text += `<b>${m.student}:</b> ${formatStudentLabel(info.studentName, info.studentEmail)}\n`
  text += `<b>${m.project}:</b> ${escapeHtml(info.projectTitle)}\n`
  text += `<b>${m.course}:</b> ${escapeHtml(info.courseTitle)}\n`

  // Submitted
  if (tl.submittedAt) text += `\n📅 ${m.submitted}: ${formatDateInTz(tl.submittedAt, tz)}\n`

  // Reviewer & taken
  if (tl.takenBy || tl.takenAt) {
    text += '\n'
    if (tl.takenBy) {
      let reviewerLine = escapeHtml(tl.takenBy)
      if (tl.takenByUsername) {
        const u = escapeHtml(tl.takenByUsername)
        reviewerLine += ` (<a href="https://t.me/${u}">@${u}</a>)`
      }
      text += `👤 ${m.reviewer}: ${reviewerLine}\n`
    }
    if (tl.takenAt) text += `📅 ${m.taken}: ${formatDateInTz(tl.takenAt, tz)}\n`
  }

  // Review history
  const hasAnyReview = tl.firstReview || (tl.reworks ?? []).length > 0
  if (hasAnyReview) {
    text += `\n📋 ${m.reviewHistory}:\n`
    let attemptNum = 1

    // First attempt
    if (tl.submittedAt) {
      text += formatAttemptLine(m, attemptNum, tl.submittedAt, tz, tl.firstReview) + '\n'
      attemptNum++
    }

    // Rework attempts
    const reworks = tl.reworks ?? []
    for (let i = 0; i < reworks.length; i++) {
      const rw = reworks[i]!
      text += formatAttemptLine(m, attemptNum, rw.reworkAt, tz, rw.review) + '\n'
      attemptNum++
    }
  }

  text += `\n<a href="${reviewUrl}">${m.open}</a>`

  return text
}

/** Kill switch: TELEGRAM_HOMEWORK_WIDGETS=off falls back to plain text cards. */
function widgetsEnabled(): boolean {
  return process.env.TELEGRAM_HOMEWORK_WIDGETS !== 'off'
}

function getCardStatus(tl: HomeworkTimeline): CardStatus {
  const reworks = tl.reworks ?? []
  const lastRework = reworks[reworks.length - 1]
  if (lastRework && !lastRework.review) return 'resubmitted'
  const latest = getLatestReview(tl)
  if (latest) return latest.reviewResult
  if (tl.takenAt) return 'taken'
  return 'new'
}

export function buildHomeworkCardView(
  locale: TelegramLocale,
  assignmentId: string,
  info: { studentName: string; studentEmail: string; projectTitle: string; courseTitle: string },
  tl: HomeworkTimeline,
  tz: string
): HomeworkCardView {
  const status = getCardStatus(tl)
  const toAttempt = (submittedAt: string, review?: ReviewEntry): CardAttempt => ({
    submittedAt: formatDateInTz(submittedAt, tz, true),
    reviewedAt: review ? formatDateInTz(review.reviewedAt, tz, true) : undefined,
    result: review?.reviewResult,
    score: review?.reviewScore ?? null,
    preserved: review?.preserved,
  })

  const attempts: CardAttempt[] = []
  if (tl.submittedAt) attempts.push(toAttempt(tl.submittedAt, tl.firstReview))
  for (const rw of tl.reworks ?? []) attempts.push(toAttempt(rw.reworkAt, rw.review))

  const reviewer = tl.takenBy
    ? tl.takenBy + (tl.takenByUsername ? ` (@${tl.takenByUsername})` : '')
    : undefined

  return {
    locale,
    assignmentId,
    status,
    score: getLatestReview(tl)?.reviewScore ?? null,
    ...info,
    submittedAt: tl.submittedAt ? formatDateInTz(tl.submittedAt, tz) : undefined,
    reviewer,
    takenAt: tl.takenAt ? formatDateInTz(tl.takenAt, tz) : undefined,
    attempts,
    // Only a fresh, untaken submission can be taken (mirrors POST /:id/take)
    canTake: status === 'new',
  }
}

/**
 * Send the homework card as a widget; on any API refusal (old relay, oversized
 * HTML, Telegram outage of the new method) fall back to the plain-text message.
 */
async function sendHomeworkCard(
  botToken: string,
  recipientId: string,
  locale: TelegramLocale,
  assignmentId: string,
  info: { studentName: string; studentEmail: string; projectTitle: string; courseTitle: string },
  tl: HomeworkTimeline,
  tz: string
): Promise<number | null> {
  if (widgetsEnabled()) {
    const m = t(locale)
    const view = buildHomeworkCardView(locale, assignmentId, info, tl, tz)
    // Caption doubles as the push preview and as the fallback for apps without widgets
    const who = info.studentName && info.studentName !== info.studentEmail ? info.studentName : info.studentEmail
    const caption = `${getHomeworkTitle(m, tl)}\n${escapeHtml(who)} · ${escapeHtml(info.projectTitle)}`.slice(0, 1000)
    try {
      const msgId = await sendWidget(botToken, recipientId, {
        html: renderHomeworkWidgetHtml(view),
        caption,
        allowQueries: view.canTake,
        replyMarkup: {
          inline_keyboard: [[{ text: m.open, url: `${env.APP_URL}/review/${assignmentId}` }]],
        },
      })
      if (msgId) return msgId
    } catch (err) {
      console.warn('Homework widget send failed, falling back to text:', (err as Error).message)
    }
  }
  return sendMessageWithId(botToken, recipientId, renderHomeworkMessage(locale, assignmentId, info, tl, tz))
}

/**
 * Delete old message (if exists) and send a new one for a homework notification.
 * Reads existing timeline from DB, applies event, renders and sends.
 */
async function upsertHomeworkMessage(
  botToken: string,
  locale: TelegramLocale,
  tenantId: string,
  assignmentId: string,
  recipientId: string,
  info: { studentName: string; studentEmail: string; projectTitle: string; courseTitle: string },
  event: HomeworkEvent,
  tz: string
): Promise<void> {
  const existing = await prisma.messengerMessage.findUnique({
    where: {
      assignmentId_channel_recipientId: {
        assignmentId,
        channel: 'telegram',
        recipientId,
      },
    },
  })

  const oldTimeline = (existing?.timeline as HomeworkTimeline | null) ?? {}
  const timeline = applyEvent(oldTimeline, event)

  // Delete old message (best-effort, ignore if already deleted)
  if (existing?.externalMsgId) {
    await deleteMessage(botToken, recipientId, parseInt(existing.externalMsgId)).catch(() => {})
  }

  // Send new message (widget card, text fallback)
  const msgId = await sendHomeworkCard(botToken, recipientId, locale, assignmentId, info, timeline, tz)

  if (msgId) {
    await prisma.messengerMessage.upsert({
      where: {
        assignmentId_channel_recipientId: {
          assignmentId,
          channel: 'telegram',
          recipientId,
        },
      },
      create: {
        tenantId,
        assignmentId,
        channel: 'telegram',
        recipientId,
        externalMsgId: String(msgId),
        timeline: timeline as any,
      },
      update: {
        externalMsgId: String(msgId),
        timeline: timeline as any,
      },
    })
  }
}

/**
 * Unified homework notification for reviewers/admins.
 * Deletes old message and sends updated one with full timeline.
 */
export async function notifyHomeworkUpdate(
  tenantId: string,
  data: HomeworkNotifyData
): Promise<void> {
  const botToken = await getBotToken(tenantId)
  if (!botToken) return

  const [locale, tenant, staff] = await Promise.all([
    getTenantLocale(tenantId),
    prisma.tenant.findUnique({ where: { id: tenantId }, select: { metadata: true } }),
    prisma.staff.findMany({
      where: { tenantId, isActive: true, roles: { hasSome: ['teacher', 'admin'] } },
      select: { metadata: true },
    }),
  ])
  const tenantMeta = parseTenantMetadata(tenant?.metadata)

  const info = {
    studentName: data.studentName,
    studentEmail: data.studentEmail,
    projectTitle: data.projectTitle,
    courseTitle: data.courseTitle,
  }

  const promises: Promise<void>[] = []

  for (const s of staff) {
    const meta = parseStaffMeta(s.metadata)
    if (!meta.telegramChatId) continue

    const courseIds = meta.reviewCourseIds
    if (Array.isArray(courseIds) && courseIds.length > 0 && !courseIds.includes(data.courseId)) {
      continue
    }

    promises.push(
      upsertHomeworkMessage(
        botToken,
        locale,
        tenantId,
        data.assignmentId,
        String(meta.telegramChatId),
        info,
        data.event,
        resolveTimezone(meta, tenantMeta)
      ).catch(err => console.error('Failed to upsert homework message:', err))
    )
  }

  await Promise.allSettled(promises)
}

/**
 * @deprecated Use notifyHomeworkUpdate instead
 * Notify reviewers about a new homework submission
 */
export async function notifyNewSubmission(
  tenantId: string,
  data: {
    studentName: string
    studentEmail: string
    projectTitle: string
    courseTitle: string
    courseId: number
    assignmentId: string
  }
): Promise<void> {
  const botToken = await getBotToken(tenantId)
  if (!botToken) return

  const [locale, staff] = await Promise.all([
    getTenantLocale(tenantId),
    prisma.staff.findMany({
      where: { tenantId, isActive: true, roles: { hasSome: ['teacher', 'admin'] } },
      select: { metadata: true },
    }),
  ])

  const m = t(locale)
  const reviewUrl = `${env.APP_URL}/review/${data.assignmentId}`
  const text =
    `${m.newSubmission}\n\n` +
    `<b>${m.student}:</b> ${formatStudentLabel(data.studentName, data.studentEmail)}\n` +
    `<b>${m.project}:</b> ${escapeHtml(data.projectTitle)}\n` +
    `<b>${m.course}:</b> ${escapeHtml(data.courseTitle)}\n\n` +
    `<a href="${reviewUrl}">${m.open}</a>`

  const promises: Promise<boolean>[] = []

  for (const s of staff) {
    const meta = parseStaffMeta(s.metadata)
    if (!meta.telegramChatId) continue

    const courseIds = meta.reviewCourseIds
    if (Array.isArray(courseIds) && courseIds.length > 0 && !courseIds.includes(data.courseId)) {
      continue
    }

    promises.push(
      sendMessage(botToken, meta.telegramChatId, text)
        .catch(err => { console.error('Failed to send Telegram notification:', err); return false })
    )
  }

  await Promise.allSettled(promises)
}

/**
 * Notify a specific reviewer about a rework submission
 */
export async function notifyRework(
  tenantId: string,
  reviewerId: string,
  data: {
    studentName: string
    studentEmail: string
    projectTitle: string
    courseTitle: string
    assignmentId: string
  }
): Promise<void> {
  const botToken = await getBotToken(tenantId)
  if (!botToken) return

  const [locale, reviewer] = await Promise.all([
    getTenantLocale(tenantId),
    prisma.staff.findUnique({ where: { id: reviewerId }, select: { metadata: true } }),
  ])
  if (!reviewer) return

  const meta = parseStaffMeta(reviewer.metadata)
  if (!meta.telegramChatId) return

  const m = t(locale)
  const reviewUrl = `${env.APP_URL}/review/${data.assignmentId}`
  const text =
    `${m.reworkSubmission}\n\n` +
    `<b>${m.student}:</b> ${formatStudentLabel(data.studentName, data.studentEmail)}\n` +
    `<b>${m.project}:</b> ${escapeHtml(data.projectTitle)}\n` +
    `<b>${m.course}:</b> ${escapeHtml(data.courseTitle)}\n\n` +
    `<a href="${reviewUrl}">${m.open}</a>`

  try {
    await sendMessage(botToken, meta.telegramChatId, text)
  } catch (error) {
    console.error('Failed to send Telegram rework notification:', error)
  }
}

/**
 * Notify admins that an assignment was taken for review
 */
export async function notifyTaken(
  tenantId: string,
  data: {
    reviewerName: string
    studentName: string
    studentEmail: string
    projectTitle: string
    courseTitle: string
    assignmentId: string
  }
): Promise<void> {
  const botToken = await getBotToken(tenantId)
  if (!botToken) return

  const [locale, admins] = await Promise.all([
    getTenantLocale(tenantId),
    prisma.staff.findMany({
      where: { tenantId, isActive: true, roles: { has: 'admin' } },
      select: { metadata: true },
    }),
  ])

  const m = t(locale)
  const reviewUrl = `${env.APP_URL}/review/${data.assignmentId}`
  const text =
    `${m.takenForReview}\n\n` +
    `<b>${m.reviewer}:</b> ${escapeHtml(data.reviewerName)}\n` +
    `<b>${m.student}:</b> ${formatStudentLabel(data.studentName, data.studentEmail)}\n` +
    `<b>${m.project}:</b> ${escapeHtml(data.projectTitle)}\n` +
    `<b>${m.course}:</b> ${escapeHtml(data.courseTitle)}\n\n` +
    `<a href="${reviewUrl}">${m.open}</a>`

  const promises: Promise<boolean>[] = []

  for (const a of admins) {
    const meta = parseStaffMeta(a.metadata)
    if (!meta.telegramChatId) continue

    promises.push(
      sendMessage(botToken, meta.telegramChatId, text)
        .catch(err => { console.error('Failed to send Telegram taken notification:', err); return false })
    )
  }

  await Promise.allSettled(promises)
}

/**
 * Notify student that their homework was submitted successfully
 */
export async function notifyStudentSubmitted(
  tenantId: string,
  studentId: string,
  data: {
    projectTitle: string
    courseTitle: string
    isRework: boolean
  }
): Promise<void> {
  const botToken = await getBotToken(tenantId)
  if (!botToken) return

  const [locale, student] = await Promise.all([
    getTenantLocale(tenantId),
    prisma.student.findUnique({ where: { id: studentId }, select: { metadata: true } }),
  ])
  if (!student) return

  const meta = parseStudentMeta(student.metadata)
  if (!meta.telegramChatId) return

  const m = t(locale)
  const title = data.isRework ? m.studentReworkSubmitted : m.studentSubmitted
  const text =
    `${title}\n\n` +
    `<b>${m.project}:</b> ${escapeHtml(data.projectTitle)}\n` +
    `<b>${m.course}:</b> ${escapeHtml(data.courseTitle)}\n\n` +
    m.awaitingReview

  try {
    await sendMessage(botToken, meta.telegramChatId, text)
  } catch (error) {
    console.error('Failed to send student submitted notification:', error)
  }
}

/**
 * Notify student that their homework was reviewed
 */
export async function notifyStudentReviewed(
  tenantId: string,
  studentId: string,
  data: {
    projectTitle: string
    courseTitle: string
    status: 'passed' | 'rework' | 'failed'
    score: number | null
    assignmentId: string
  }
): Promise<void> {
  const botToken = await getBotToken(tenantId)
  if (!botToken) return

  const [locale, student] = await Promise.all([
    getTenantLocale(tenantId),
    prisma.student.findUnique({ where: { id: studentId }, select: { metadata: true } }),
  ])
  if (!student) return

  const meta = parseStudentMeta(student.metadata)
  if (!meta.telegramChatId) return

  const m = t(locale)
  let statusText: string
  let emoji: string
  if (data.status === 'passed') {
    emoji = '✅'
    statusText = m.statusPassed
  } else if (data.status === 'rework') {
    emoji = '🔄'
    statusText = m.statusRework
  } else {
    emoji = '❌'
    statusText = m.statusFailed
  }

  const reviewUrl = `${env.APP_URL}/homework`
  const text =
    `<b>${emoji} ${m.studentReviewed}</b>\n\n` +
    `<b>${m.project}:</b> ${escapeHtml(data.projectTitle)}\n` +
    `<b>${m.course}:</b> ${escapeHtml(data.courseTitle)}\n` +
    `<b>${m.status}:</b> ${statusText}` +
    (data.score !== null ? ` (${data.score}%)` : '') + `\n\n` +
    `<a href="${reviewUrl}">${m.open}</a>`

  try {
    await sendMessage(botToken, meta.telegramChatId, text)
  } catch (error) {
    console.error('Failed to send student reviewed notification:', error)
  }
}

/**
 * Get file metadata from Telegram (returns file_path needed for download)
 */
export async function getTelegramFile(
  botToken: string,
  fileId: string
): Promise<{ filePath: string; fileSize?: number } | null> {
  const result = await callTelegram<{ file_path?: string; file_size?: number }>(
    botToken,
    'getFile',
    { file_id: fileId }
  )
  if (!result.ok || !result.result?.file_path) return null
  return { filePath: result.result.file_path, fileSize: result.result.file_size }
}

/**
 * Download a file from Telegram CDN. Bot API has a 20MB download limit.
 */
export async function downloadTelegramFile(
  botToken: string,
  filePath: string
): Promise<Buffer | null> {
  const url = `${TELEGRAM_API_BASE}/file/bot${botToken}/${filePath}`
  const response = await telegramFetch(url, { headers: relayHeaders() }, 'downloadFile')
  if (!response.ok) return null
  const arrayBuffer = await response.arrayBuffer()
  return Buffer.from(arrayBuffer)
}

/**
 * Send a photo. Accepts either a Telegram file_id (same bot, no re-upload) or
 * a public HTTP URL (Telegram fetches it server-side, so the URL must be
 * reachable from Telegram's network). Returns the new message_id or null.
 */
export async function sendPhoto(
  botToken: string,
  chatId: number | string,
  photo: string,
  caption?: string
): Promise<number | null> {
  const result = await callTelegram<{ message_id: number }>(botToken, 'sendPhoto', {
    chat_id: chatId,
    photo,
    ...(caption ? { caption, parse_mode: 'HTML' } : {}),
  })
  return result.ok && result.result ? result.result.message_id : null
}

/**
 * Send a photo via multipart upload of an in-memory buffer. Use this when the
 * image lives somewhere Telegram's servers can't (or shouldn't) fetch it from
 * — e.g. a private S3 bucket, or content uploaded directly by a web user that
 * we don't have a Telegram file_id for. Returns the new message_id (so callers
 * can wire reply mapping) or null on failure.
 */
export async function sendPhotoBuffer(
  botToken: string,
  chatId: number | string,
  buffer: Buffer,
  fileName: string,
  caption?: string
): Promise<number | null> {
  const form = new FormData()
  form.append('chat_id', String(chatId))
  // Bun's Blob handles Buffer directly; cast for the dom FormData typing.
  form.append('photo', new Blob([new Uint8Array(buffer)]), fileName)
  if (caption) {
    form.append('caption', caption)
    form.append('parse_mode', 'HTML')
  }

  const url = `${TELEGRAM_API}${botToken}/sendPhoto`
  const response = await telegramFetch(url, { method: 'POST', headers: relayHeaders(), body: form }, 'sendPhoto')
  const json = await response.json() as TelegramResponse<{ message_id: number }>
  return json.ok && json.result ? json.result.message_id : null
}

/**
 * Forward a message from one chat to another (preserves original media)
 */
export async function forwardMessage(
  botToken: string,
  chatId: number | string,
  fromChatId: number | string,
  messageId: number
): Promise<number | null> {
  const result = await callTelegram<{ message_id: number }>(botToken, 'forwardMessage', {
    chat_id: chatId,
    from_chat_id: fromChatId,
    message_id: messageId,
  })
  return result.ok && result.result ? result.result.message_id : null
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

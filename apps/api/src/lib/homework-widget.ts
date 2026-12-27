/**
 * Homework notification as a Telegram HTML widget (Bot API 10.4).
 *
 * The card is rendered server-side with all data baked into the HTML: every
 * homework event deletes the previous message and sends a fresh one (so the
 * reviewer gets a push), which means the widget never needs live state. The
 * only script is the "Take" button, which asks the bot via
 * TelegramWidget.request('take:<assignmentId>') — see handleWidgetQuery in
 * routes/webhook.ts.
 *
 * Limits enforced by Telegram (https://core.telegram.org/bots/widgets):
 * ≤32768 bytes of HTML and ≤4096 bytes after zlib level 9; no network, no
 * inputs; CSS is a profile (no color-mix, no line-clamp) — unsupported rules
 * are silently dropped, never fatal.
 */

export type WidgetLocale = 'ru' | 'en'

export type CardStatus = 'new' | 'taken' | 'resubmitted' | 'passed' | 'rework' | 'failed'

export interface CardAttempt {
  submittedAt: string // already formatted for the recipient's timezone
  reviewedAt?: string
  result?: 'passed' | 'rework' | 'failed'
  score?: number | null
  preserved?: boolean
}

export interface HomeworkCardView {
  locale: WidgetLocale
  assignmentId: string
  status: CardStatus
  score?: number | null
  studentName: string
  studentEmail: string
  projectTitle: string
  courseTitle: string
  submittedAt?: string
  reviewer?: string
  takenAt?: string
  attempts: CardAttempt[]
  canTake: boolean
}

/** Widget query answers (≤1024 bytes each) understood by the card script. */
export type TakeAnswer = 'ok' | 'taken' | 'gone' | 'denied' | 'unlinked' | 'err'

export const TAKE_PREFIX = 'take:'

const labels = {
  ru: {
    status: {
      new: 'Новая работа',
      taken: 'На проверке',
      resubmitted: 'Доработка отправлена',
      passed: 'Принято',
      rework: 'На доработку',
      failed: 'Не принято',
    },
    student: 'Студент',
    course: 'Курс',
    submitted: 'Сдана',
    reviewer: 'Ревьюер',
    history: 'Попытки',
    awaiting: 'ждёт проверки',
    preserved: 'не сгорела',
    take: 'Взять на проверку',
    answers: {
      wait: 'Беру…',
      ok: 'Взято — работа твоя',
      taken: 'Уже взял другой ревьюер',
      gone: 'Работа уже не ждёт проверки',
      denied: 'Нет доступа к этому курсу',
      unlinked: 'Telegram не привязан к ревьюеру',
      err: 'Не вышло, попробуй ещё раз',
    },
  },
  en: {
    status: {
      new: 'New submission',
      taken: 'Under review',
      resubmitted: 'Rework submitted',
      passed: 'Passed',
      rework: 'Needs rework',
      failed: 'Failed',
    },
    student: 'Student',
    course: 'Course',
    submitted: 'Submitted',
    reviewer: 'Reviewer',
    history: 'Attempts',
    awaiting: 'awaiting review',
    preserved: 'not counted',
    take: 'Take for review',
    answers: {
      wait: 'Taking…',
      ok: 'Taken — it is yours',
      taken: 'Another reviewer took it',
      gone: 'No longer waiting for review',
      denied: 'No access to this course',
      unlinked: 'Telegram is not linked to a reviewer',
      err: 'Failed, try again',
    },
  },
} as const

// Pill tints read on both light and dark bubbles; text stays the theme color.
const statusStyle: Record<CardStatus, { icon: string; bg: string }> = {
  new: { icon: '📝', bg: 'rgba(0,122,255,.16)' },
  taken: { icon: '👀', bg: 'rgba(255,149,0,.18)' },
  resubmitted: { icon: '🔄', bg: 'rgba(175,82,222,.18)' },
  passed: { icon: '✅', bg: 'rgba(52,199,89,.2)' },
  rework: { icon: '🔄', bg: 'rgba(255,149,0,.18)' },
  failed: { icon: '❌', bg: 'rgba(255,59,48,.16)' },
}

const resultIcon = { passed: '✅', rework: '🔄', failed: '❌' } as const

// Keep the bubble well under the 600px cap on a 320px-wide phone.
const MAX_ATTEMPTS_SHOWN = 4
const MAX_FIELD_CHARS = 120

function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function clip(text: string): string {
  const s = text.trim()
  return s.length > MAX_FIELD_CHARS ? `${s.slice(0, MAX_FIELD_CHARS - 1)}…` : s
}

function row(key: string, value: string, sub?: string): string {
  const subHtml = sub ? `<div class="s">${esc(clip(sub))}</div>` : ''
  return `<div class="r"><div class="k">${esc(key)}</div><div class="v"><div class="e">${esc(clip(value))}</div>${subHtml}</div></div>`
}

const CSS =
  'body{margin:0;padding:10px 12px 6px}' +
  '.t{display:flex;align-items:center;gap:8px;margin-bottom:6px}' +
  '.p{font-size:13px;font-weight:600;padding:3px 10px;border-radius:999px}' +
  '.sc{margin-left:auto;font-size:15px;font-weight:700}' +
  'h3{margin:4px 0 8px;font-size:17px;line-height:1.25}' +
  '.r{display:flex;gap:10px;font-size:14px;line-height:1.35;margin:3px 0}' +
  '.k{flex:0 0 72px;color:var(--tg-theme-hint-color)}' +
  '.v{flex:1;min-width:0}' +
  '.e{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
  '.s{font-size:12px;color:var(--tg-theme-hint-color);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
  '.h{margin-top:8px;padding-top:6px;border-top:1px solid var(--tg-theme-section-separator-color)}' +
  '.hl{font-size:12px;color:var(--tg-theme-hint-color);margin-bottom:2px}' +
  '.a{font-size:13px;line-height:1.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
  '.a b{font-weight:600}' +
  'button{width:100%;margin-top:10px}' +
  '#m{font-size:12px;text-align:center;color:var(--tg-theme-hint-color);margin-top:4px}'

function attemptLine(view: HomeworkCardView, num: number, a: CardAttempt): string {
  const L = labels[view.locale]
  let line = `<b>${num}.</b> ${esc(a.submittedAt)} → `
  if (!a.result) return `<div class="a">${line}${esc(L.awaiting)}</div>`
  line += `${resultIcon[a.result]} ${esc(L.status[a.result])}`
  if (a.score != null) line += ` · ${a.score}%`
  if (a.preserved) line += ` · ${esc(L.preserved)}`
  if (a.reviewedAt) line += ` <span class="s">${esc(a.reviewedAt)}</span>`
  return `<div class="a">${line}</div>`
}

/** Script for the Take button. Strings are injected as JSON (with `<` escaped). */
function takeScript(view: HomeworkCardView): string {
  const L = labels[view.locale]
  const payload = JSON.stringify({ q: `${TAKE_PREFIX}${view.assignmentId}`, a: L.answers }).replace(/</g, '\\u003c')
  // request() must be called synchronously inside the tap handler.
  return (
    `<script>(function(){var D=${payload},W=window.TelegramWidget,b=document.getElementById('b'),m=document.getElementById('m');` +
    `if(!W||!b)return;b.addEventListener('click',function(){var p;try{p=W.request(D.q)}catch(e){m.textContent=D.a.err;return}` +
    `b.disabled=true;m.textContent=D.a.wait;p.then(function(r){var x=r&&r.result;m.textContent=D.a[x]||D.a.err;` +
    `if(x!=='ok'&&x!=='taken'&&x!=='gone')b.disabled=false},function(){b.disabled=false;m.textContent=D.a.err})})})()</script>`
  )
}

export function renderHomeworkWidgetHtml(view: HomeworkCardView): string {
  const L = labels[view.locale]
  const st = statusStyle[view.status]

  let html = `<style>${CSS}</style>`
  html += `<div class="t"><span class="p" style="background:${st.bg}">${st.icon} ${esc(L.status[view.status])}</span>`
  if (view.status === 'passed' && view.score != null) html += `<span class="sc">${view.score}%</span>`
  html += `</div>`

  html += `<h3>${esc(clip(view.projectTitle))}</h3>`

  const showEmail = view.studentName && view.studentName !== view.studentEmail
  html += row(L.student, showEmail ? view.studentName : view.studentEmail, showEmail ? view.studentEmail : undefined)
  html += row(L.course, view.courseTitle)
  if (view.submittedAt) html += row(L.submitted, view.submittedAt)
  if (view.reviewer) html += row(L.reviewer, view.reviewer, view.takenAt)

  // History only once there is something beyond the first pending attempt
  const hasHistory = view.attempts.some(a => a.result) || view.attempts.length > 1
  if (hasHistory) {
    const start = Math.max(0, view.attempts.length - MAX_ATTEMPTS_SHOWN)
    html += `<div class="h"><div class="hl">${esc(L.history)}</div>`
    for (let i = start; i < view.attempts.length; i++) {
      html += attemptLine(view, i + 1, view.attempts[i]!)
    }
    html += `</div>`
  }

  if (view.canTake) {
    html += `<button id="b">${esc(L.take)}</button><div id="m"></div>`
    html += takeScript(view)
  }

  return html
}

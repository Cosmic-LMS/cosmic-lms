import { describe, expect, test } from 'bun:test'
import { deflateSync } from 'node:zlib'
import { renderHomeworkWidgetHtml, type HomeworkCardView } from '../../src/lib/homework-widget'

const base: HomeworkCardView = {
  locale: 'ru',
  assignmentId: '3f2b6c1e-8a4d-4f7e-9b2a-1c5d7e9f0a12',
  status: 'new',
  studentName: 'Иван Иванов',
  studentEmail: 'ivan@example.com',
  projectTitle: 'Тест-кейсы для формы регистрации',
  courseTitle: 'Тестирование веб-приложений',
  submittedAt: '11.11.2026, 14:20 GMT+3',
  attempts: [{ submittedAt: '11.11, 14:20' }],
  canTake: true,
}

// Telegram refuses widgets over 32768 bytes of HTML or 4096 bytes after zlib -9
function sizes(html: string) {
  const bytes = Buffer.byteLength(html, 'utf8')
  const compressed = deflateSync(Buffer.from(html, 'utf8'), { level: 9 }).length
  return { bytes, compressed }
}

describe('homework widget', () => {
  test('worst case stays within Telegram size limits', () => {
    const long = 'Очень длинное название проекта с кириллицей и подробностями '.repeat(10)
    const html = renderHomeworkWidgetHtml({
      ...base,
      status: 'resubmitted',
      studentName: long,
      projectTitle: long,
      courseTitle: long,
      reviewer: `${long} (@reviewer_username)`,
      takenAt: '11.11.2026, 15:00 GMT+3',
      attempts: Array.from({ length: 10 }, (_, i) => ({
        submittedAt: `0${i}.11, 12:00`,
        reviewedAt: `0${i}.11, 13:00`,
        result: 'rework' as const,
        score: 40 + i,
        preserved: i % 2 === 0,
      })),
      canTake: true,
    })
    const { bytes, compressed } = sizes(html)
    expect(bytes).toBeLessThanOrEqual(32768)
    expect(compressed).toBeLessThanOrEqual(4096)
  })

  test('escapes user-provided text', () => {
    const html = renderHomeworkWidgetHtml({ ...base, projectTitle: '<img src=x onerror=alert(1)>' })
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
  })

  test('take button only when the card can be taken', () => {
    expect(renderHomeworkWidgetHtml(base)).toContain(`take:${base.assignmentId}`)
    const taken = renderHomeworkWidgetHtml({ ...base, status: 'taken', canTake: false, reviewer: 'Петя' })
    expect(taken).not.toContain('<button')
    expect(taken).not.toContain('<script')
  })

  test('take query fits the 64-byte request limit', () => {
    expect(Buffer.byteLength(`take:${base.assignmentId}`)).toBeLessThanOrEqual(64)
  })

  test('script payload cannot close the script tag', () => {
    const html = renderHomeworkWidgetHtml(base)
    const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'))
    expect(script).not.toContain('</')
  })
})

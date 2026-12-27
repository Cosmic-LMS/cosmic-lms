/**
 * The demo's fixture server, checked against the shapes the app actually reads.
 *
 * The point of these is not that the mock returns *something* — it is that the
 * envelopes match what the API clients unwrap. A demo whose /curriculum/courses
 * answers `[...]` instead of `{ courses: [...] }` shows a guest an empty
 * library, and nothing in a type check catches it: both sides are `any` by the
 * time JSON is involved.
 */
import { describe, expect, it, beforeEach } from 'bun:test'
import { answerDemoRequest, resetDemoState } from '@/app/demo/server'
import { DEMO_CURRENT_LESSON_ID, DEMO_COURSE_SLUG, ALL_LESSONS } from '@/app/demo/fixtures/course'

const ctx = { role: 'student', locale: 'en' } as const
const API = 'https://api.example.test'

async function get(path: string) {
  const response = await answerDemoRequest(new URL(API + path), 'GET', {}, ctx)
  return { status: response.status, body: await response.json() }
}

async function post(path: string, body: Record<string, unknown> = {}) {
  const response = await answerDemoRequest(new URL(API + path), 'POST', body, ctx)
  return { status: response.status, body: await response.json() }
}

describe('demo server', () => {
  beforeEach(() => {
    resetDemoState('student')
  })

  it('answers the auth check with the seated user', async () => {
    const { body } = await get('/api/auth/me')
    expect(body.roles).toEqual(['student'])
    expect(body.id).toBe('demo-student')
  })

  it('wraps courses and enrollments the way the API clients unwrap them', async () => {
    const courses = await get('/curriculum/courses')
    expect(Array.isArray(courses.body.courses)).toBe(true)

    const enrollments = await get('/curriculum/enrollments/demo-student')
    expect(enrollments.body.enrollments[0].courseId).toBe(courses.body.courses[0].id)
  })

  it('prices the plans in cents, like the real billing API', async () => {
    const { body } = await get('/cloud/billing/plans')
    const prices = Object.fromEntries(
      body.plans.map((plan: { tier: string; priceMonthly: number }) => [plan.tier, plan.priceMonthly]),
    )
    expect(prices).toEqual({ free: 0, indie: 1000, pro: 3900 })
    // Hard limits: the page must not offer paid extra usage.
    expect(body.billing.capabilities.usageBilling).toBe(false)
  })

  it('serves the written-out lesson with every block kind', async () => {
    const { body } = await get(`/curriculum/lessons/${DEMO_CURRENT_LESSON_ID}/content`)
    const kinds = body.contentBlocks.map((block: { type: string }) => block.type)

    expect(kinds).toContain('text')
    expect(kinds).toContain('video')
    expect(kinds).toContain('test')
    expect(kinds).toContain('task')
  })

  it('keeps the SQL task nested inside a modal, where the renderer looks for it', async () => {
    // A top-level sql-task renders as "unsupported block type" — the lesson
    // renderer only knows the nested form. This test is the guard against a
    // future edit flattening it back out.
    const { body } = await get(`/curriculum/lessons/${DEMO_CURRENT_LESSON_ID}/content`)
    const modal = body.contentBlocks.find((block: { type: string }) => block.type === 'modal')
    const nested = modal.content.blocks.map((block: { type: string }) => block.type)

    expect(nested).toContain('sql-task')
  })

  it('resolves a lesson slug the way the slug route does', async () => {
    const lesson = ALL_LESSONS[0]!
    const { body } = await get(`/curriculum/lessons/resolve/${DEMO_COURSE_SLUG}/${lesson.slug}`)
    expect(body.lessonId).toBe(lesson.id)
  })

  it('reflects a completed lesson back into the sidebar', async () => {
    const target = 9104

    const before = await get(`/curriculum/lessons/${target}/course-structure`)
    const findLesson = (body: any) =>
      body.sections.flatMap((s: any) => s.lessons).find((l: any) => l.id === target)
    expect(findLesson(before.body).isCompleted).toBe(false)

    await post(`/curriculum/lessons/${target}/progress`, { status: 'completed' })

    const after = await get(`/curriculum/lessons/${target}/course-structure`)
    expect(findLesson(after.body).isCompleted).toBe(true)
  })

  it('refuses writes that would only mean something on a real server', async () => {
    const { status, body } = await post('/settings/team', { email: 'someone@example.com' })
    expect(status).toBe(403)
    expect(body.demo).toBe(true)
  })
})

describe('the demo SQL database', () => {
  it('answers a correct query with real rows and marks it correct', async () => {
    const { body } = await post('/databases/demo-shop/query', {
      query: "SELECT name, city FROM customers WHERE city = 'Lisbon'",
      expectedQuery: "SELECT name, city FROM customers WHERE city = 'Lisbon'",
    })

    expect(body.success).toBe(true)
    expect(body.rowCount).toBe(3)
    expect(body.validation.isCorrect).toBe(true)
  })

  it('reports an unknown column the way a database would', async () => {
    const { body } = await post('/databases/demo-shop/query', {
      query: 'SELECT nombre FROM customers',
    })

    expect(body.success).toBe(false)
    expect(body.error).toContain('nombre')
  })

  it('runs a valid query that answers a different question, and says so', async () => {
    const { body } = await post('/databases/demo-shop/query', {
      query: 'SELECT name FROM customers',
      expectedQuery: "SELECT name, city FROM customers WHERE city = 'Lisbon'",
    })

    expect(body.success).toBe(true)
    expect(body.rowCount).toBe(6)
    expect(body.validation.isCorrect).toBe(false)
  })
})

describe('homework handover between seats', () => {
  beforeEach(() => {
    resetDemoState('student')
  })

  it("puts the visitor's own submission at the top of the reviewer queue", async () => {
    const student = { role: 'student', locale: 'en' } as const
    const teacher = { role: 'teacher', locale: 'en' } as const

    await answerDemoRequest(
      new URL(API + '/curriculum/assignments'),
      'POST',
      { projectId: 701, content: 'my three questions' },
      student
    )

    const response = await answerDemoRequest(
      new URL(API + '/curriculum/assignments/reviewer'),
      'GET',
      {},
      teacher
    )
    const body = await response.json()

    expect(body.assignments[0].content).toBe('my three questions')
    expect(body.assignments.length).toBe(3)
  })

  const teacher = { role: 'teacher', locale: 'en' } as const
  const student = { role: 'student', locale: 'en' } as const
  const call = async (
    seat: typeof teacher | typeof student,
    method: string,
    path: string,
    body: Record<string, unknown> = {}
  ) => (await answerDemoRequest(new URL(API + path), method, body, seat)).json()
  const queue = '/curriculum/assignments/reviewer'

  it('still shows a taken work as taken when the page loads it again', async () => {
    await call(teacher, 'POST', '/curriculum/assignments/demo-a1/take')

    const { assignment } = await call(teacher, 'GET', '/curriculum/assignments/demo-a1')
    expect(assignment.status).toBe('on_review')
    expect(assignment.reviewerId).toBe('demo-teacher')

    const waiting = await call(teacher, 'GET', `${queue}?status=waiting&page=1&limit=20`)
    expect(waiting.assignments.map((item: { id: string }) => item.id)).toEqual(['demo-a2'])
    expect(waiting.pagination).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 })
  })

  it('carries a verdict to the student and takes the reworked answer back', async () => {
    const sent = await call(student, 'POST', '/curriculum/assignments', { content: 'first try' })
    const path = `/curriculum/assignments/${sent.assignment.id}`

    await call(teacher, 'POST', `${path}/take`)
    await call(teacher, 'POST', `${path}/review`, { score: 40, comment: 'One more go' })

    const returned = await call(student, 'GET', '/curriculum/assignments/student')
    expect(returned.assignments).toHaveLength(1)
    expect(returned.assignments[0]).toMatchObject({
      status: 'rework',
      score: 40,
      reviewerComment: 'One more go',
    })

    await call(student, 'POST', `${path}/rework`, { content: 'second try' })
    const again = await call(teacher, 'GET', path)
    expect(again.assignment).toMatchObject({ status: 'waiting', content: 'second try' })
    expect(again.assignment.score).toBeUndefined()

    await call(teacher, 'POST', `${path}/review`, { score: 90 })
    const passed = await call(teacher, 'GET', path)
    expect(passed.assignment.status).toBe('passed')
  })
})

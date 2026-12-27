/**
 * The demo's server: every `/api/*` and every call to the platform API,
 * answered from fixtures inside the browser.
 *
 * The demo shows the product's own screens whole — the same lesson view, the
 * same editor, the same review queue. That is the entire point: a mock layout
 * forked for marketing drifts away from the product within a month and starts
 * lying exactly where the demo promises honesty. But those screens talk to an
 * API, and a guest has no session: every call would come back 401 and the
 * visitor would meet a login redirect instead of a product.
 *
 * So what is replaced is not a component but `fetch`. No extra props, no forked
 * screens; the only place the demo diverges from the product is the boundary
 * with a server it does not have.
 *
 * Three kinds of answer, and the difference is the demo's honesty:
 *
 *   - Reads come straight from fixtures.
 *   - Progress a visitor makes during the tour — a lesson ticked off, a quiz
 *     answered — is kept in the tab and reflected back. Refusing here would
 *     leave the main verb of an LMS as a button that declines, and the state
 *     dies with the tab, which is what the banner says.
 *   - Writes that only mean something on a real server — submitting homework
 *     for grading, changing a school's settings, inviting staff — are answered
 *     with an invitation to sign up. Claiming something was saved and then
 *     serving the same fixture back is the one lie a demo cannot afford.
 */
import type { Locale } from '@/constants/locales'
import type { DemoRole } from './config'
import type { Assignment } from '@/app/types'
import { demoUser } from './fixtures/user'
import {
  ALL_LESSONS,
  DEMO_COURSE_SLUG,
  DEMO_CURRENT_LESSON_ID,
  courseStructure,
  lessonById,
  lessonContent,
} from './fixtures/course'
import { DEMO_MOMENTUM, demoActivity, demoCourse, demoEnrollment } from './fixtures/catalog'
import { DEFAULT_FEATURE_FLAGS } from '@/app/api/settings'
import { demoDatabaseInfo, runDemoQuery } from './fixtures/sql'
import { demoProject, demoQueue } from './fixtures/homework'
import { demoCareerGraph } from './fixtures/career'
import {
  demoDetailedUsage,
  demoPlans,
  demoSubscription,
  demoUsage,
} from './fixtures/billing'
import {
  demoSchoolCourses,
  demoSchoolOverview,
  demoStudentDetail,
  demoStudents,
  demoStudentsAnalytics,
} from './fixtures/school'
import {
  COURSE_DESCRIPTION,
  COURSE_TITLE,
  DEMO_COURSE_ID,
  DEMO_PROFESSION_ID,
  DEMO_PROJECT_ID,
  PROFESSION_TITLE,
  SECTIONS,
} from './fixtures/course'

export interface DemoContext {
  role: DemoRole
  locale: Locale
}

/* ========================= Session state ========================= */

/**
 * What the visitor changed while looking around.
 *
 * Held in `sessionStorage` rather than in a module variable: the lesson view
 * navigates between lessons with a full page load in some paths, and progress
 * that vanishes on the way to the next lesson reads as a broken product rather
 * than as a demo being careful. It dies with the tab, which is the promise the
 * banner makes.
 */
/**
 * Session storage, with a fallback for when there is none.
 *
 * Safari in private mode throws on `sessionStorage`, and the unit tests run
 * without a DOM at all. Losing the tour's progress in either case is worse than
 * keeping it in a module variable that dies with the page anyway.
 */
const memory = new Map<string, string>()

function readKey(key: string): string | null {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage.getItem(key)
  } catch {
    // Blocked (private mode) — fall through to memory
  }
  return memory.get(key) ?? null
}

function writeKey(key: string, value: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, value)
      return
    }
  } catch {
    // Blocked or full — fall through to memory
  }
  memory.set(key, value)
}

function clearKey(key: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key)
  } catch {
    // Nothing to clear there
  }
  memory.delete(key)
}

const STATE_KEY_PREFIX = 'cosmic_demo_state'

/** Per-seat, so a student's ticked-off lessons do not follow them into the admin's day. */
function stateKey(role: DemoRole): string {
  return `${STATE_KEY_PREFIX}_${role}`
}

interface DemoState {
  /** Lesson ids the visitor completed during the tour. */
  completed: number[]
  /**
   * Whatever the lesson view keeps per lesson — which blocks are done, what was
   * answered. Stored opaquely, exactly as the real API stores `customInfo`:
   * the demo has no business knowing the shape, and a mock that keeps half of
   * it makes the lesson reopen with its blocks collapsed again.
   */
  info: Record<string, Record<string, unknown>>
}

const EMPTY_STATE: DemoState = { completed: [], info: {} }

/**
 * The one thing two seats share.
 *
 * Everything else is per-role on purpose, but homework only means anything as a
 * handover: a visitor submits as the student, switches seat, and finds their own
 * work at the top of the reviewer's queue. Splitting this per-role would leave
 * the queue showing two strangers and the tour never connecting.
 */
const SHARED_KEY = 'cosmic_demo_shared'

interface SharedState {
  submissions: Array<{
    id: string
    content: string
    submittedAt: string
  }>
  /**
   * What the reviewer did with each piece of work, by assignment id.
   *
   * The review page takes or grades a work and then loads it again, exactly as
   * it does against the real API. An answer that is only right once leaves the
   * page showing "waiting" and the button looking dead.
   */
  reviews?: Record<string, Partial<Assignment>>
}

function readShared(): SharedState {
  const raw = readKey(SHARED_KEY)
  if (!raw) return { submissions: [] }
  try {
    return JSON.parse(raw) as SharedState
  } catch {
    return { submissions: [] }
  }
}

function writeShared(state: SharedState): void {
  writeKey(SHARED_KEY, JSON.stringify(state))
}

function readState(role: DemoRole): DemoState {
  const raw = readKey(stateKey(role))
  if (!raw) return { completed: [], info: {} }
  try {
    return { ...EMPTY_STATE, ...(JSON.parse(raw) as DemoState) }
  } catch {
    return { completed: [], info: {} }
  }
}

function writeState(role: DemoRole, state: DemoState): void {
  writeKey(stateKey(role), JSON.stringify(state))
}

export function resetDemoState(role: DemoRole): void {
  clearKey(stateKey(role))
  clearKey(SHARED_KEY)
}

function isCompleted(role: DemoRole, lessonId: number): boolean {
  return Boolean(lessonById(lessonId)?.isCompleted) || readState(role).completed.includes(lessonId)
}

/* ========================= Responses ========================= */

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/**
 * A refusal that reads as an invitation rather than a breakage. Anything the
 * demo will not do ends here, so there is exactly one place to keep the wording
 * honest.
 */
function invite(locale: Locale): Response {
  return json(
    {
      error:
        locale === 'ru'
          ? 'Это демо — здесь ничего не сохраняется. Заведите школу, чтобы работать с настоящими данными.'
          : 'This is a demo — nothing is saved here. Create a school to work with real data.',
      demo: true,
    },
    403
  )
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Every piece of work in the queue, with whatever a reviewer has done to it. */
function allAssignments(ctx: DemoContext): Assignment[] {
  const reviews = readShared().reviews ?? {}
  return [...ownSubmissions(ctx), ...demoQueue(ctx.locale)].map((item) => ({
    ...item,
    ...reviews[item.id],
  }))
}

function findAssignment(ctx: DemoContext, id: string | undefined): Assignment | undefined {
  return allAssignments(ctx).find((item) => item.id === id)
}

function saveReview(id: string, review: Partial<Assignment>): void {
  const shared = readShared()
  shared.reviews = { ...shared.reviews, [id]: { ...shared.reviews?.[id], ...review } }
  writeShared(shared)
}

function reviewerFields(role: DemoRole): Partial<Assignment> {
  const reviewer = demoUser(role)
  return { reviewerId: reviewer.id, reviewerName: `${reviewer.firstName} ${reviewer.lastName}` }
}

/**
 * The visitor's own homework, in the shape both seats read.
 *
 * Built from the same project fixture the student saw, so the criteria a
 * reviewer grades against are the criteria the task promised.
 */
function ownSubmissions(ctx: DemoContext) {
  const project = demoProject(ctx.locale)

  return readShared().submissions.map((submission, index) => ({
    id: submission.id,
    studentId: 'demo-student',
    projectId: DEMO_PROJECT_ID,
    content: submission.content,
    status: 'waiting' as const,
    submittedAt: submission.submittedAt,
    attemptCount: index + 1,
    projectTitle: project.title,
    projectDescription: project.description,
    projectCriterias: project.criterias,
    courseId: DEMO_COURSE_ID,
    courseTitle: COURSE_TITLE[ctx.locale],
    passThreshold: project.passThreshold,
    studentName: `${demoUser('student').firstName} ${demoUser('student').lastName}`,
    studentEmail: demoUser('student').email,
  }))
}

/**
 * The invented school the demo wears.
 *
 * A made-up name rather than "CosmicLMS": the product is white labelled, and a
 * demo showing the vendor's own name hides the feature a school is buying.
 */
function demoBranding(locale: Locale) {
  return {
    slug: 'demo',
    schoolName: locale === 'ru' ? 'Школа Меридиан' : 'Meridian School',
    schoolTagline: locale === 'ru' ? 'Демо-школа' : 'Demo school',
    schoolIcon: null,
    schoolLogo: null,
    publicRegistrationEnabled: true,
    googleOauthEnabled: false,
    timezone: null,
  }
}

/* ========================= The router ========================= */

type Params = Record<string, string>

/**
 * Path matching by segments. A regex table would be shorter and unreadable at
 * the exact moment it is wrong.
 */
function match(pattern: string, pathname: string): Params | null {
  const patternParts = pattern.split('/').filter(Boolean)
  const pathParts = pathname.split('/').filter(Boolean)
  if (patternParts.length !== pathParts.length) return null

  const params: Params = {}
  for (let i = 0; i < patternParts.length; i += 1) {
    const expected = patternParts[i] ?? ''
    const actual = pathParts[i] ?? ''
    if (expected.startsWith(':')) {
      params[expected.slice(1)] = decodeURIComponent(actual)
    } else if (expected !== actual) {
      return null
    }
  }
  return params
}

interface Route {
  method: string
  path: string
  handle: (
    params: Params,
    body: Body,
    ctx: DemoContext,
    url: URL
  ) => Response | Promise<Response>
}

type Body = Record<string, unknown>

const routes: Route[] = [
  /* ---------- Who is looking ---------- */

  {
    method: 'GET',
    path: '/api/auth/me',
    handle: (_params, _body, ctx) => json(demoUser(ctx.role)),
  },

  /* ---------- A lesson ---------- */

  {
    method: 'GET',
    path: '/curriculum/lessons/:id',
    // The editor loads a lesson through the curriculum route, not the editor
    // one — same lesson, different door.
    handle: (params, _body, ctx) => {
      const content = lessonContent(Number(params.id), ctx.locale)
      return content ? json({ lesson: content.lesson }) : json({ error: 'Not found' }, 404)
    },
  },
  {
    method: 'GET',
    path: '/curriculum/lessons/:id/content',
    handle: (params, _body, ctx) => {
      const content = lessonContent(Number(params.id), ctx.locale)
      return content ? json(content) : json({ error: 'Not found' }, 404)
    },
  },
  {
    method: 'GET',
    path: '/curriculum/lessons/:id/course-structure',
    handle: (params, _body, ctx) => {
      const structure = courseStructure(Number(params.id), ctx.locale)
      const done = readState(ctx.role).completed

      return json({
        ...structure,
        sections: structure.sections.map((section) => ({
          ...section,
          lessons: section.lessons.map((lesson) => ({
            ...lesson,
            isCompleted: lesson.isCompleted || done.includes(lesson.id),
          })),
        })),
      })
    },
  },
  {
    method: 'GET',
    path: '/curriculum/lessons/:id/progress',
    handle: (params, _body, ctx) => {
      const lessonId = Number(params.id)
      const state = readState(ctx.role)

      return json({
        progress: {
          id: lessonId,
          userId: demoUser(ctx.role).id,
          lessonId,
          isCompleted: isCompleted(ctx.role, lessonId),
          customInfo: state.info[String(lessonId)] ?? null,
        },
      })
    },
  },
  {
    method: 'POST',
    path: '/curriculum/lessons/:id/progress',
    handle: (params, body, ctx) => {
      const lessonId = Number(params.id)
      const state = readState(ctx.role)

      if (body.status === 'completed' && !state.completed.includes(lessonId)) {
        state.completed.push(lessonId)
      }
      if (body.customInfo && typeof body.customInfo === 'object') {
        state.info[String(lessonId)] = body.customInfo as Record<string, unknown>
      }
      writeState(ctx.role, state)

      return json({
        progress: {
          id: lessonId,
          userId: demoUser(ctx.role).id,
          lessonId,
          isCompleted: body.status === 'completed',
          customInfo: state.info[String(lessonId)] ?? null,
        },
      })
    },
  },
  {
    method: 'DELETE',
    path: '/curriculum/lessons/:id/progress',
    handle: (params, _body, ctx) => {
      const lessonId = Number(params.id)
      const state = readState(ctx.role)
      state.completed = state.completed.filter((id) => id !== lessonId)
      delete state.info[String(lessonId)]
      writeState(ctx.role, state)
      return json({ success: true })
    },
  },
  {
    method: 'GET',
    path: '/curriculum/lessons/:id/relationships',
    // The demo course is a straight line, so there is nothing branching to show
    handle: () => json({ incoming: [], outgoing: [] }),
  },
  {
    method: 'GET',
    path: '/curriculum/lessons/resolve/:courseSlug/:lessonSlug',
    handle: (params) => {
      const lesson = ALL_LESSONS.find((item) => item.slug === params.lessonSlug)
      if (!lesson || params.courseSlug !== DEMO_COURSE_SLUG) {
        return json({ error: 'Not found' }, 404)
      }
      return json({ lessonId: lesson.id, courseSlug: DEMO_COURSE_SLUG, lessonSlug: lesson.slug })
    },
  },

  /* ---------- The library and the dashboard ---------- */

  {
    method: 'GET',
    path: '/curriculum/courses',
    handle: (_params, _body, ctx) => json({ courses: [demoCourse(ctx.locale)] }),
  },
  {
    method: 'GET',
    path: '/curriculum/enrollments/:userId',
    handle: (params) => json({ enrollments: [demoEnrollment(params.userId ?? 'demo-student')] }),
  },
  {
    method: 'GET',
    path: '/curriculum/activity/:userId',
    handle: () => json(demoActivity()),
  },
  {
    method: 'GET',
    path: '/curriculum/professions',
    handle: (_params, _body, ctx) => {
      const course = demoCourse(ctx.locale)
      return json({ professions: [{ ...course.profession, coursesCount: 1 }] })
    },
  },
  {
    method: 'GET',
    path: '/curriculum/professions/last-active',
    handle: (_params, _body, ctx) => json({ professionId: demoCourse(ctx.locale).professionId }),
  },
  {
    method: 'GET',
    path: '/curriculum/professions/:id/courses',
    handle: (_params, _body, ctx) => json({ courses: [demoCourse(ctx.locale)] }),
  },

  /* ---------- The counters in the top bar ---------- */

  {
    method: 'GET',
    path: '/curriculum/momentum',
    handle: () => json(DEMO_MOMENTUM),
  },
  {
    method: 'POST',
    path: '/curriculum/momentum/record',
    handle: () => json({ ok: true }),
  },
  {
    method: 'GET',
    path: '/curriculum/notifications',
    handle: () => json({ notifications: [], unreadCount: 0, telegramPromo: false }),
  },

  /* ---------- The course as a map ---------- */

  {
    method: 'GET',
    path: '/curriculum/career-graph/professions/:id/data',
    handle: (_params, _body, ctx) =>
      json(demoCareerGraph(ctx.locale, readState(ctx.role).completed)),
  },

  /* ---------- Certificates and billing ---------- */

  {
    method: 'GET',
    path: '/certificates/settings',
    handle: () =>
      json({
        settings: {
          enabled: true,
          // Above the demo student's progress on purpose: the certificate is
          // something the course leads to, and handing one out at 25% would
          // teach a visitor the opposite of what the feature is for.
          minProgressPercent: 80,
          allowStudentGeneration: true,
          signatureType: 'text',
          signatureText: 'Meridian School',
        },
      }),
  },
  {
    method: 'GET',
    path: '/certificates/my',
    handle: () => json({ certificates: [] }),
  },
  {
    method: 'GET',
    path: '/payments/providers',
    // The demo sells nothing: an invented checkout is the one screen where a
    // mock could be mistaken for a real transaction.
    handle: () => json({ providers: [] }),
  },

  /* ---------- Billing (cloud edition) ---------- */

  {
    method: 'GET',
    path: '/cloud/billing/subscription',
    handle: () => json(demoSubscription()),
  },
  { method: 'GET', path: '/cloud/billing/plans', handle: () => json(demoPlans()) },
  { method: 'GET', path: '/cloud/billing/usage', handle: () => json(demoUsage()) },
  {
    method: 'GET',
    path: '/cloud/billing/usage/detailed',
    handle: () => json(demoDetailedUsage()),
  },
  {
    method: 'GET',
    path: '/cloud/storage/usage',
    handle: () => {
      const detailed = demoDetailedUsage()
      return json({ totalBytes: detailed.files.storageBytes, fileCount: detailed.files.count })
    },
  },
  {
    method: 'GET',
    path: '/cloud/storage/usage/combined',
    handle: () => json(demoDetailedUsage()),
  },
  {
    method: 'GET',
    path: '/cloud/video/usage',
    handle: () => {
      const detailed = demoDetailedUsage()
      return json({
        storageBytes: detailed.video.storageBytes,
        bandwidthBytes: detailed.video.bandwidthBytes,
        videoCount: detailed.video.count,
      })
    },
  },
  { method: 'GET', path: '/cloud/video/usage/monthly', handle: () => json({ months: [] }) },
  {
    method: 'GET',
    path: '/cloud/video/usage/snapshot',
    handle: () => {
      const detailed = demoDetailedUsage()
      return json({ storageBytes: detailed.video.storageBytes, videoCount: detailed.video.count })
    },
  },

  /* ---------- The school, as an administrator sees it ---------- */

  {
    method: 'GET',
    path: '/curriculum/students',
    handle: (_params, _body, _ctx, url) => {
      const students = demoStudents()
      const status = url.searchParams.get('status')
      const search = (url.searchParams.get('search') ?? '').toLowerCase()

      // Filtering happens here rather than being ignored: an admin trying the
      // filters is checking whether the product works, and a list that never
      // changes answers no.
      const filtered = students.filter((student) => {
        if (status && student.status !== status) return false
        if (!search) return true
        const name = `${student.firstName} ${student.lastName} ${student.email}`.toLowerCase()
        return name.includes(search)
      })

      return json({
        students: filtered,
        pagination: { total: filtered.length, page: 1, limit: 50, totalPages: 1 },
      })
    },
  },
  {
    method: 'GET',
    path: '/curriculum/students/:id',
    handle: (params, _body, ctx) => {
      const detail = demoStudentDetail(params.id ?? '', ctx.locale)
      return detail ? json({ student: detail }) : json({ error: 'Not found' }, 404)
    },
  },
  {
    method: 'GET',
    path: '/curriculum/analytics/school/overview',
    handle: () => json(demoSchoolOverview()),
  },
  {
    method: 'GET',
    path: '/curriculum/analytics/school/courses',
    handle: (_params, _body, ctx) => json(demoSchoolCourses(ctx.locale)),
  },
  {
    method: 'GET',
    path: '/curriculum/analytics/students',
    handle: (_params, _body, ctx) => json(demoStudentsAnalytics(ctx.locale)),
  },
  {
    method: 'GET',
    path: '/curriculum/feedback/admin/inbox',
    handle: () => json({ items: [], nextCursor: null }),
  },

  /* ---------- The course editor ---------- */

  {
    method: 'GET',
    path: '/editor/professions',
    handle: (_params, _body, ctx) =>
      json({
        professions: [
          {
            id: DEMO_PROFESSION_ID,
            title: PROFESSION_TITLE[ctx.locale],
            slug: 'data-analyst',
            description: COURSE_DESCRIPTION[ctx.locale],
            position: 1,
            isActive: true,
          },
        ],
      }),
  },
  {
    method: 'GET',
    path: '/editor/courses',
    handle: (_params, _body, ctx) => json({ courses: [demoCourse(ctx.locale)] }),
  },
  {
    method: 'GET',
    path: '/editor/sections',
    handle: (_params, _body, ctx) =>
      json({
        sections: SECTIONS.map((section, index) => ({
          id: section.id,
          courseId: DEMO_COURSE_ID,
          title: section.title[ctx.locale],
          position: index + 1,
          isActive: true,
        })),
      }),
  },
  {
    method: 'GET',
    path: '/editor/lessons',
    handle: (_params, _body, ctx, url) => {
      const sectionId = Number(url.searchParams.get('sectionId'))
      const section = SECTIONS.find((item) => item.id === sectionId)
      const lessons = (section?.lessons ?? []).map((lesson, index) => ({
        id: lesson.id,
        sectionId: section?.id ?? 0,
        title: lesson.title[ctx.locale],
        slug: lesson.slug,
        type: lesson.type,
        durationSec: lesson.durationSec,
        position: index + 1,
        isActive: true,
      }))
      return json({ lessons })
    },
  },
  {
    method: 'GET',
    path: '/editor/lessons/:id/content-blocks',
    handle: (params, _body, ctx) => {
      const content = lessonContent(Number(params.id), ctx.locale)
      return json({ contentBlocks: content?.contentBlocks ?? [] })
    },
  },
  {
    method: 'GET',
    path: '/editor/shared-blocks',
    handle: () => json({ sharedBlocks: [] }),
  },
  {
    method: 'GET',
    path: '/editor/glossary',
    handle: () => json({ terms: [] }),
  },

  /* ---------- Homework ---------- */

  {
    method: 'GET',
    path: '/curriculum/projects/lesson/:id',
    handle: (_params, _body, ctx) =>
      json({
        projects: [demoProject(ctx.locale)],
        courseId: DEMO_COURSE_ID,
        courseTitle: COURSE_TITLE[ctx.locale],
      }),
  },
  {
    method: 'GET',
    path: '/curriculum/projects/:id',
    handle: (_params, _body, ctx) => json({ project: demoProject(ctx.locale) }),
  },
  {
    method: 'GET',
    path: '/curriculum/assignments/student',
    // Nothing is pre-filled: the tour starts before the task, and a submission
    // already sitting there takes away the one thing there is to do here.
    handle: (_params, _body, ctx) => {
      const own = new Set(ownSubmissions(ctx).map((item) => item.id))
      return json({ assignments: allAssignments(ctx).filter((item) => own.has(item.id)) })
    },
  },
  {
    method: 'POST',
    path: '/curriculum/assignments',
    handle: (_params, body, ctx) => {
      const shared = readShared()
      const submission = {
        id: `demo-own-${shared.submissions.length + 1}`,
        content: String(body.content ?? ''),
        submittedAt: new Date().toISOString(),
      }
      shared.submissions.push(submission)
      writeShared(shared)

      return json({ assignment: ownSubmissions(ctx).at(-1) })
    },
  },
  {
    method: 'GET',
    path: '/curriculum/assignments/reviewer',
    // The visitor's own submission first: it is the one piece of the queue they
    // wrote themselves, and burying it under two strangers wastes the handover.
    handle: (_params, _body, ctx, url) => {
      const status = url.searchParams.get('status')
      const page = Number(url.searchParams.get('page')) || 1
      const limit = Number(url.searchParams.get('limit')) || 20
      const found = allAssignments(ctx).filter((item) => !status || item.status === status)

      return json({
        assignments: found.slice((page - 1) * limit, page * limit),
        pagination: {
          page,
          limit,
          total: found.length,
          totalPages: Math.ceil(found.length / limit),
        },
      })
    },
  },
  {
    method: 'GET',
    path: '/curriculum/assignments/:id',
    // Opening one piece of work is the whole point of the review queue, and a
    // list that leads to "failed to load" is worse than no list at all.
    handle: (params, _body, ctx) => {
      const assignment = findAssignment(ctx, params.id)
      return assignment ? json({ assignment }) : json({ error: 'Not found' }, 404)
    },
  },
  {
    method: 'POST',
    path: '/curriculum/assignments/:id/take',
    // Remembered for the rest of the tab: the page loads the work again right
    // after taking it, and has to find it taken.
    handle: (params, _body, ctx) => {
      const assignment = findAssignment(ctx, params.id)
      if (!assignment) return json({ error: 'Not found' }, 404)

      saveReview(assignment.id, { status: 'on_review', ...reviewerFields(ctx.role) })
      return json({ assignment: findAssignment(ctx, assignment.id) })
    },
  },
  {
    method: 'POST',
    path: '/curriculum/assignments/:id/review',
    // A verdict is the teacher's half of the product, so the demo lets it be
    // given and shows the result — it just does not outlive the tab.
    handle: (params, body, ctx) => {
      const assignment = findAssignment(ctx, params.id)
      if (!assignment) return json({ error: 'Not found' }, 404)

      const score = Number(body.score ?? 0)
      saveReview(assignment.id, {
        status: score >= (assignment.passThreshold ?? 70) ? 'passed' : 'rework',
        score,
        reviewerComment: typeof body.comment === 'string' ? body.comment : undefined,
        criterias: (body.criterias as Assignment['criterias']) ?? assignment.projectCriterias,
        reviewedAt: new Date().toISOString(),
        ...reviewerFields(ctx.role),
      })
      return json({ assignment: findAssignment(ctx, assignment.id) })
    },
  },
  {
    method: 'POST',
    path: '/curriculum/assignments/:id/rework',
    // The way back: work a teacher returned goes to the queue again, so the
    // visitor can walk the whole loop from both seats.
    handle: (params, body, ctx) => {
      const shared = readShared()
      const submission = shared.submissions.find((item) => item.id === params.id)
      if (!submission) return json({ error: 'Not found' }, 404)

      submission.content = String(body.content ?? '')
      submission.submittedAt = new Date().toISOString()
      delete shared.reviews?.[submission.id]
      writeShared(shared)

      return json({ assignment: findAssignment(ctx, submission.id) })
    },
  },
  {
    method: 'GET',
    path: '/curriculum/assignments/reviewer/courses',
    handle: (_params, _body, ctx) =>
      json({ courses: [{ id: DEMO_COURSE_ID, title: COURSE_TITLE[ctx.locale] }] }),
  },

  /* ---------- The teaching database behind the SQL task ---------- */

  {
    method: 'GET',
    path: '/databases',
    // What the editor offers when someone adds a SQL task: the one teaching
    // database the demo has.
    handle: (_params, _body, ctx) =>
      json({ databases: [{ ...demoDatabaseInfo(ctx.locale), isActive: true }] }),
  },
  {
    method: 'GET',
    path: '/databases/public/:slug',
    handle: (_params, _body, ctx) => json({ database: demoDatabaseInfo(ctx.locale) }),
  },
  {
    method: 'POST',
    path: '/databases/:slug/query',
    // The one write the demo genuinely performs: running a SELECT changes
    // nothing anywhere, so there is nothing to be honest about withholding.
    handle: (_params, body, ctx) =>
      json(
        runDemoQuery(
          String(body.query ?? ''),
          typeof body.expectedQuery === 'string' ? body.expectedQuery : undefined,
          ctx.locale
        )
      ),
  },

  /* ---------- What the shell needs before it can paint ---------- */

  {
    method: 'GET',
    path: '/settings/feature-flags',
    // Everything on: the demo exists to show what the platform can do, and a
    // flag left off here reads as a feature the product does not have.
    handle: () =>
      json({
        flags: DEFAULT_FEATURE_FLAGS.map((flag) => ({
          id: `demo-${flag.key}`,
          key: flag.key,
          enabled: true,
          description: flag.description,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })),
      }),
  },
  {
    // The editor asks through the app's own route handler, which needs a token;
    // same answer, different door.
    method: 'GET',
    path: '/api/settings/branding',
    handle: (_params, _body, ctx) => json({ branding: demoBranding(ctx.locale) }),
  },
  {
    method: 'GET',
    path: '/public/branding',
    handle: (_params, _body, ctx) => json({ branding: demoBranding(ctx.locale) }),
  },
  {
    method: 'GET',
    path: '/settings/onboarding',
    handle: () =>
      json({
        progress: {
          brandingCustomized: true,
          professionsCount: 1,
          coursesCount: 1,
          lessonsCount: ALL_LESSONS.length,
          studentsCount: 128,
          isDismissed: true,
        },
      }),
  },
  {
    method: 'GET',
    path: '/video/status',
    // No storage behind the demo. The editor then shows its own "video hosting
    // is not set up" state, which is the truth here rather than a broken upload.
    handle: () => json({ configured: false }),
  },
  {
    method: 'GET',
    path: '/api/upload/status',
    handle: () =>
      json({
        configured: false,
        diagnostics: {
          isCloudEdition: false,
          cloudModuleLoaded: false,
          storageProviderInitialized: false,
          issues: ['Demo mode — uploads are disabled'],
        },
      }),
  },
  {
    method: 'GET',
    path: '/settings/telegram/link',
    // No bot behind the demo, so the promo banner stays folded away rather than
    // offering a link that leads nowhere.
    handle: () => json({ botConfigured: false, connected: false, chatId: null }),
  },
  {
    method: 'GET',
    path: '/settings/profile',
    handle: (_params, _body, ctx) => json({ profile: demoUser(ctx.role) }),
  },

  /* ---------- Ratings a lesson asks for on the way out ---------- */

  {
    method: 'GET',
    path: '/curriculum/feedback/lesson/:id',
    handle: () => json({ feedback: null }),
  },
  {
    method: 'GET',
    path: '/curriculum/feedback/module/:id',
    handle: () => json({ feedback: null }),
  },
  {
    method: 'GET',
    path: '/curriculum/feedback/course/:id',
    handle: () => json({ feedback: null }),
  },
  {
    method: 'POST',
    path: '/curriculum/feedback/lesson',
    handle: () => json({ ok: true }),
  },
  {
    method: 'POST',
    path: '/curriculum/feedback/module',
    handle: () => json({ ok: true }),
  },
  {
    method: 'POST',
    path: '/curriculum/feedback/course',
    handle: () => json({ ok: true }),
  },
  // Lesson community chats (private plugin): the demo school has no Telegram
  // groups, and an empty list is what a school without them gets.
  {
    method: 'GET',
    path: '/internal/community/lesson/:id/chats',
    handle: () => json({ chats: [] }),
  },
]

/** The one entry point: a request in, a fixture out. */
export async function answerDemoRequest(
  url: URL,
  method: string,
  body: Body,
  ctx: DemoContext
): Promise<Response> {
  for (const route of routes) {
    if (route.method !== method) continue
    const params = match(route.path, url.pathname)
    if (!params) continue
    return route.handle(params, body, ctx, url)
  }

  // Reads the demo has no fixture for must not look like a working save. The
  // warning is the demo's own smoke alarm: a screen quietly missing a fixture
  // renders empty and looks like a product with nothing in it.
  if (method === 'GET') {
    console.warn(`[demo] no fixture for ${method} ${url.pathname}`)
    return json({ error: 'Not available in the demo', demo: true }, 404)
  }

  // A write always costs a beat in production; answering instantly reads as a
  // button that did nothing at all
  await pause(300)
  return invite(ctx.locale)
}

export { DEMO_CURRENT_LESSON_ID, DEMO_PROJECT_ID }

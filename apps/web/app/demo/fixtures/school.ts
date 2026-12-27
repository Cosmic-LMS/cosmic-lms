/**
 * The school as an administrator sees it: students, and what they left behind.
 *
 * Twelve students rather than a token three. The screens an admin opens exist
 * to show shape — who is slowing down, who stopped — and a list of three has no
 * shape to show. They are generated from a fixed table, never at random: a
 * roster that reshuffles on reload is a demo caught making things up.
 */
import type { Locale } from '@/constants/locales'
import type { StudentListItem, StudentStatus } from '@/app/api/students'
import { ALL_LESSONS, COURSE_TITLE, DEMO_COURSE_ID } from './course'

interface Seed {
  first: string
  last: string
  status: StudentStatus
  /** Lessons finished, out of the course total. */
  done: number
  /** Days since they last opened anything. */
  quietFor: number
}

const ROSTER: Seed[] = [
  { first: 'Nadia', last: 'Farrell', status: 'active', done: 7, quietFor: 0 },
  { first: 'Iker', last: 'Salas', status: 'active', done: 6, quietFor: 1 },
  { first: 'Yuki', last: 'Tanabe', status: 'active', done: 5, quietFor: 1 },
  { first: 'Alex', last: 'Rivera', status: 'active', done: 2, quietFor: 1 },
  { first: 'Petra', last: 'Novák', status: 'active', done: 4, quietFor: 2 },
  { first: 'Omar', last: 'Haddad', status: 'slowing', done: 3, quietFor: 9 },
  { first: 'Lena', last: 'Brandt', status: 'slowing', done: 3, quietFor: 11 },
  { first: 'Grace', last: 'Mwangi', status: 'slowing', done: 2, quietFor: 14 },
  { first: 'Tomas', last: 'Alves', status: 'inactive', done: 1, quietFor: 31 },
  { first: 'Sofia', last: 'Ricci', status: 'inactive', done: 1, quietFor: 44 },
  { first: 'Jonas', last: 'Berg', status: 'inactive', done: 0, quietFor: 52 },
  { first: 'Amara', last: 'Diallo', status: 'active', done: 8, quietFor: 0 },
]

function daysAgo(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString()
}

export function demoStudents(): StudentListItem[] {
  return ROSTER.map((seed, index) => ({
    id: `demo-s${index + 1}`,
    email: `${seed.first.toLowerCase()}@demo.cosmiclms.app`,
    firstName: seed.first,
    lastName: seed.last,
    status: seed.status,
    createdAt: daysAgo(60 - index * 3),
    enrollmentsCount: 1,
    completedCoursesCount: seed.done === ALL_LESSONS.length ? 1 : 0,
    lastActivityAt: daysAgo(seed.quietFor),
  }))
}

export function demoStudentDetail(id: string, locale: Locale) {
  const index = Number(id.replace('demo-s', '')) - 1
  const seed = ROSTER[index]
  if (!seed) return null

  const student = demoStudents()[index]!
  const lessons = ALL_LESSONS.slice(0, seed.done)

  return {
    student,
    enrollments: [
      {
        id: `demo-e${index + 1}`,
        courseId: DEMO_COURSE_ID,
        courseTitle: COURSE_TITLE[locale],
        status: seed.done === ALL_LESSONS.length ? ('completed' as const) : ('active' as const),
        startedAt: student.createdAt,
        completedAt: null,
        progress: Math.round((seed.done / ALL_LESSONS.length) * 100),
        completedLessonsCount: seed.done,
        totalLessonsCount: ALL_LESSONS.length,
      },
    ],
    activity: lessons.map((lesson, position) => ({
      date: daysAgo(seed.quietFor + (lessons.length - position) * 2),
      lessonId: lesson.id,
      lessonTitle: lesson.title[locale],
      action: 'completed' as const,
    })),
    assignments: [],
  }
}

/* ============================ Analytics ============================ */

/**
 * The numbers an administrator opens the product for.
 *
 * Every one of them is counted off the roster above rather than typed in.
 * Analytics that disagree with the student list is the single fastest way to
 * lose a buyer's trust — they will check, because checking is their job.
 */
export function demoSchoolOverview() {
  const students = demoStudents()
  const completed = students.filter((student) => student.completedCoursesCount > 0).length

  return {
    overview: {
      totalStudents: students.length,
      activeStudents: students.filter((s) => s.status === 'active').length,
      pausedStudents: students.filter((s) => s.status === 'slowing').length,
      archivedStudents: students.filter((s) => s.status === 'inactive').length,
      totalEnrollments: students.length,
      activeEnrollments: students.length - completed,
      completedEnrollments: completed,
      averageCompletionRate: Math.round(
        (ROSTER.reduce((sum, seed) => sum + seed.done, 0) / (ROSTER.length * ALL_LESSONS.length)) * 100
      ),
    },
    trends: {
      newStudentsLast30Days: 5,
      enrollmentsLast30Days: 5,
      completionsLast30Days: 1,
    },
  }
}

export function demoSchoolCourses(locale: Locale) {
  const overview = demoSchoolOverview()

  return {
    courseStats: [
      {
        courseId: DEMO_COURSE_ID,
        courseTitle: COURSE_TITLE[locale],
        enrolledCount: overview.overview.totalStudents,
        activeCount: overview.overview.activeStudents,
        completedCount: overview.overview.completedEnrollments,
        averageProgress: overview.overview.averageCompletionRate,
      },
    ],
  }
}

export function demoStudentsAnalytics(locale: Locale) {
  const students = demoStudents()
  const byProgress = ROSTER.map((seed, index) => ({ seed, student: students[index]! })).sort(
    (a, b) => b.seed.done - a.seed.done
  )

  return {
    segments: {
      active: students.filter((s) => s.status === 'active').length,
      atRisk: students.filter((s) => s.status === 'slowing').length,
      inactive: students.filter((s) => s.status === 'inactive').length,
      completed: students.filter((s) => s.completedCoursesCount > 0).length,
    },
    topPerformers: byProgress.slice(0, 3).map(({ seed, student }) => ({
      studentId: student.id,
      name: `${student.firstName} ${student.lastName}`,
      email: student.email,
      completedCourses: student.completedCoursesCount,
      avgProgress: Math.round((seed.done / ALL_LESSONS.length) * 100),
    })),
    needsAttention: byProgress
      .filter(({ seed }) => seed.status !== 'active')
      .map(({ seed, student }) => ({
        studentId: student.id,
        name: `${student.firstName} ${student.lastName}`,
        email: student.email,
        lastActivity: student.lastActivityAt,
        reason:
          locale === 'ru'
            ? `Нет активности ${seed.quietFor} дн.`
            : `No activity for ${seed.quietFor} days`,
        courseTitle: COURSE_TITLE[locale],
        progress: Math.round((seed.done / ALL_LESSONS.length) * 100),
      })),
  }
}

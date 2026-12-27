/**
 * Everything the app asks for outside a lesson: the library card, the
 * enrolment behind it, the activity heatmap, the momentum counter.
 *
 * All of it is computed from the course seed rather than written out, so a
 * lesson added to `course.ts` changes the progress bar on the dashboard without
 * anyone remembering to come here. The one demo bug guaranteed to be spotted is
 * a dashboard claiming 25% while the sidebar shows two of eight lessons done.
 */
import type { Locale } from '@/constants/locales'
import type { Course, Enrollment } from '@/app/types'
import type { ActivityResponse } from '@/app/api/courses'
import type { MomentumState } from '@/app/api/momentum'
import {
  ALL_LESSONS,
  COURSE_DESCRIPTION,
  COURSE_TITLE,
  DEMO_COURSE_ID,
  DEMO_COURSE_SLUG,
  DEMO_CURRENT_LESSON_ID,
  DEMO_PROFESSION_ID,
  PROFESSION_TITLE,
  SECTIONS,
  completedCount,
  lessonById,
} from './course'

export function progressPercent(): number {
  return Math.round((completedCount() / ALL_LESSONS.length) * 100)
}

export function demoCourse(locale: Locale): Course {
  const resume = lessonById(DEMO_CURRENT_LESSON_ID)

  return {
    id: DEMO_COURSE_ID,
    professionId: DEMO_PROFESSION_ID,
    title: COURSE_TITLE[locale],
    description: COURSE_DESCRIPTION[locale],
    position: 1,
    isActive: true,
    isPublic: true,
    slug: DEMO_COURSE_SLUG,
    progress: progressPercent(),
    studentsEnrolled: 128,
    profession: {
      id: DEMO_PROFESSION_ID,
      title: PROFESSION_TITLE[locale],
      slug: 'data-analyst',
      position: 1,
    },
    resumeLessonId: DEMO_CURRENT_LESSON_ID,
    resumeLessonSlug: resume?.slug,
    isEnrolled: true,
    lessonsCount: ALL_LESSONS.length,
    completedLessonsCount: completedCount(),
    sectionsCount: SECTIONS.length,
    firstLessonId: ALL_LESSONS[0]?.id ?? null,
    firstLessonSlug: ALL_LESSONS[0]?.slug ?? null,
  }
}

export function demoEnrollment(userId: string): Enrollment {
  const resume = lessonById(DEMO_CURRENT_LESSON_ID)

  return {
    id: 1,
    userId,
    courseId: DEMO_COURSE_ID,
    // Fixed offsets from "now" rather than fixed dates: a demo that shows a
    // course started in 2026 ages badly and dates the product with it.
    enrolledAt: daysAgo(21),
    progress: progressPercent(),
    resumeLessonId: DEMO_CURRENT_LESSON_ID,
    resumeLessonSlug: resume?.slug,
    lastAccessedAt: daysAgo(1),
    lessonsCount: ALL_LESSONS.length,
    completedLessonsCount: completedCount(),
    sectionsCount: SECTIONS.length,
  }
}

function daysAgo(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString()
}

/**
 * The activity heatmap. Generated from a fixed pattern, not at random: a
 * reloaded page that redraws a different history is a demo caught inventing.
 */
export function demoActivity(): ActivityResponse {
  const PATTERN = [0, 2, 1, 0, 3, 4, 0, 1, 2, 2, 0, 0, 1, 3, 5, 2, 0, 0, 2, 1, 4]
  const start = new Date()
  start.setDate(start.getDate() - (PATTERN.length - 1))

  const activity = PATTERN.map((count, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    return { date: date.toISOString().slice(0, 10), count }
  }).filter((entry) => entry.count > 0)

  return { activity, startDate: start.toISOString().slice(0, 10) }
}

export const DEMO_MOMENTUM: MomentumState = {
  momentum: 62,
  level: 'warm',
  dayStreak: 4,
}

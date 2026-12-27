/**
 * Slug resolution for the demo, on the server.
 *
 * The lesson page turns `/course/sql-for-analysts/lesson/your-first-select`
 * into a lesson id before any of our client code exists — it is a server
 * component, and the fetch intercept cannot reach it. So this one lookup is
 * answered straight from the same fixtures the browser uses; everything else
 * about the page still comes through the intercept.
 */
import { ALL_LESSONS, DEMO_COURSE_SLUG } from './fixtures/course'

export function resolveDemoLesson(
  courseSlug: string,
  lessonSlug: string
): { lessonId: number } | null {
  if (courseSlug !== DEMO_COURSE_SLUG) return null

  const lesson = ALL_LESSONS.find((item) => item.slug === lessonSlug)
  return lesson ? { lessonId: lesson.id } : null
}

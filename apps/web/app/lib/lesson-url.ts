/**
 * Build a lesson URL using course slug + lesson slug.
 * Falls back to /lesson/:id if slugs are not available.
 */
export function buildLessonUrl(
  lessonId: number | string,
  courseSlug?: string | null,
  lessonSlug?: string | null,
): string {
  if (courseSlug && lessonSlug) {
    return `/course/${courseSlug}/lesson/${lessonSlug}`;
  }
  return `/lesson/${lessonId}`;
}

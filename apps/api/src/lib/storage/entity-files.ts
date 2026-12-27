/**
 * Files that belong to course content, removed together with it.
 *
 * Deleting a course, section, lesson or block cascades in the database, but the
 * uploaded files (storage_files rows and the objects behind them) have no
 * foreign key to it. Left alone they stay in the bucket forever and keep
 * counting against the school's plan, with nothing in the UI to remove them.
 *
 * Usage: collect the files BEFORE the delete (afterwards nothing says which
 * blocks a course had), remove them AFTER it succeeded.
 */

import { prisma } from '../prisma'
import { getActiveStorageService } from './active-storage'

export interface EntityFile {
  id: string
  key: string
}

/** What is about to be deleted. Nested courses, lessons and blocks are resolved here. */
export type ContentScope =
  | { professionId: number }
  | { courseId: number }
  | { sectionId: number }
  | { lessonId: number }
  | { blockIds: string[] }

/** Lessons inside the scope; null when the scope is a set of blocks. */
export function lessonsWithin(scope: ContentScope) {
  if ('professionId' in scope) return { section: { course: { professionId: scope.professionId } } }
  if ('courseId' in scope) return { section: { courseId: scope.courseId } }
  if ('sectionId' in scope) return { sectionId: scope.sectionId }
  if ('lessonId' in scope) return { id: scope.lessonId }
  return null
}

/**
 * Uploaded files attached to the content in `scope`. Never throws: a failed
 * lookup means nothing is cleaned up, not that the content cannot be deleted.
 */
export async function collectContentFiles(tenantId: string, scope: ContentScope): Promise<EntityFile[]> {
  try {
    const lessonWhere = lessonsWithin(scope)
    const courseIds =
      'professionId' in scope
        ? (await prisma.course.findMany({ where: { professionId: scope.professionId }, select: { id: true } })).map(
            (c) => c.id
          )
        : 'courseId' in scope
          ? [scope.courseId]
          : []
    const lessonIds = lessonWhere
      ? (await prisma.lesson.findMany({ where: lessonWhere, select: { id: true } })).map((l) => l.id)
      : []
    const blockIds =
      'blockIds' in scope
        ? scope.blockIds
        : (
            await prisma.contentBlock.findMany({ where: { lessonId: { in: lessonIds } }, select: { id: true } })
          ).map((b) => b.id)

    const owners = [
      { entityType: 'profession', ids: 'professionId' in scope ? [String(scope.professionId)] : [] },
      { entityType: 'course', ids: courseIds.map(String) },
      { entityType: 'lesson', ids: lessonIds.map(String) },
      { entityType: 'content_block', ids: blockIds },
    ]
      .filter((o) => o.ids.length > 0)
      .map((o) => ({ entityType: o.entityType, entityId: { in: o.ids } }))
    if (owners.length === 0) return []

    return await prisma.storageFile.findMany({
      where: { tenantId, OR: owners },
      select: { id: true, key: true },
    })
  } catch (error) {
    console.warn('[entity-files] Could not list files of deleted content:', error)
    return []
  }
}

/**
 * Which of these keys something still points at. Content is shared by copying
 * the URL (a shared block snapshots its mediaUrl into every reference), so the
 * block a file was uploaded for may be gone while another one still shows it.
 */
async function findReferencedKeys(keys: string[]): Promise<Set<string>> {
  const rows = await prisma.$queryRaw<Array<{ key: string }>>`
    SELECT k.key FROM unnest(${keys}::text[]) AS k(key)
    WHERE EXISTS (
        SELECT 1 FROM content_blocks b
        WHERE strpos(coalesce(b.media_url, ''), k.key) > 0 OR strpos(coalesce(b.content::text, ''), k.key) > 0
      )
      OR EXISTS (
        SELECT 1 FROM lessons l
        WHERE strpos(coalesce(l.video_url, ''), k.key) > 0 OR strpos(coalesce(l.video_meta::text, ''), k.key) > 0
      )
      OR EXISTS (
        SELECT 1 FROM courses c
        WHERE strpos(coalesce(c.logo_url, ''), k.key) > 0 OR strpos(coalesce(c.metadata::text, ''), k.key) > 0
      )
      OR EXISTS (SELECT 1 FROM professions p WHERE strpos(coalesce(p.icon_path, ''), k.key) > 0)
      OR EXISTS (SELECT 1 FROM glossary_terms g WHERE strpos(coalesce(g.content::text, ''), k.key) > 0)
      OR EXISTS (
        SELECT 1 FROM tenants t
        WHERE strpos(coalesce(t.school_icon, ''), k.key) > 0
          OR strpos(coalesce(t.school_logo, ''), k.key) > 0
          OR strpos(coalesce(t.metadata::text, ''), k.key) > 0
      )
  `
  return new Set(rows.map((r) => r.key))
}

/**
 * Delete files nothing references any more: the object, its storage_files row
 * and, in Cloud, its share of the usage counter. Never throws; when references
 * cannot be checked nothing is deleted, because a broken image in a live lesson
 * is worse than an orphaned object.
 *
 * @returns how many files were deleted
 */
export async function deleteUnreferencedFiles(tenantId: string, files: EntityFile[]): Promise<number> {
  if (files.length === 0) return 0
  let deleted = 0
  try {
    const referenced = await findReferencedKeys(files.map((f) => f.key))
    const storage = await getActiveStorageService(tenantId)
    for (const file of files) {
      if (referenced.has(file.key)) continue
      const result = await storage
        .deleteFile(file.id)
        .catch((error: unknown) => ({ success: false, error: String(error) }))
      if (result.success) deleted++
      else console.warn(`[entity-files] Could not delete ${file.key}: ${result.error}`)
    }
  } catch (error) {
    console.warn('[entity-files] File cleanup failed:', error)
  }
  return deleted
}

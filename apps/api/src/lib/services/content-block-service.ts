import type { ContentBlockService } from '../plugin-types'

export function createContentBlockService(prisma: any): ContentBlockService {
  return {
    async findActiveByCourse(courseId: number) {
      return prisma.contentBlock.findMany({
        where: {
          isActive: true,
          lesson: {
            isActive: true,
            section: { isActive: true, courseId },
          },
          // Block types whose content can be embedded as searchable text. Keep
          // in sync with extractText/extractProjectText in packages/ai/src/lib/
          // chunk-utils.ts. `task`-blocks store {moduleId, projectId} and the
          // indexer follows projectId into the projects table; `html` is
          // free-form prose handled the same way as `text`.
          type: { in: ['text', 'code', 'test', 'task', 'html'] },
        },
        include: {
          lesson: {
            select: {
              title: true,
              position: true,
              section: { select: { title: true, courseId: true, position: true } },
            },
          },
        },
        orderBy: [
          { lesson: { section: { position: 'asc' } } },
          { lesson: { position: 'asc' } },
          { position: 'asc' },
        ],
      })
    },
  }
}

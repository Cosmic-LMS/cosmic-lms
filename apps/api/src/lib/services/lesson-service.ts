import type { LessonService } from '../plugin-types'

export function createLessonService(prisma: any): LessonService {
  return {
    async findById(id: number) {
      return prisma.lesson.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          transcript: true,
          section: { select: { title: true } },
        },
      })
    },
    async findWithVideo(id: number, tenantId: string) {
      return prisma.lesson.findFirst({
        where: { id, section: { course: { tenantId } } },
        select: { id: true, title: true, videoUrl: true, videoMeta: true, transcript: true },
      })
    },
    async updateTranscript(id: number, transcript: any) {
      await prisma.lesson.update({ where: { id }, data: { transcript: transcript as any } })
    },
    async countByActiveCourse(courseId: number) {
      return prisma.lesson.count({
        where: { isActive: true, section: { isActive: true, courseId } },
      })
    },
    async findActiveWithTranscript(courseId: number) {
      return prisma.lesson.findMany({
        where: {
          isActive: true,
          section: { isActive: true, courseId },
          transcript: { not: null },
        },
        select: {
          id: true,
          title: true,
          transcript: true,
          section: { select: { title: true } },
        },
      })
    },
    async findActiveWithVideo(courseId: number, tenantId: string) {
      return prisma.lesson.findMany({
        where: {
          isActive: true,
          section: { isActive: true, courseId, course: { tenantId } },
          videoUrl: { not: null },
        },
        select: { id: true, title: true, videoUrl: true, videoMeta: true, transcript: true },
        orderBy: [{ section: { position: 'asc' } }, { position: 'asc' }],
      })
    },
    async findOrderedByCourse(courseId: number) {
      const lessons = await prisma.lesson.findMany({
        where: { isActive: true, section: { isActive: true, courseId } },
        select: { id: true, title: true, section: { select: { title: true } } },
        orderBy: [{ section: { position: 'asc' } }, { position: 'asc' }],
      })
      return lessons.map((l: any) => ({
        id: l.id,
        title: l.title,
        sectionTitle: l.section.title,
      }))
    },
  }
}

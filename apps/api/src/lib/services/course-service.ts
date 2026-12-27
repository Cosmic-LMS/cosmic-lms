import type { CourseService } from '../plugin-types'

export function createCourseService(prisma: any): CourseService {
  return {
    async findByIdAndTenant(id: number, tenantId: string) {
      return prisma.course.findFirst({
        where: { id, tenantId },
        select: { id: true, title: true, metadata: true },
      })
    },
    async findActiveByTenant(tenantId: string) {
      return prisma.course.findMany({
        where: { tenantId, isActive: true },
        select: { title: true },
        orderBy: { position: 'asc' },
      })
    },
  }
}

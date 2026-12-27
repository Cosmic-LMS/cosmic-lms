import type { ProgressService } from '../plugin-types'

export function createProgressService(prisma: any): ProgressService {
  return {
    async countCompleted(studentId: string, courseId: number) {
      return prisma.userProgress.count({
        where: {
          studentId,
          status: 'completed',
          lesson: { section: { courseId } },
        },
      })
    },
  }
}

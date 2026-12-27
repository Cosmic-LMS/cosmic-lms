import type { ProjectService } from '../plugin-types'

export function createProjectService(prisma: any): ProjectService {
  return {
    async findWithCourse(projectId: number) {
      return prisma.project.findUnique({
        where: { id: projectId },
        select: {
          title: true,
          description: true,
          criterias: true,
          aiCheckEnabled: true,
          aiPrompt: true,
          course: { select: { tenantId: true } },
        },
      })
    },
  }
}

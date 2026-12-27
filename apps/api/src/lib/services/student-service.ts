import type { StudentService } from '../plugin-types'

export function createStudentService(prisma: any): StudentService {
  return {
    async findByTenantAndEmail(tenantId: string, email: string) {
      return prisma.student.findFirst({
        where: { tenantId, email },
        select: { id: true, firstName: true },
      })
    },
  }
}

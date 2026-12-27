/**
 * Enrollment service for plugin consumption.
 * Wraps Prisma enrollment operations.
 */

import type { EnrollmentService } from '../plugin-types'

export function createEnrollmentService(prisma: any): EnrollmentService {
  return {
    async create(studentId: string, courseId: number) {
      const enrollment = await prisma.enrollment.create({
        data: {
          studentId,
          courseId,
          status: 'active',
          startedAt: new Date(),
        },
        select: { id: true, status: true },
      })
      return enrollment
    },

    async findByStudentAndCourse(studentId: string, courseId: number) {
      return prisma.enrollment.findUnique({
        where: {
          studentId_courseId: { studentId, courseId },
        },
      })
    },
  }
}

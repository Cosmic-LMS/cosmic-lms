/**
 * Platform services factory.
 * Creates thin service wrappers around Prisma for plugin consumption.
 */

import type { PlatformServices, DownloadVideoFn } from '../plugin-types'
import { createCourseService } from './course-service'
import { createLessonService } from './lesson-service'
import { createStudentService } from './student-service'
import { createProgressService } from './progress-service'
import { createProjectService } from './project-service'
import { createContentBlockService } from './content-block-service'
import { createEnrollmentService } from './enrollment-service'
import { encrypt, decrypt } from '../encryption'
import { getEmailService } from '../email'

/**
 * Crypto handed to plugins. It is always present: plugins used to fall back to
 * storing secrets (payment provider keys) in plaintext when `crypto` was
 * undefined. Without ENCRYPTION_KEY, encrypt() now throws so saving a secret
 * fails loudly. decrypt() throws too; existing callers wrap it in try/catch and
 * use the stored value as-is, which keeps legacy plaintext values readable.
 */
export function createPluginCrypto(encryptionKey: string) {
  const missing = () => new Error('ENCRYPTION_KEY is not configured; refusing to handle secrets. Set ENCRYPTION_KEY (openssl rand -hex 32).')
  return {
    encrypt: (text: string) => {
      if (!encryptionKey) throw missing()
      return encrypt(text, encryptionKey)
    },
    decrypt: (encrypted: string) => {
      if (!encryptionKey) throw missing()
      return decrypt(encrypted, encryptionKey)
    },
  }
}

export function createPlatformServices(
  prisma: any,
  downloadVideo?: DownloadVideoFn,
): PlatformServices {
  const encryptionKey = process.env.ENCRYPTION_KEY || ''

  return {
    courses: createCourseService(prisma),
    lessons: createLessonService(prisma),
    students: createStudentService(prisma),
    progress: createProgressService(prisma),
    projects: createProjectService(prisma),
    contentBlocks: createContentBlockService(prisma),
    db: {
      // IMPORTANT: $queryRaw/$executeRaw use tagged template literals.
      // Must bind directly — arrow wrappers break the TemplateStringsArray handling.
      $queryRaw: prisma.$queryRaw.bind(prisma),
      $executeRaw: prisma.$executeRaw.bind(prisma),
      $queryRawUnsafe: prisma.$queryRawUnsafe.bind(prisma),
      $executeRawUnsafe: prisma.$executeRawUnsafe.bind(prisma),
    },
    downloadVideo,
    enrollments: createEnrollmentService(prisma),
    crypto: createPluginCrypto(encryptionKey),
    email: {
      sendRawEmail: (tenantId, data) => getEmailService(tenantId).sendRawEmail(data),
    },
  }
}

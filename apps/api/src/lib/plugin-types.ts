/**
 * Plugin system type contracts.
 * Defines how plugins integrate with the platform.
 */

import type { Hono } from 'hono'

// ── Plugin Manifest ─────────────────────────────────────────────────

export interface PluginManifest {
  /** Unique plugin identifier (e.g. 'ai') */
  id: string
  /** Human-readable name */
  name: string
  /** Semver version */
  version: string
  /** Register plugin routes on the app */
  registerRoutes: (ctx: PluginContext) => void
  /** i18n namespace files provided by this plugin */
  i18nNamespaces?: string[]
  /** SQL migration files (relative to plugin root) */
  migrations?: string[]
}

// ── Plugin Context ──────────────────────────────────────────────────

export interface PluginContext {
  app: Hono
  services: PlatformServices
  authMiddleware: any
}

// ── Platform Services ───────────────────────────────────────────────

export interface CourseService {
  findByIdAndTenant(id: number, tenantId: string): Promise<{ id: number; title: string; metadata?: any } | null>
  findActiveByTenant(tenantId: string): Promise<Array<{ title: string }>>
}

export interface LessonService {
  findById(id: number): Promise<any | null>
  findWithVideo(id: number, tenantId: string): Promise<any | null>
  updateTranscript(id: number, transcript: any): Promise<void>
  countByActiveCourse(courseId: number): Promise<number>
  findActiveWithTranscript(courseId: number): Promise<any[]>
  findActiveWithVideo(courseId: number, tenantId: string): Promise<any[]>
  findOrderedByCourse(courseId: number): Promise<Array<{ id: number; title: string; sectionTitle: string }>>
}

export interface StudentService {
  findByTenantAndEmail(tenantId: string, email: string): Promise<{ id: string; firstName?: string | null } | null>
}

export interface ProgressService {
  countCompleted(studentId: string, courseId: number): Promise<number>
}

export interface ProjectService {
  findWithCourse(projectId: number): Promise<any | null>
}

export interface ContentBlockService {
  findActiveByCourse(courseId: number): Promise<any[]>
}

export interface DbService {
  $queryRaw<T = any>(...args: any[]): Promise<T>
  $executeRaw(...args: any[]): Promise<number>
  $queryRawUnsafe<T = any>(query: string, ...values: any[]): Promise<T>
  $executeRawUnsafe(query: string, ...values: any[]): Promise<number>
}

export type DownloadVideoFn = (tenantId: string, videoId: string) => Promise<Response | null>

export interface EnrollmentService {
  create(studentId: string, courseId: number): Promise<{ id: string; status: string }>
  findByStudentAndCourse(studentId: string, courseId: number): Promise<any | null>
}

export interface CryptoService {
  encrypt(text: string): string
  decrypt(encrypted: string): string
}

export interface EmailService {
  sendRawEmail(
    tenantId: string,
    data: { to: string; subject: string; html: string },
  ): Promise<{ success: boolean; error?: string }>
}

export interface PlatformServices {
  courses: CourseService
  lessons: LessonService
  students: StudentService
  progress: ProgressService
  projects: ProjectService
  contentBlocks: ContentBlockService
  db: DbService
  downloadVideo?: DownloadVideoFn
  enrollments?: EnrollmentService
  crypto?: CryptoService
  email?: EmailService
}

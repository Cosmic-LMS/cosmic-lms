/**
 * Database access — raw SQL over `pg`, deliberately without Prisma.
 *
 * Keeping this server dependency-free of the app's generated client means it
 * can be pointed at any Cosmic LMS database (including a read replica or a
 * dump) without a `prisma generate` step.
 *
 * Every connection is pinned to READ ONLY at the session level. That is a hard
 * guard, not a convention: even a query with a typo cannot write.
 */

import pg from 'pg'
import type { Config } from './config.ts'

export interface CourseRow {
  id: number
  title: string
  slug: string
  description: string | null
  isActive: boolean
  isPublic: boolean
  sectionCount: number
  lessonCount: number
}

export interface LessonRow {
  id: number
  title: string
  slug: string | null
  type: string
  position: number
  isActive: boolean
  sectionId: number
  sectionTitle: string
  courseId: number
  courseTitle: string
  durationSec: number | null
  videoUrl: string | null
  hasTranscript: boolean
  blockCount: number
}

export interface BlockRow {
  id: string
  type: string
  content: unknown
  mediaUrl: string | null
  position: number
}

export interface ProjectRow {
  id: number
  title: string | null
  description: string | null
  criterias: unknown
  passThreshold: number | null
  maxAttempts: number | null
  courseId: number
}

export interface SearchHit {
  lessonId: number
  lessonTitle: string
  sectionTitle: string
  courseId: number
  courseTitle: string
  source: 'block' | 'transcript'
  blockType: string | null
  excerpt: string
  similarity?: number
}

/**
 * A literal-search match before rendering. `content` is the raw block JSON;
 * transcript matches carry no payload — the caller fetches and renders the
 * transcript for the few lessons that actually matched.
 */
export interface RawTextMatch {
  lessonId: number
  lessonTitle: string
  sectionTitle: string
  courseId: number
  courseTitle: string
  source: 'block' | 'transcript'
  blockType: string | null
  content: unknown
  mediaUrl: string | null
}

export class Db {
  private pool: pg.Pool
  private tenantId?: string

  constructor(cfg: Config) {
    this.tenantId = cfg.tenantId
    this.pool = new pg.Pool({
      connectionString: cfg.databaseUrl,
      max: 4,
      // A stuck tunnel should surface as an error, not an indefinite hang.
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
      // Applied by the server at connection startup, so it covers every
      // statement on every pooled client — including the first one. Setting it
      // here rather than via a post-connect query also avoids racing the pool's
      // own connection setup.
      options: '-c default_transaction_read_only=on',
    })

    this.pool.on('error', err => console.error('[db] idle client error:', err))
  }

  async close(): Promise<void> {
    await this.pool.end()
  }

  private async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const result = await this.pool.query(sql, params as any[])
    return result.rows as T[]
  }

  /**
   * Tenant filter fragment. When no tenant is configured the clause is a no-op,
   * so single-tenant installs need no extra configuration.
   */
  private tenantClause(alias: string, paramIndex: number): { sql: string; param?: string } {
    if (!this.tenantId) return { sql: '' }
    return { sql: ` AND ${alias}.tenant_id = $${paramIndex}::uuid`, param: this.tenantId }
  }

  async listCourses(includeInactive = false): Promise<CourseRow[]> {
    const params: unknown[] = []
    const tenant = this.tenantClause('c', params.length + 1)
    if (tenant.param) params.push(tenant.param)

    return this.query<CourseRow>(
      `
      SELECT c.id, c.title, c.slug, c.description,
             c.is_active AS "isActive", c.is_public AS "isPublic",
             COUNT(DISTINCT s.id)::int AS "sectionCount",
             COUNT(DISTINCT l.id)::int AS "lessonCount"
      FROM courses c
      LEFT JOIN sections s ON s.course_id = c.id
      LEFT JOIN lessons  l ON l.section_id = s.id
      WHERE ($${params.length + 1}::boolean OR c.is_active)${tenant.sql}
      GROUP BY c.id
      ORDER BY c.position, c.id
      `,
      [...params, includeInactive],
    )
  }

  async listLessons(courseId: number, includeInactive = false): Promise<LessonRow[]> {
    const params: unknown[] = [courseId, includeInactive]
    const tenant = this.tenantClause('c', params.length + 1)
    if (tenant.param) params.push(tenant.param)

    return this.query<LessonRow>(
      `
      SELECT l.id, l.title, l.slug, l.type::text AS type, l.position,
             l.is_active AS "isActive",
             l.section_id AS "sectionId", s.title AS "sectionTitle",
             c.id AS "courseId", c.title AS "courseTitle",
             l.duration_sec AS "durationSec", l.video_url AS "videoUrl",
             (l.transcript IS NOT NULL) AS "hasTranscript",
             COUNT(cb.id)::int AS "blockCount"
      FROM lessons l
      JOIN sections s ON s.id = l.section_id
      JOIN courses  c ON c.id = s.course_id
      LEFT JOIN content_blocks cb ON cb.lesson_id = l.id AND cb.is_active
      WHERE c.id = $1 AND ($2::boolean OR l.is_active)${tenant.sql}
      GROUP BY l.id, s.id, c.id
      ORDER BY s.position, l.position, l.id
      `,
      params,
    )
  }

  async getLesson(lessonId: number): Promise<LessonRow | null> {
    const params: unknown[] = [lessonId]
    const tenant = this.tenantClause('c', params.length + 1)
    if (tenant.param) params.push(tenant.param)

    const rows = await this.query<LessonRow>(
      `
      SELECT l.id, l.title, l.slug, l.type::text AS type, l.position,
             l.is_active AS "isActive",
             l.section_id AS "sectionId", s.title AS "sectionTitle",
             c.id AS "courseId", c.title AS "courseTitle",
             l.duration_sec AS "durationSec", l.video_url AS "videoUrl",
             (l.transcript IS NOT NULL) AS "hasTranscript",
             0 AS "blockCount"
      FROM lessons l
      JOIN sections s ON s.id = l.section_id
      JOIN courses  c ON c.id = s.course_id
      WHERE l.id = $1${tenant.sql}
      `,
      params,
    )
    return rows[0] ?? null
  }

  async getBlocks(lessonId: number): Promise<BlockRow[]> {
    return this.query<BlockRow>(
      `
      SELECT cb.id, cb.type::text AS type, cb.content,
             cb.media_url AS "mediaUrl", cb.position
      FROM content_blocks cb
      WHERE cb.lesson_id = $1 AND cb.is_active
      ORDER BY cb.position, cb.created_at
      `,
      [lessonId],
    )
  }

  async getTranscript(lessonId: number): Promise<unknown | null> {
    const params: unknown[] = [lessonId]
    const tenant = this.tenantClause('c', params.length + 1)
    if (tenant.param) params.push(tenant.param)

    const rows = await this.query<{ transcript: unknown }>(
      `
      SELECT l.transcript
      FROM lessons l
      JOIN sections s ON s.id = l.section_id
      JOIN courses  c ON c.id = s.course_id
      WHERE l.id = $1${tenant.sql}
      `,
      params,
    )
    return rows[0]?.transcript ?? null
  }

  async getProjects(ids: number[]): Promise<ProjectRow[]> {
    if (!ids.length) return []
    return this.query<ProjectRow>(
      `
      SELECT p.id, p.title, p.description, p.criterias,
             p.pass_threshold AS "passThreshold", p.max_attempts AS "maxAttempts",
             p.course_id AS "courseId"
      FROM projects p
      WHERE p.id = ANY($1::int[])
      `,
      [ids],
    )
  }

  /**
   * Literal substring search across block content and transcripts.
   *
   * Matching runs against the JSON rendered as text, so it also hits HTML
   * attributes and field names — precise for identifiers and rare terms,
   * noisy for common words. `search_semantic` is the better tool for concepts.
   *
   * Block payloads come back raw for the caller to render; transcripts do not,
   * because a single one can run to hundreds of kilobytes and only a handful
   * of lessons ever match.
   */
  async searchText(term: string, courseId?: number, limit = 20): Promise<RawTextMatch[]> {
    const pattern = `%${term}%`
    const params: unknown[] = [pattern, limit]
    let courseClause = ''
    if (courseId != null) {
      params.push(courseId)
      courseClause = ` AND c.id = $${params.length}`
    }
    const tenant = this.tenantClause('c', params.length + 1)
    if (tenant.param) params.push(tenant.param)

    return this.query<RawTextMatch>(
      `
      (
        SELECT l.id AS "lessonId", l.title AS "lessonTitle", s.title AS "sectionTitle",
               c.id AS "courseId", c.title AS "courseTitle",
               'block'::text AS source, cb.type::text AS "blockType",
               cb.content AS content, cb.media_url AS "mediaUrl"
        FROM content_blocks cb
        JOIN lessons  l ON l.id = cb.lesson_id
        JOIN sections s ON s.id = l.section_id
        JOIN courses  c ON c.id = s.course_id
        WHERE cb.is_active AND l.is_active
          AND cb.content::text ILIKE $1${courseClause}${tenant.sql}
      )
      UNION ALL
      (
        -- Casts are required: an untyped NULL in a UNION branch resolves to
        -- text and clashes with the jsonb/varchar columns above.
        SELECT DISTINCT l.id, l.title, s.title, c.id, c.title,
               'transcript'::text, NULL::text, NULL::jsonb, NULL::varchar
        FROM lessons l
        JOIN sections s ON s.id = l.section_id
        JOIN courses  c ON c.id = s.course_id
        WHERE l.is_active AND l.transcript IS NOT NULL
          AND l.transcript::text ILIKE $1${courseClause}${tenant.sql}
      )
      LIMIT $2
      `,
      params,
    )
  }

  /**
   * Confirm the read-only pin actually took effect. Worth asserting rather
   * than assuming: `options` is silently ignored by some connection poolers
   * (PgBouncer in transaction mode, for one).
   */
  async isReadOnly(): Promise<boolean> {
    const rows = await this.query<{ transaction_read_only: string }>(
      'SHOW transaction_read_only',
    )
    return rows[0]?.transaction_read_only === 'on'
  }

  /** True when the AI module's vector index exists and is populated. */
  async hasVectorIndex(): Promise<boolean> {
    const rows = await this.query<{ ok: boolean }>(
      `SELECT to_regclass('public.content_chunks') IS NOT NULL AS ok`,
    )
    return rows[0]?.ok === true
  }

  /**
   * Cosine-similarity search over the embeddings the AI module's indexer
   * produced (`content_chunks`, pgvector). Chunks carry a course→module→lesson
   * prefix, so hits are self-describing.
   */
  async searchSemantic(
    embedding: number[],
    courseId?: number,
    limit = 10,
    threshold = 0.3,
  ): Promise<SearchHit[]> {
    const vector = `[${embedding.join(',')}]`
    const params: unknown[] = [vector, threshold, limit]
    let courseClause = ''
    if (courseId != null) {
      params.push(courseId)
      courseClause = ` AND ch.course_id = $${params.length}`
    }
    const tenant = this.tenantClause('c', params.length + 1)
    if (tenant.param) params.push(tenant.param)

    return this.query<SearchHit>(
      `
      SELECT ch.lesson_id AS "lessonId",
             COALESCE(l.title, ch.metadata->>'lessonTitle', '') AS "lessonTitle",
             COALESCE(s.title, ch.metadata->>'sectionTitle', '') AS "sectionTitle",
             ch.course_id AS "courseId", COALESCE(c.title, '') AS "courseTitle",
             CASE WHEN ch.type = 'transcript' THEN 'transcript' ELSE 'block' END AS source,
             ch.type AS "blockType",
             ch.content AS excerpt,
             1 - (ch.embedding <=> $1::vector) AS similarity
      FROM content_chunks ch
      LEFT JOIN lessons  l ON l.id = ch.lesson_id
      LEFT JOIN sections s ON s.id = l.section_id
      LEFT JOIN courses  c ON c.id = ch.course_id
      WHERE ch.embedding IS NOT NULL
        AND 1 - (ch.embedding <=> $1::vector) > $2${courseClause}${tenant.sql}
      ORDER BY ch.embedding <=> $1::vector
      LIMIT $3
      `,
      params,
    )
  }
}

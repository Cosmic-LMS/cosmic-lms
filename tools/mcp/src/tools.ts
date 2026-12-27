/**
 * MCP tool definitions.
 *
 * Every tool is read-only and returns Markdown rather than raw rows: the
 * consumer is a language model writing prose, so a rendered lesson is far more
 * useful than the JSON it was assembled from.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import type { Config } from './config.ts'
import type { Db, SearchHit } from './db.ts'
import { embedQuery } from './embeddings.ts'
import {
  formatTimestamp,
  renderBlock,
  renderProject,
  renderTranscript,
  type ProjectRef,
} from './render.ts'

const MAX_LIMIT = 100

function text(body: string) {
  return { content: [{ type: 'text' as const, text: body }] }
}

function fail(message: string) {
  return { content: [{ type: 'text' as const, text: message }], isError: true }
}

/**
 * Cut a readable window around the first occurrence of `term`, so a hit shows
 * the sentence it lives in rather than the top of the block.
 */
function excerptAround(body: string, term: string, radius = 300): string {
  const idx = body.toLowerCase().indexOf(term.toLowerCase())
  if (idx < 0) return body.length > radius * 2 ? `${body.slice(0, radius * 2).trim()}…` : body.trim()
  const start = Math.max(0, idx - radius)
  const end = Math.min(body.length, idx + term.length + radius)
  return `${start > 0 ? '…' : ''}${body.slice(start, end).trim()}${end < body.length ? '…' : ''}`
}

function formatHits(hits: SearchHit[], header: string): string {
  if (!hits.length) return 'Ничего не найдено.'
  const lines = [header, '']
  for (const hit of hits) {
    const score = hit.similarity != null ? ` · сходство ${hit.similarity.toFixed(3)}` : ''
    lines.push(
      `### ${hit.courseTitle} → ${hit.sectionTitle} → ${hit.lessonTitle}`,
      `_урок #${hit.lessonId} · ${hit.source}${hit.blockType ? ` (${hit.blockType})` : ''}${score}_`,
      '',
      hit.excerpt.trim(),
      '',
      '---',
      '',
    )
  }
  return lines.join('\n')
}

export function registerTools(server: McpServer, db: Db, cfg: Config): void {
  server.registerTool(
    'list_courses',
    {
      title: 'List courses',
      description:
        'List all courses with section and lesson counts. Start here to discover what material exists.',
      inputSchema: {
        includeInactive: z
          .boolean()
          .optional()
          .describe('Include unpublished/archived courses (default false)'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ includeInactive }) => {
      const courses = await db.listCourses(includeInactive ?? false)
      if (!courses.length) return text('Курсов не найдено.')
      const lines = ['| id | курс | модулей | уроков | активен |', '|---|---|---|---|---|']
      for (const c of courses) {
        lines.push(
          `| ${c.id} | ${c.title} | ${c.sectionCount} | ${c.lessonCount} | ${c.isActive ? 'да' : 'нет'} |`,
        )
      }
      return text(lines.join('\n'))
    },
  )

  server.registerTool(
    'list_lessons',
    {
      title: 'List lessons in a course',
      description:
        'List lessons of a course in curriculum order, grouped by module, with flags for video and transcript availability.',
      inputSchema: {
        courseId: z.number().int().describe('Course id, from list_courses'),
        includeInactive: z.boolean().optional().describe('Include hidden lessons (default false)'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, includeInactive }) => {
      const lessons = await db.listLessons(courseId, includeInactive ?? false)
      if (!lessons.length) return text(`У курса #${courseId} нет уроков (или курс не найден).`)

      const lines: string[] = [`# ${lessons[0].courseTitle}`, '']
      let currentSection = ''
      for (const l of lessons) {
        if (l.sectionTitle !== currentSection) {
          currentSection = l.sectionTitle
          lines.push('', `## ${currentSection}`, '')
        }
        const marks: string[] = [`${l.blockCount} блок(ов)`]
        if (l.videoUrl) marks.push('видео')
        if (l.hasTranscript) marks.push('транскрипт')
        if (!l.isActive) marks.push('скрыт')
        lines.push(`- **#${l.id}** ${l.title} — _${marks.join(', ')}_`)
      }
      return text(lines.join('\n'))
    },
  )

  server.registerTool(
    'get_lesson',
    {
      title: 'Get a full lesson as Markdown',
      description:
        'Render a whole lesson as Markdown: all content blocks in order (text, code, images, quizzes with answers, linked practice projects), optionally followed by the video transcript.',
      inputSchema: {
        lessonId: z.number().int().describe('Lesson id, from list_lessons or a search result'),
        includeTranscript: z
          .boolean()
          .optional()
          .describe('Append the video transcript if one exists (default true)'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ lessonId, includeTranscript }) => {
      const lesson = await db.getLesson(lessonId)
      if (!lesson) return fail(`Урок #${lessonId} не найден.`)

      const blocks = await db.getBlocks(lessonId)

      // Prefetch the projects referenced by `task` blocks so the renderer can
      // inline them instead of emitting bare ids.
      const projectIds = blocks
        .filter(b => b.type === 'task')
        .map(b => Number((b.content as any)?.projectId))
        .filter(id => Number.isFinite(id))
      const projects = new Map<number, ProjectRef>()
      for (const p of await db.getProjects([...new Set(projectIds)])) {
        projects.set(p.id, p)
      }

      const head = [
        `# ${lesson.title}`,
        '',
        `_${lesson.courseTitle} → ${lesson.sectionTitle} · урок #${lesson.id}${
          lesson.durationSec ? ` · ${Math.round(lesson.durationSec / 60)} мин` : ''
        }_`,
        '',
      ]

      const body: string[] = []
      for (const block of blocks) {
        const rendered = renderBlock(block, { projects })
        if (rendered) body.push(rendered)
      }
      if (!body.length) body.push('_В уроке нет текстового содержимого._')

      const parts = [head.join('\n'), body.join('\n\n')]

      if ((includeTranscript ?? true) && lesson.hasTranscript) {
        const transcript = renderTranscript(await db.getTranscript(lessonId))
        if (transcript) {
          parts.push('---', '## Транскрипт видео', transcript)
        }
      }

      return text(parts.join('\n\n'))
    },
  )

  server.registerTool(
    'get_transcript',
    {
      title: 'Get a lesson video transcript',
      description:
        'Return the spoken transcript of a lesson video. This is the most conversational source in the LMS — useful when you need the instructor voice rather than edited prose.',
      inputSchema: {
        lessonId: z.number().int().describe('Lesson id'),
        withTimestamps: z
          .boolean()
          .optional()
          .describe('Emit one line per segment prefixed with mm:ss (default false)'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ lessonId, withTimestamps }) => {
      const lesson = await db.getLesson(lessonId)
      if (!lesson) return fail(`Урок #${lessonId} не найден.`)

      const transcript = await db.getTranscript(lessonId)
      if (!transcript) return text(`У урока #${lessonId} ("${lesson.title}") нет транскрипта.`)

      const header = `# Транскрипт: ${lesson.title}\n_${lesson.courseTitle} → ${lesson.sectionTitle}_\n`

      if (withTimestamps) {
        const segments = (transcript as any).segments
        if (Array.isArray(segments)) {
          const lines = segments
            .filter((s: any) => typeof s?.text === 'string' && s.text.trim())
            .map((s: any) => `**${formatTimestamp(Number(s.start))}** ${s.text.trim()}`)
          return text(`${header}\n${lines.join('\n')}`)
        }
      }

      return text(`${header}\n${renderTranscript(transcript)}`)
    },
  )

  server.registerTool(
    'search_text',
    {
      title: 'Literal text search',
      description:
        'Case-insensitive substring search across lesson content and transcripts. Best for exact terms, names, URLs and identifiers; for conceptual questions prefer search_semantic.',
      inputSchema: {
        query: z.string().min(2).describe('Substring to look for'),
        courseId: z.number().int().optional().describe('Restrict to one course'),
        limit: z.number().int().min(1).max(MAX_LIMIT).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ query, courseId, limit }) => {
      const matches = await db.searchText(query, courseId, limit ?? cfg.defaultLimit)

      // Transcripts are fetched per matching lesson rather than in the search
      // query — one can be hundreds of kilobytes, and only a few ever match.
      const transcripts = new Map<number, string>()
      for (const lessonId of new Set(
        matches.filter(m => m.source === 'transcript').map(m => m.lessonId),
      )) {
        transcripts.set(lessonId, renderTranscript(await db.getTranscript(lessonId)))
      }

      const hits: SearchHit[] = matches.map(m => {
        let body: string
        if (m.source === 'transcript') {
          body = transcripts.get(m.lessonId) || ''
        } else {
          body =
            renderBlock({ type: m.blockType || 'text', content: m.content, mediaUrl: m.mediaUrl }) ??
            ''
        }
        return {
          lessonId: m.lessonId,
          lessonTitle: m.lessonTitle,
          sectionTitle: m.sectionTitle,
          courseId: m.courseId,
          courseTitle: m.courseTitle,
          source: m.source,
          blockType: m.blockType,
          // An empty render means the term matched markup or metadata (a CSS
          // class, a glossary id) rather than prose — say so instead of
          // dumping the raw JSON back at the caller.
          excerpt: body
            ? excerptAround(body, query)
            : '_совпадение в служебных данных блока, не в тексте_',
        }
      })

      return text(formatHits(hits, `# Поиск по подстроке: "${query}"`))
    },
  )

  server.registerTool(
    'search_semantic',
    {
      title: 'Semantic search',
      description:
        'Meaning-based search over the whole course library, including video transcripts. Ask in natural language ("how equivalence partitioning is explained"). Requires the AI module vector index.',
      inputSchema: {
        query: z.string().min(2).describe('Natural-language description of what you need'),
        courseId: z.number().int().optional().describe('Restrict to one course'),
        limit: z.number().int().min(1).max(MAX_LIMIT).optional(),
        threshold: z
          .number()
          .min(0)
          .max(1)
          .optional()
          .describe('Minimum cosine similarity, 0..1 (default 0.3)'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ query, courseId, limit, threshold }) => {
      if (!cfg.embeddings) {
        return fail(
          'Семантический поиск выключен: не задан AI_API_KEY. Используйте search_text или добавьте ключ в tools/mcp/.env.',
        )
      }
      if (!(await db.hasVectorIndex())) {
        return fail(
          'В базе нет таблицы content_chunks — векторный индекс не построен (нужен AI-модуль). Используйте search_text.',
        )
      }

      let vector: number[]
      try {
        vector = await embedQuery(query, cfg.embeddings)
      } catch (err) {
        return fail(`Не удалось получить эмбеддинг запроса: ${(err as Error).message}`)
      }

      const hits = await db.searchSemantic(vector, courseId, limit ?? 10, threshold ?? 0.3)
      return text(formatHits(hits, `# Смысловой поиск: "${query}"`))
    },
  )

  server.registerTool(
    'get_project',
    {
      title: 'Get a practice project',
      description:
        'Return a practice assignment: brief, acceptance criteria, pass threshold and attempt limit.',
      inputSchema: {
        projectId: z.number().int().describe('Project id, as referenced by a task block'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ projectId }) => {
      const [project] = await db.getProjects([projectId])
      if (!project) return fail(`Проект #${projectId} не найден.`)
      return text(renderProject(project))
    },
  )
}

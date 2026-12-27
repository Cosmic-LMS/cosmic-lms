/**
 * Content block → Markdown rendering.
 *
 * Blocks are stored as loosely-typed JSON (`content_blocks.content`), and the
 * exact shape varies by `type` — and, for a few legacy rows, within a type.
 * Everything here is defensive: an unknown or malformed block degrades to a
 * readable note rather than throwing, because a single bad row must not make a
 * whole lesson unreadable.
 *
 * Output targets *human reading and LLM consumption*, not re-rendering: it is
 * Markdown, so answer keys, criteria and explanations are included verbatim.
 * See `../README.md` — this server is author-facing, not student-facing.
 */

/** A `task` block only stores a reference; the project is fetched separately. */
export interface ProjectRef {
  id: number
  title: string | null
  description: string | null
  criterias: unknown
  passThreshold: number | null
  maxAttempts: number | null
}

export interface RenderableBlock {
  type: string
  content: unknown
  mediaUrl?: string | null
}

export interface RenderOptions {
  /** Projects referenced by `task` blocks, keyed by project id. */
  projects?: Map<number, ProjectRef>
  /** Guards against cycles in nested (modal) blocks. */
  depth?: number
}

const MAX_NEST_DEPTH = 3

/**
 * Convert the rich-text HTML produced by the lesson editor into Markdown.
 *
 * Only the tags the editor actually emits are translated; anything else is
 * stripped. This is deliberately not a general HTML→MD converter — it trades
 * completeness for predictable, book-ready prose.
 */
export function htmlToMarkdown(input: string): string {
  if (!input) return ''

  let out = input
    // Normalise line-ending tags before tag stripping collapses them.
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div)>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/(h[1-6])>/gi, '\n\n')

  // Headings: <h2 ...> → "## ".
  out = out.replace(/<h([1-6])\b[^>]*>/gi, (_m, level: string) => `\n${'#'.repeat(Number(level))} `)

  // Lists: <li> → "- ". Ordered lists also become "-": the source numbering is
  // rarely meaningful once the text is lifted out of the lesson layout.
  out = out.replace(/<li\b[^>]*>/gi, '- ')

  // Inline emphasis and code.
  out = out
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _tag, text: string) => `**${text.trim()}**`)
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _tag, text: string) => `*${text.trim()}*`)
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_m, text: string) => `\`${text.trim()}\``)
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, text: string) => `\n\`\`\`\n${text.trim()}\n\`\`\`\n`)

  // Links: keep the URL, it often *is* the useful part (docs, tools, sandboxes).
  out = out.replace(
    /<a\b[^>]*?\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi,
    (_m, href: string, label: string) => {
      const clean = label.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      return clean ? `[${clean}](${href})` : href
    },
  )

  // Images inside rich text.
  out = out.replace(
    /<img\b[^>]*?\bsrc="([^"]+)"[^>]*>/gi,
    (_m, src: string) => `\n![](${src})\n`,
  )

  // Drop every remaining tag, then decode the handful of entities the editor emits.
  out = out
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")

  // Collapse the blank-line spam that tag stripping leaves behind.
  return out
    .split('\n')
    .map(line => line.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** `content` is sometimes a JSON *string* rather than a parsed object. */
function coerceContent(content: unknown): any {
  if (typeof content !== 'string') return content
  const trimmed = content.trim()
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return content
  try {
    return JSON.parse(trimmed)
  } catch {
    return content
  }
}

function asText(content: any): string {
  if (typeof content === 'string') return content
  return content?.html || content?.text || ''
}

function renderTest(content: any): string {
  const lines: string[] = []
  const kind = content.questionType || 'multiple-choice'
  lines.push(`**Вопрос** (${kind}): ${htmlToMarkdown(String(content.question || '')) || '—'}`)

  if (kind === 'multiple-choice' && Array.isArray(content.options)) {
    if (content.multipleAnswers) lines.push('_Несколько верных ответов._')
    for (const opt of content.options) {
      if (!opt || typeof opt !== 'object') continue
      const mark = opt.isCorrect ? '[x]' : '[ ]'
      lines.push(`- ${mark} ${htmlToMarkdown(String(opt.text || ''))}`)
      if (opt.explanation) lines.push(`  > ${htmlToMarkdown(String(opt.explanation))}`)
    }
  } else if (kind === 'ordering' && Array.isArray(content.items)) {
    lines.push('_Верный порядок:_')
    const ordered = [...content.items].sort(
      (a, b) => (a?.correctPosition ?? 0) - (b?.correctPosition ?? 0),
    )
    ordered.forEach((item, i) => {
      lines.push(`${i + 1}. ${htmlToMarkdown(String(item?.text || ''))}`)
    })
  } else if (kind === 'matching' && Array.isArray(content.matchingItems)) {
    lines.push('_Соответствия:_')
    for (const item of content.matchingItems) {
      if (!item || typeof item !== 'object') continue
      lines.push(
        `- ${htmlToMarkdown(String(item.leftText || ''))} → ${htmlToMarkdown(String(item.rightText || ''))}`,
      )
    }
  } else if (kind === 'fill-in-blanks' && Array.isArray(content.blankItems)) {
    for (const item of content.blankItems) {
      if (!item || typeof item !== 'object') continue
      const alts = Array.isArray(item.alternativeAnswers) && item.alternativeAnswers.length
        ? ` (также: ${item.alternativeAnswers.join(', ')})`
        : ''
      lines.push(
        `- ${htmlToMarkdown(String(item.questionText || ''))} → **${item.answerText || ''}**${alts}`,
      )
    }
  }

  if (content.correctExplanation) {
    lines.push(`\n_Если верно:_ ${htmlToMarkdown(String(content.correctExplanation))}`)
  }
  if (content.incorrectExplanation) {
    lines.push(`_Если неверно:_ ${htmlToMarkdown(String(content.incorrectExplanation))}`)
  }
  return lines.join('\n')
}

/**
 * Render a project's `criterias`, which appears in three shapes in the wild:
 * a plain string (legacy), a structured array of categories, or arbitrary JSON.
 */
function renderCriterias(criterias: unknown): string {
  if (criterias == null) return ''
  if (typeof criterias === 'string') return criterias.trim()
  if (typeof criterias !== 'object') return ''

  if (Array.isArray(criterias)) {
    const lines: string[] = []
    for (const group of criterias) {
      if (!group || typeof group !== 'object') continue
      const g = group as { category?: string; criteria?: unknown }
      if (g.category) lines.push(`**${g.category}**`)
      if (Array.isArray(g.criteria)) {
        for (const item of g.criteria) {
          if (!item || typeof item !== 'object') continue
          const c = item as { text?: string; successText?: string; failText?: string }
          if (c.text) lines.push(`- ${c.text}`)
        }
      }
    }
    return lines.join('\n').trim()
  }

  try {
    return '```json\n' + JSON.stringify(criterias, null, 2) + '\n```'
  } catch {
    return ''
  }
}

export function renderProject(project: ProjectRef): string {
  const parts: string[] = [`### Практика: ${project.title || `проект #${project.id}`}`]
  const description = htmlToMarkdown(project.description || '')
  if (description) parts.push(description)
  const criterias = renderCriterias(project.criterias)
  if (criterias) parts.push(`**Критерии приёмки:**\n${criterias}`)
  const meta: string[] = []
  if (project.passThreshold != null) meta.push(`порог ${project.passThreshold}%`)
  if (project.maxAttempts != null) meta.push(`попыток: ${project.maxAttempts}`)
  if (meta.length) parts.push(`_${meta.join(', ')}_`)
  return parts.join('\n\n')
}

/**
 * Render one content block as a Markdown fragment.
 *
 * Returns `null` when the block carries nothing worth reading (empty text,
 * an orphaned project reference), so callers can drop it entirely instead of
 * emitting a run of empty headings.
 */
export function renderBlock(block: RenderableBlock, opts: RenderOptions = {}): string | null {
  const content = coerceContent(block.content)
  const depth = opts.depth ?? 0

  switch (block.type) {
    case 'text':
    case 'html': {
      const md = htmlToMarkdown(asText(content))
      return md || null
    }

    case 'code': {
      const code = typeof content === 'string' ? content : content?.code || content?.text || ''
      if (!code) return null
      const lang = (content && typeof content === 'object' && content.language) || ''
      return `\`\`\`${lang}\n${code}\n\`\`\``
    }

    case 'image': {
      const url = block.mediaUrl || content?.url || ''
      if (!url) return null
      const caption = content?.caption ? htmlToMarkdown(String(content.caption)) : ''
      return caption ? `![${caption}](${url})\n_${caption}_` : `![](${url})`
    }

    case 'video': {
      const url = block.mediaUrl || content?.url || content?.videoUrl || ''
      const title = content?.title ? ` — ${content.title}` : ''
      // The spoken content lives in `lessons.transcript`, not here.
      return url ? `**Видео**${title}: ${url}` : null
    }

    case 'test':
      return content && typeof content === 'object' ? renderTest(content) : null

    case 'task': {
      const projectId = Number(content?.projectId)
      if (!Number.isFinite(projectId)) return null
      const project = opts.projects?.get(projectId)
      // An orphaned reference is noise, not content — but a *known* project that
      // simply wasn't prefetched should still be visible to the caller.
      if (!project) return `_[практическое задание, проект #${projectId} — не загружен]_`
      return renderProject(project)
    }

    case 'button': {
      const label = content?.text || content?.label || 'Кнопка'
      const href = content?.href || content?.url
      return href ? `[${label}](${href})` : null
    }

    case 'modal': {
      const parts: string[] = []
      const trigger = content?.triggerText || content?.title
      parts.push(`<details> **${trigger || 'Раскрывающийся блок'}**`)
      const inner = htmlToMarkdown(String(content?.modalContent || ''))
      if (inner) parts.push(inner)

      // Older modals embed their children inline rather than as sibling rows.
      const nested = Array.isArray(content?.blocks) ? content.blocks : []
      if (nested.length && depth < MAX_NEST_DEPTH) {
        for (const child of nested) {
          if (!child || typeof child !== 'object') continue
          const rendered = renderBlock(
            {
              type: child.block_type || child.type || 'text',
              content: child.content,
              mediaUrl: child.media_url ?? child.mediaUrl,
            },
            { ...opts, depth: depth + 1 },
          )
          if (rendered) parts.push(rendered)
        }
      }
      return parts.length > 1 ? parts.join('\n\n') : null
    }

    default: {
      // `sql-task` and any future type: identified by structure, rendered best-effort.
      if (content?.description) {
        const db = content.database ? ` _(база: ${content.database})_` : ''
        return `### Задание${db}\n\n${htmlToMarkdown(String(content.description))}`
      }
      return null
    }
  }
}

/** Join transcript segments into continuous prose, dropping timing noise. */
export function renderTranscript(transcript: unknown): string {
  if (!transcript || typeof transcript !== 'object') return ''
  const segments = (transcript as any).segments
  if (!Array.isArray(segments)) {
    return typeof (transcript as any).fullText === 'string' ? (transcript as any).fullText : ''
  }
  return segments
    .map((s: any) => (typeof s?.text === 'string' ? s.text.trim() : ''))
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Format seconds as `mm:ss` / `h:mm:ss` for timestamped transcript output. */
export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

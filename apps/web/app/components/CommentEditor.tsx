'use client'

import MDEditor, { commands } from '@uiw/react-md-editor'
import { markdownRehypePlugins } from '@/app/lib/safe-markdown'

/**
 * Комментарий ревьюера показывается студенту через MarkdownText, поэтому пишется
 * он тоже в markdown. Тулбар держим коротким — ровно та разметка, которую мы
 * реально используем в разборах: заголовок секции, списки, код, акценты.
 */
const TOOLBAR = [
  commands.title3,
  commands.bold,
  commands.italic,
  commands.divider,
  commands.unorderedListCommand,
  commands.orderedListCommand,
  commands.divider,
  commands.code,
  commands.codeBlock,
  commands.link
]

const VIEW_COMMANDS = [commands.codeEdit, commands.codeLive, commands.codePreview]

interface CommentEditorProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  lang?: string
  height?: number
  className?: string
}

export function CommentEditor({
  value,
  onChange,
  placeholder,
  lang,
  height = 220,
  className = ''
}: CommentEditorProps) {
  return (
    <div className={`comment-editor ${className}`}>
      <MDEditor
        value={value}
        onChange={next => onChange(next ?? '')}
        height={height}
        preview="edit"
        commands={TOOLBAR}
        extraCommands={VIEW_COMMANDS}
        textareaProps={{ placeholder, spellCheck: true, lang }}
        previewOptions={{ skipHtml: true, rehypePlugins: markdownRehypePlugins }}
      />
    </div>
  )
}

'use client'

import dynamic from 'next/dynamic'
import { withSafeMarkdown } from '@/app/lib/safe-markdown'

const MDPreview = dynamic(() => import('@uiw/react-md-editor').then(mod => withSafeMarkdown(mod.default.Markdown)), {
  ssr: false,
  loading: () => <div className="h-4 bg-slate-800/30 rounded animate-pulse" />
})

/**
 * Одиночный перенос строки markdown схлопывает в пробел, а комментарии пишутся
 * в textarea, где перенос строки означает перенос строки. Дописываем hard break
 * (два пробела в конце), не трогая содержимое ```-блоков.
 */
function withHardLineBreaks(text: string): string {
  const lines = text.split('\n')
  let inFence = false

  return lines
    .map((line, i) => {
      if (line.trimStart().startsWith('```')) {
        inFence = !inFence
        return line
      }
      if (inFence) return line

      const next = lines[i + 1]
      if (!line.trim() || !next?.trim()) return line
      return `${line.replace(/\s+$/, '')}  `
    })
    .join('\n')
}

interface MarkdownTextProps {
  text: string
  className?: string
}

export function MarkdownText({ text, className = 'text-slate-300 text-sm' }: MarkdownTextProps) {
  return (
    <div className={`markdown-text ${className}`}>
      <MDPreview source={withHardLineBreaks(text)} skipHtml />
    </div>
  )
}

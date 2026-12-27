import React from 'react'
import { ExternalLink } from 'lucide-react'

// Regex to match URLs - stops at whitespace, newlines, or common punctuation at end
const URL_REGEX = /https?:\/\/[^\s<>"']+|www\.[^\s<>"']+/g

/**
 * Strips trailing punctuation that likely isn't part of the URL.
 * Handles balanced parentheses so Wikipedia-style URLs still work.
 */
function cleanUrlTrailing(raw: string): string {
  let url = raw
  // Strip trailing punctuation that's almost never part of a URL
  // Keep stripping while the URL ends with these characters
  while (url.length > 0 && /[).,;:!?\]}>]$/.test(url)) {
    const last = url[url.length - 1]
    // For closing parens, only strip if unbalanced (more ) than ( in the URL)
    if (last === ')') {
      const opens = (url.match(/\(/g) || []).length
      const closes = (url.match(/\)/g) || []).length
      if (closes <= opens) break
    }
    url = url.slice(0, -1)
  }
  return url
}

interface TextWithLinksProps {
  text: string
  className?: string
}

/**
 * Renders text with automatic URL detection and clickable links
 * Preserves line breaks and makes each URL separately clickable
 */
export function TextWithLinks({ text, className = '' }: TextWithLinksProps) {
  const elements: React.ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  let keyIndex = 0

  // Reset regex
  URL_REGEX.lastIndex = 0

  while ((match = URL_REGEX.exec(text)) !== null) {
    // Add text before the URL
    if (match.index > lastIndex) {
      const textBefore = text.slice(lastIndex, match.index)
      elements.push(<React.Fragment key={keyIndex++}>{textBefore}</React.Fragment>)
    }

    // Add the URL as a link, stripping trailing punctuation
    const url = cleanUrlTrailing(match[0])
    // Adjust lastIndex in case we stripped characters — they belong to surrounding text
    const stripped = match[0].length - url.length
    URL_REGEX.lastIndex -= stripped
    const href = url.startsWith('www.') ? `https://${url}` : url
    let displayText = url
    try {
      const parsed = new URL(href)
      displayText = parsed.hostname.replace(/^www\./, '')
    } catch {
      // keep full URL as fallback
    }
    elements.push(
      <a
        key={keyIndex++}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 transition-colors"
        onClick={(e) => e.stopPropagation()}
      >
        <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
        <span className="underline">{displayText}</span>
      </a>
    )

    lastIndex = URL_REGEX.lastIndex
  }

  // Add remaining text after last URL
  if (lastIndex < text.length) {
    elements.push(<React.Fragment key={keyIndex++}>{text.slice(lastIndex)}</React.Fragment>)
  }

  // If no URLs found, just return the text
  if (elements.length === 0) {
    return <span className={`whitespace-pre-wrap break-words ${className}`}>{text}</span>
  }

  return <span className={`whitespace-pre-wrap break-words ${className}`}>{elements}</span>
}

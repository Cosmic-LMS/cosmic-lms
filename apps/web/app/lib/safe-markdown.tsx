import React from 'react'
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from 'rehype-sanitize'
import type MDEditor from '@uiw/react-md-editor'

type PluggableList = NonNullable<React.ComponentProps<typeof MDEditor.Markdown>['rehypePlugins']>

/**
 * @uiw/react-md-editor (react-markdown-preview) always runs rehype-raw, so raw
 * HTML in markdown — teacher project descriptions, reviewer comments, AI
 * feedback that a student can steer via prompt injection — was rendered as-is
 * (`<iframe srcdoc>`, `<style>`, event handlers via raw HTML). `skipHtml` does
 * not help because rehype-raw re-parses it.
 *
 * User rehype plugins run after rehype-raw and before syntax highlighting, so
 * sanitizing here strips dangerous HTML while keeping code highlighting.
 * Schema = GitHub's defaults (no iframe/style/script/event handlers; ids are
 * prefixed against DOM clobbering) plus what the preview itself injects:
 * class names, and the small octicon SVGs of heading anchors / copy buttons.
 * Lesson videos are not markdown (video blocks / lesson videoMeta), and no
 * stored lesson content uses <iframe>, so iframes stay disallowed.
 */
export const markdownSanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), 'svg', 'path'],
  attributes: {
    ...defaultSchema.attributes,
    '*': [...(defaultSchema.attributes?.['*'] ?? []), 'className'],
    div: [...(defaultSchema.attributes?.div ?? []), 'dataCode'],
    svg: ['viewBox', 'width', 'height', 'ariaHidden', 'fill', 'className'],
    path: ['d', 'fillRule', 'clipRule'],
  },
}

export const markdownRehypePlugins: PluggableList = [[rehypeSanitize, markdownSanitizeSchema]]

type MarkdownProps = React.ComponentProps<typeof MDEditor.Markdown>

/** Wrap the markdown preview component so it always sanitizes its output. */
export function withSafeMarkdown(Component: typeof MDEditor.Markdown): React.FC<MarkdownProps> {
  const Safe: React.FC<MarkdownProps> = (props) => (
    <Component {...props} rehypePlugins={[...markdownRehypePlugins, ...(props.rehypePlugins ?? [])]} />
  )
  Safe.displayName = 'SafeMarkdown'
  return Safe
}

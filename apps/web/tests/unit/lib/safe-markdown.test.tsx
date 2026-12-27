import { describe, it, expect } from 'bun:test'
import { render } from '@testing-library/react'
import { dirname } from 'path'
import { withSafeMarkdown } from '../../../app/lib/safe-markdown'
import { sanitizeHtml } from '../../../app/utils/sanitize'

// C7: markdown from teachers, reviewers and AI feedback must not render raw HTML
// that runs script; plain markdown must still render.

// MDEditor.Markdown is react-markdown-preview's default export. Load it through
// md-editor's own dependency path: other test files mock '@uiw/react-md-editor'
// globally (bun mock.module), which would hand us a stub here.
const previewPath = Bun.resolveSync(
  '@uiw/react-markdown-preview',
  dirname(Bun.resolveSync('@uiw/react-md-editor', import.meta.dir))
)
const MarkdownPreview = (await import(previewPath)).default
const SafeMarkdown = withSafeMarkdown(MarkdownPreview)

const PAYLOAD = [
  '# Title',
  '',
  'Some **bold** text and `code`.',
  '',
  '<iframe srcdoc="<script>parent.stolen=1</script>"></iframe>',
  '<img src="x" onerror="window.stolen=1">',
  '<style>body{display:none}</style>',
  '<a href="javascript:alert(1)">click</a>',
  '',
  '```js',
  'const a = 1',
  '```',
].join('\n')

describe('SafeMarkdown', () => {
  it('strips script-capable HTML but keeps markdown', () => {
    const { container } = render(<SafeMarkdown source={PAYLOAD} />)
    const html = container.innerHTML

    expect(container.querySelector('iframe')).toBeNull()
    expect(container.querySelector('style')).toBeNull()
    expect(html).not.toContain('onerror')
    expect(html).not.toContain('javascript:')

    expect(container.querySelector('h1')?.textContent).toContain('Title')
    expect(container.querySelector('strong')?.textContent).toBe('bold')
    expect(container.querySelector('pre code')).not.toBeNull()
  })
})

describe('sanitizeHtml (glossary / editor previews)', () => {
  it('removes event handlers and scripts', () => {
    const out = sanitizeHtml('<p>ok</p><img src="x" onerror="alert(1)"><script>alert(1)</script>')
    expect(out).toContain('<p>ok</p>')
    expect(out).not.toContain('onerror')
    expect(out).not.toContain('<script')
  })
})
